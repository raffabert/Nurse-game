import Phaser from "phaser";
import SpawnSystem from "../systems/SpawnSystem.js";
import Hud from "../ui/Hud.js";
import TrayUI from "../ui/TrayUI.js";
import { speedMultiplierFromWeight } from "../systems/Rules.js";
import { Meds } from "../data/meds.js";
import { UI_FLAGS } from "../config/ui.js";

// Tweakable timing knobs
const DISCHARGED_LINGER_SEC = 3; // tempo di permanenza del check verde
const RESPAWN_COOLDOWN_SEC = 2;  // tempo minimo prima di riutilizzare un letto dopo una dimissione
const NAP_MIN_SEC = 6;           // sonno minimo tra richieste
const NAP_MAX_SEC = 10;          // sonno massimo tra richieste
const DEAD_LINGER_SEC = 1;       // tempo di permanenza del teschio
const DEBUG_MAP = false;         // attiva debug su mappe/zone
const OVERLAY_ALPHA = 0.4;
const OVERLAY_DEPTH = 5;
const UI_DEPTH = 20;
const LEFT_W = 550;
const RIGHT_W = 250;
const TOP_STATS_H = 52;
const TOP_REQ_H = 68;
const WORLD_SIZE = 550;
const WORLD_ZOOM = 1.2;
// Temporary vlog toggles. Flip to false to restore normal behavior.
const VLOG_MODE = {
  fallbackOnly: false,
  disableUi: false,
  disableCamera: false,
  disableColliders: false,
};

export default class GameScene extends Phaser.Scene {
  constructor() {
    super("Game");
  }

  create() {
    this.mapScale = 2;
    this.mapData = this.cache.tilemap?.get("clinic-map")?.data || this.cache.json.get("clinic-map");
    this.objectScale = 1;
    this.layout = this._defineLayout();
    this.spawn = new SpawnSystem();
    this.inSupply = false;
    this.bedSpots = [];
    this.spotCooldowns = [];
    this.uiLayout = { LEFT_W, RIGHT_W, TOP_STATS_H, TOP_REQ_H, WORLD_SIZE };

    this.worldLayer = this.add.layer().setDepth(0);
    this.uiLayer = this.add.layer().setDepth(10);

    this.worldCamera = this.cameras.main;
    if (VLOG_MODE.disableCamera) {
      this.worldCamera.setViewport(0, 0, this.scale.width, this.scale.height);
      this.worldCamera.setZoom(1);
    } else {
      this.worldCamera.setViewport(0, TOP_STATS_H + TOP_REQ_H, LEFT_W, WORLD_SIZE);
      this.worldCamera.setZoom(WORLD_ZOOM);
    }
    if (!VLOG_MODE.disableUi) {
      this.uiCamera = this.cameras.add(0, 0, LEFT_W + RIGHT_W, TOP_STATS_H + TOP_REQ_H + WORLD_SIZE);
      this.uiCamera.setScroll(0, 0);
      this.uiCamera.ignore(this.worldLayer);
    } else {
      this.uiLayer.setVisible(false);
    }
    this.worldCamera.ignore(this.uiLayer);

    this._drawMap();
    this._loadBedsFromTilemap();
    const walk = this._buildWalkAreas();
    this.walkAreas = walk.areas;
    this.walkBounds = walk.bounds;
    this._buildCollisionFromWalls();
    this._initSupplyBorder();
    this._initSupplyOverlay();
    if (DEBUG_MAP) {
      this._initDebugHover();
      this._drawSupplyDebug();
      this._logMapDiagnostics();
    }

    // Player (simple square)
    this.playerSize = 18;
    const start = this._pickStart();
    this.player = this.add.rectangle(start.x, start.y, this.playerSize, this.playerSize, 0xffffff, 1);
    this.player.setStrokeStyle(2, 0x222233, 1);
    this.worldLayer.add(this.player);
    if (!VLOG_MODE.disableCamera) {
      if (this.walkBounds) {
        this.worldCamera.setBounds(this.walkBounds.x, this.walkBounds.y, this.walkBounds.width, this.walkBounds.height);
      }
      this.worldCamera.startFollow(this.player, true, 0.12, 0.12);
      this.worldCamera.roundPixels = true;
    }

    // Active patients list
    this.patients = [];

    this.hud = new Hud(this, {
      depth: UI_DEPTH,
      layout: this.uiLayout,
      layer: this.uiLayer,
      textOnly: UI_FLAGS.textOnly,
    });
    this.tray = new TrayUI(this, {
      depth: UI_DEPTH,
      layout: this.uiLayout,
      layer: this.uiLayer,
      textOnly: UI_FLAGS.textOnly,
    });
    this.tray.setCabinetOpen(false);

    this.hud.setHint("Trascina i farmaci. SPAZIO per ruotare. Premi SPAZIO vicino a un paziente.");

    // Keyboard movement + action key
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keyAction = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keysWASD = this.input.keyboard.addKeys("W,A,S,D");

    // End condition
    this.turnTarget = 8;
  }

  _defineLayout() {
    const scale = this.objectScale ?? this.mapScale ?? 1;
    const data = this.mapData;
    if (VLOG_MODE.fallbackOnly || !data) {
      // fallback layout
      const supply = new Phaser.Geom.Rectangle(240, 550, 160, 90);
      const corridor = new Phaser.Geom.Rectangle(240, 150, 120, 380);
      const upperHall = new Phaser.Geom.Rectangle(210, 120, 260, 60);
      const room1 = new Phaser.Geom.Rectangle(70, 260, 170, 150);
      const room2 = new Phaser.Geom.Rectangle(360, 260, 150, 150);
      const room3 = new Phaser.Geom.Rectangle(470, 170, 120, 110);
      return { corridor, upperHall, supply, rooms: { room1, room2, room3 } };
    }

    const objectLayer = (name) => data.layers.find((l) => l.type === "objectgroup" && l.name === name);
    const roomsLayer = objectLayer("rooms");
    const halls = [];
    let supplyRect = null;

    if (roomsLayer) {
      roomsLayer.objects.forEach((o) => {
        const rect = new Phaser.Geom.Rectangle(o.x * scale, o.y * scale, o.width * scale, o.height * scale);
        if (o.type === "hall" || o.name.toLowerCase().includes("hall")) halls.push(rect);
        if (o.type === "supply" || o.name.toLowerCase().includes("supply")) supplyRect = rect;
      });
    }

    const rooms = {};
    const roomObjects = roomsLayer ? roomsLayer.objects.filter((o) => o.type === "rooms") : [];
    roomObjects.forEach((o) => {
      const idProp = o.properties?.find((p) => p.name === "roomID");
      const key = idProp ? `room${idProp.value}` : o.name || `room${Object.keys(rooms).length + 1}`;
      rooms[key] = new Phaser.Geom.Rectangle(o.x * scale, o.y * scale, o.width * scale, o.height * scale);
    });

    const corridor = halls[0] || new Phaser.Geom.Rectangle(240, 150, 120, 380);
    const upperHall = halls[1] || corridor;
    const supply = supplyRect || new Phaser.Geom.Rectangle(240, 550, 160, 90);

    return { corridor, upperHall, supply, rooms };
  }

  _loadBedsFromTilemap() {
    const scale = this.objectScale ?? this.mapScale ?? 1;
    let objects = this.tilemap?.getObjectLayer("letti")?.objects;
    if (!objects) {
      objects = this.mapData?.layers?.find((l) => l.type === "objectgroup" && l.name === "letti")?.objects;
    }
    if (!objects) {
      this.bedSpots = [];
      this.spotCooldowns = [];
      return;
    }
    this.bedSpots = objects
      .filter((o) => o.type === "beds")
      .map((o) => ({
        x: (o.x + o.width / 2) * scale,
        y: (o.y + o.height / 2) * scale,
        w: o.width * scale,
        h: o.height * scale,
        name: o.name,
        roomId: o.properties?.find((p) => p.name === "roomID")?.value,
        bedId: o.properties?.find((p) => p.name === "bedID")?.value,
        isSpawn: o.properties?.find((p) => p.name === "isSpawn")?.value !== false,
      }));
    this.spotCooldowns = Array(this.bedSpots.length).fill(0);
  }

  _initDebugHover() {
    this.debugRegions = [];
    this.debugHighlight = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.debugLabel = this.add.text(12, 588, "", {
      fontFamily: "monospace",
      fontSize: "12px",
      color: "#ff7777",
    }).setScrollFactor(0).setDepth(10);

    const scale = this.objectScale ?? this.mapScale ?? 1;
    const addObj = (name, x, y, w, h) => {
      this.debugRegions.push({ name, rect: new Phaser.Geom.Rectangle(x, y, w, h) });
    };

    // Rooms/supply
    const roomsLayer = this.mapData?.layers.find((l) => l.type === "objectgroup" && l.name === "rooms");
    roomsLayer?.objects.forEach((o) => {
      addObj(o.name || o.type || "room", o.x * scale, o.y * scale, o.width * scale, o.height * scale);
    });
    const supplyObj = roomsLayer?.objects.find((o) => o.name?.toLowerCase().includes("supply"));
    if (supplyObj) addObj("supply-zone", supplyObj.x * scale, supplyObj.y * scale, supplyObj.width * scale, supplyObj.height * scale);

    // Beds
    const bedsLayer = this.tilemap?.getObjectLayer("letti");
    bedsLayer?.objects.forEach((o) => {
      const bedId = o.properties?.find((p) => p.name === "bedID")?.value;
      addObj(bedId != null ? `bed ${bedId}` : o.name || "bed", o.x * scale, o.y * scale, o.width * scale, o.height * scale);
    });

    this.input.on("pointermove", (pointer) => {
      if (!this.debugRegions.length) return;
      const x = pointer.worldX;
      const y = pointer.worldY;
      const hit = this.debugRegions
        .filter((r) => Phaser.Geom.Rectangle.Contains(r.rect, x, y))
        .sort((a, b) => a.rect.width * a.rect.height - b.rect.width * b.rect.height)[0];

      this.debugHighlight.clear();
      this.debugLabel.setText("");
      if (hit) {
        this.debugHighlight.fillStyle(0xff4444, 0.25);
        this.debugHighlight.fillRectShape(hit.rect);
        this.debugHighlight.lineStyle(2, 0xff6666, 0.8);
        this.debugHighlight.strokeRectShape(hit.rect);
        this.debugLabel.setText(`Hover: ${hit.name}`);
      }
    });
  }

  _drawMap() {
    if (VLOG_MODE.fallbackOnly) {
      this._drawFallbackMap();
      return;
    }
    try {
      const map = this.make.tilemap({ key: "clinic-map", tileWidth: 16, tileHeight: 16 });
      const tilesApt = map.addTilesetImage("apartmentA5demo", "tiles-apartment", 16, 16, 0, 0);
      const scale = this.mapScale || 1;

      const floor = map.createLayer("floor", tilesApt, 0, 0);
      const walls = map.createLayer("walls", tilesApt, 0, 0);
      const objects = map.createLayer("objects", tilesApt, 0, 0);
      floor?.setScale(scale).setOrigin(0, 0);
      walls?.setScale(scale).setOrigin(0, 0);
      objects?.setScale(scale).setOrigin(0, 0);
      if (floor) this.worldLayer.add(floor);
      if (walls) this.worldLayer.add(walls);
      if (objects) this.worldLayer.add(objects);

      this.tilemap = map;
      this.wallLayer = walls;
      this.objectsLayer = objects;
    } catch (e) {
      console.error("Tilemap render failed, fallback to simple shapes", e);
      this._drawFallbackMap();
    }
  }

  _drawFallbackMap() {
    const g = this.add.graphics();
    this.worldLayer.add(g);
    const { corridor, upperHall, supply, rooms } = this.layout;

    g.fillStyle(0x0f1016, 1);
    g.fillRectShape(upperHall);
    g.fillRectShape(corridor);
    g.fillRectShape(supply);
    Object.values(rooms).forEach((r) => g.fillRectShape(r));

    g.lineStyle(3, 0x3a3a55, 1);
    g.strokeRectShape(upperHall);
    g.strokeRectShape(corridor);
    g.strokeRectShape(supply);
    Object.values(rooms).forEach((r) => g.strokeRectShape(r));
  }

  update(_, dtMs) {
    const dt = dtMs / 1000;

    const inSupply = this._isPlayerInSupply();
    const wasInSupply = this.inSupply;
    this._updateSupplyBorder(inSupply);
    this._updateSupplyOverlay(inSupply);
    if (wasInSupply !== inSupply) this.tray.setCabinetOpen(inSupply);
    const pausedDt = inSupply ? 0 : dt;

    // spot cooldowns tick while timer is active
    for (let i = 0; i < this.spotCooldowns.length; i++) {
      this.spotCooldowns[i] = Math.max(0, this.spotCooldowns[i] - pausedDt);
    }

    // End turn
    if (this.spawn.discharged >= this.turnTarget) {
      this.scene.start("End", {
        entered: this.spawn.entered,
        discharged: this.spawn.discharged,
        died: this.spawn.died,
      });
      return;
    }

    // Spawn new patient if system says so
    const aliveCount = this.patients.filter((p) => p.alive).length;
    if (this.spawn.tick(pausedDt, aliveCount)) {
      this._spawnPatient();
    }

    // Update patient timers + states
    for (const p of this.patients) {
      if (p.state === "active") {
        p.timeLeft -= pausedDt;
        if (p.timeLeft <= 0) {
          p.state = "dead";
          p.alive = false;
          p.linger = DEAD_LINGER_SEC;
          this.spawn.died += 1;
          p.ui.setText("💀");
        } else {
          p.ui.setText(`${p.face}\n${p.icon}\n${Math.ceil(p.timeLeft)}`);
        }
      } else if (p.state === "sleeping") {
        p.sleepLeft -= pausedDt;
        if (p.sleepLeft <= 0) {
          this._startNextRequest(p);
        } else {
          p.ui.setText(`${p.face}\n💤\n${Math.ceil(p.sleepLeft)}`);
        }
      } else if (p.state === "discharged" || p.state === "dead") {
        p.linger -= pausedDt;
      }
    }

    // Remove finished after linger
    this.patients = this.patients.filter((p) => {
      if ((p.state === "discharged" || p.state === "dead") && p.linger <= 0) {
        p.ui.destroy();
        return false;
      }
      return true;
    });

    // Movement speed affected by tray weight
    const speedBase = 120;
    const weight = this.tray.totalWeight();
    const speed = speedBase * speedMultiplierFromWeight(weight);

    // Keyboard
    let vx = 0,
      vy = 0;
    if (this.cursors.left.isDown || this.keysWASD.A.isDown) vx -= 1;
    if (this.cursors.right.isDown || this.keysWASD.D.isDown) vx += 1;
    if (this.cursors.up.isDown || this.keysWASD.W.isDown) vy -= 1;
    if (this.cursors.down.isDown || this.keysWASD.S.isDown) vy += 1;

    const v = new Phaser.Math.Vector2(vx, vy);
    if (v.length() > 1) v.normalize();

    const nextX = this.player.x + v.x * speed * dt;
    const nextY = this.player.y + v.y * speed * dt;
    const half = this.playerSize / 2;

    const tryMove = (x, y) => {
      const hitbox = new Phaser.Geom.Rectangle(x - half, y - half, this.playerSize, this.playerSize);
      return this._canOccupy(hitbox);
    };

    const movedX = tryMove(nextX, this.player.y);
    const movedY = tryMove(this.player.x, nextY);
    const movedXY = tryMove(nextX, nextY);

    if (movedXY) {
      this.player.setPosition(nextX, nextY);
    } else {
      if (movedX) this.player.x = nextX;
      if (movedY) this.player.y = nextY;
    }

    // Deliver
    if (!this.tray.isDragging() && Phaser.Input.Keyboard.JustDown(this.keyAction)) {
      this._tryDeliver();
    }

    // HUD
    const requests = this.patients
      .filter((p) => p.alive && p.state === "active")
      .map((p) => ({
        id: p.id,
        bedId: p.bedId,
        icon: p.icon,
        species: p.species,
        timeLeft: p.timeLeft,
        timeTotal: p.timeTotal ?? p.timeLeft,
      }))
      .sort((a, b) => (a.bedId ?? 0) - (b.bedId ?? 0));

    const activeCount = this.patients.filter((p) => p.alive && p.state === "active").length;

    this.hud.update({
      entered: this.spawn.entered,
      discharged: this.spawn.discharged,
      died: this.spawn.died,
      active: activeCount,
      requests,
    });
    this.hud.setHint(`${this.tray.debugString()} | Freccette/WASD per muoverti, SPAZIO per consegnare.`);
  }

  _isPlayerInSupply() {
    return this.layout.supply.contains(this.player.x, this.player.y);
  }

  _initSupplyBorder() {
    this.supplyBorder = this.add.graphics().setScrollFactor(0).setDepth(UI_DEPTH);
    this.uiLayer.add(this.supplyBorder);
    this._updateSupplyBorder(false);
  }

  _initSupplyOverlay() {
    const rect = this.layout?.supply;
    if (!rect) return;
    this.supplyOverlay = this.add.graphics().setDepth(OVERLAY_DEPTH).setVisible(false);
    this.worldLayer.add(this.supplyOverlay);
    this.supplyOverlayMask = this.make.graphics({ x: 0, y: 0, add: false });
    this.supplyOverlayMask.fillStyle(0xffffff, 1);
    this.supplyOverlayMask.fillRect(rect.x, rect.y, rect.width, rect.height);
    const mask = this.supplyOverlayMask.createGeometryMask();
    mask.invertAlpha = true;
    this.supplyOverlay.setMask(mask);
    this._redrawSupplyOverlay();
  }

  _redrawSupplyOverlay() {
    if (!this.supplyOverlay) return;
    const map = this.tilemap;
    const scale = this.mapScale || 1;
    const w = map ? map.width * map.tileWidth * scale : this.scale.width;
    const h = map ? map.height * map.tileHeight * scale : this.scale.height;
    this.supplyOverlay.clear();
    this.supplyOverlay.fillStyle(0x000000, OVERLAY_ALPHA);
    this.supplyOverlay.fillRect(0, 0, w, h);
  }

  _drawSupplyDebug() {
    if (!DEBUG_MAP || !this.layout?.supply) return;
    const rect = this.layout.supply;
    this.supplyDebug = this.add.graphics().setDepth(9);
    this.supplyDebug.fillStyle(0x00ffcc, 0.2);
    this.supplyDebug.fillRectShape(rect);
    this.supplyDebug.lineStyle(2, 0x00ffcc, 1);
    this.supplyDebug.strokeRectShape(rect);
    this.supplyDebugLabel = this.add.text(rect.x + 4, rect.y + 4, "SUPPLY", {
      fontFamily: "monospace",
      fontSize: "12px",
      color: "#00ffcc",
    }).setDepth(9);
  }

  _logMapDiagnostics() {
    if (!DEBUG_MAP) return;
    if (!this.mapData) {
      console.warn("[map] mapData missing (fallback layout in use)");
      return;
    }
    const layers = (this.mapData.layers || []).map((l) => `${l.name}:${l.type}`);
    const roomsLayer = this.mapData.layers?.find((l) => l.type === "objectgroup" && l.name === "rooms");
    const supplyObj = roomsLayer?.objects?.find((o) => o.type === "supply" || o.name?.toLowerCase().includes("supply"));
    console.warn("[map] layers:", layers.join(", "));
    console.warn("[map] roomsLayer:", !!roomsLayer, "supplyObj:", !!supplyObj);
    if (supplyObj) {
      console.warn("[map] supplyObj rect:", {
        x: supplyObj.x,
        y: supplyObj.y,
        w: supplyObj.width,
        h: supplyObj.height,
      });
    }
  }

  _updateSupplyBorder(active) {
    if (this.inSupply === active && this.supplyBorderDrawn) return;
    this.inSupply = active;
    this.supplyBorder.clear();
    const w = this.scale.width;
    const h = this.scale.height;
    const color = active ? 0xffcc00 : 0x000000;
    const alpha = active ? 1 : 0;
    this.supplyBorder.lineStyle(4, color, alpha);
    this.supplyBorder.strokeRect(0, 0, w, h);
    this.supplyBorderDrawn = active;
  }

  _updateSupplyOverlay(active) {
    if (!this.supplyOverlay) return;
    this.supplyOverlay.setVisible(active);
  }

  _buildWalkAreas() {
    if (this.tilemap) {
      const scale = this.mapScale || 1;
      const w = this.tilemap.width * this.tilemap.tileWidth * scale;
      const h = this.tilemap.height * this.tilemap.tileHeight * scale;
      const bounds = new Phaser.Geom.Rectangle(0, 0, w, h);
      return { areas: [bounds], bounds };
    }

    const { corridor, upperHall, supply, rooms } = this.layout;
    const roomRects = Object.values(rooms);
    const areas = [corridor, upperHall, supply, ...roomRects].filter(Boolean);
    const bounds = Phaser.Geom.Rectangle.Clone(areas[0]);
    areas.slice(1).forEach((r) => Phaser.Geom.Rectangle.Union(bounds, r, bounds));
    return { areas, bounds };
  }

  _pickStart() {
    const hall = this.layout.corridor;
    if (hall) {
      return { x: hall.centerX, y: hall.bottom - this.playerSize };
    }
    return { x: 320, y: 590 };
  }

  _buildCollisionFromWalls() {
    const map = this.tilemap;
    const wallsLayer = this.wallLayer?.layer?.data;
    if (!map || !wallsLayer) {
      this.blockedRects = [];
      return;
    }
    const scale = this.mapScale || 1;
    const tw = map.tileWidth * scale;
    const th = map.tileHeight * scale;
    this.blockedRects = [];
    for (const row of wallsLayer) {
      for (const tile of row) {
        if (!tile || tile.index <= 0) continue;
        const x = tile.x * tw;
        const y = tile.y * th;
        this.blockedRects.push(new Phaser.Geom.Rectangle(x, y, tw, th));
      }
    }
    // beds become colliders so the player doesn't stand on them
    if (this.bedSpots?.length) {
      this.bedSpots.forEach((b) => {
        const w = b.w || tw;
        const h = b.h || th;
        const x = b.x - w / 2;
        const y = b.y - h / 2;
        this.blockedRects.push(new Phaser.Geom.Rectangle(x, y, w, h));
      });
    }
    this.walkBounds = new Phaser.Geom.Rectangle(0, 0, map.width * tw, map.height * th);
  }

  _canOccupy(rect) {
    if (VLOG_MODE.disableColliders) return true;
    // Mantieni il player dentro ai limiti generali della mappa
    if (!this.walkBounds || !Phaser.Geom.Rectangle.ContainsRect(this.walkBounds, rect)) return false;

    // Blocchi derivati dal layer "walls"
    if (this.blockedRects?.some((b) => Phaser.Geom.Intersects.RectangleToRectangle(rect, b))) {
      return false;
    }

    return true;
  }

  _spawnPatient() {
    const used = new Set(this.patients.filter((p) => p.alive).map((p) => p.spotIndex));
    const free = this.bedSpots
      .map((s, i) => ({ ...s, i }))
      .filter((s) => s.isSpawn !== false && s.bedId != null)
      .filter((s) => !used.has(s.i) && this.spotCooldowns[s.i] <= 0);
    if (free.length === 0) return;

    const pick = free[Math.floor(Math.random() * free.length)];
    const p = this.spawn.createPatient();
    p.spotIndex = pick.i;
    p.x = pick.x;
    p.y = pick.y;
    p.bedId = pick.bedId;
    p.state = "active";

    p.face = p.species === "human" ? "🙂" : p.species === "cat" ? "🐱" : "👽";
    p.icon = Meds[p.medId].icon;
    p.timeTotal = p.timeLeft;

    p.ui = this.add.text(p.x - 18, p.y - 32, `${p.face}\n${p.icon}\n${Math.ceil(p.timeLeft)}`, {
      fontFamily: "monospace",
      fontSize: "14px",
      color: "#ffffff",
      align: "center",
    });
    this.worldLayer.add(p.ui);

    this.patients.push(p);
  }

  _tryDeliver() {
    const range = 28;
    let best = null;
    let bestD = Infinity;

    for (const p of this.patients) {
      if (!p.alive || p.state !== "active") continue;
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, p.x, p.y);
      if (d < range && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    if (!best) return;

    // need correct med in tray
    const ok = this.tray.removeOneMatching(best.medId);
    if (!ok) return;

    best.requestsDone += 1;

    if (best.requestsDone >= best.requestsTarget) {
      best.state = "discharged";
      best.alive = false;
      this.spawn.discharged += 1;
      best.ui.setText("✅");
      best.linger = DISCHARGED_LINGER_SEC;
      this.spotCooldowns[best.spotIndex] = RESPAWN_COOLDOWN_SEC;
      return;
    }

    // nap between requests
    best.state = "sleeping";
    best.sleepLeft = Phaser.Math.FloatBetween(NAP_MIN_SEC, NAP_MAX_SEC);
    best.ui.setText(`${best.face}\n💤\n${Math.ceil(best.sleepLeft)}`);
  }

  _startNextRequest(p) {
    p.state = "active";
    p.medId = this.spawn.pickMedForSpecies(p.species);
    p.icon = Meds[p.medId].icon;
    p.timeLeft = this.spawn.timeForSeverity(this.spawn.pickSeverity());
    p.timeTotal = p.timeLeft;
    p.ui.setText(`${p.face}\n${p.icon}\n${Math.ceil(p.timeLeft)}`);
  }
}
