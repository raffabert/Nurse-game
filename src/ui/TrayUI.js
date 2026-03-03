import Phaser from "phaser";
import { Meds, SpeciesColors } from "../data/meds.js";
import { isSpeciesMixAllowed } from "../systems/Rules.js";

const TRAY_CELL_POINTS = [
  [
    { x: 16.21, y: 131.26 },
    { x: 50.51, y: 151.06 },
    { x: 84.81, y: 131.25 },
    { x: 50.51, y: 111.45 },
  ],
  [
    { x: 119.11, y: 111.45 },
    { x: 84.81, y: 131.25 },
    { x: 50.51, y: 111.45 },
    { x: 84.81, y: 91.65 },
  ],
  [
    { x: 153.41, y: 91.65 },
    { x: 119.11, y: 111.45 },
    { x: 84.81, y: 91.65 },
    { x: 119.11, y: 71.85 },
  ],
  [
    { x: 187.71, y: 111.45 },
    { x: 153.41, y: 131.25 },
    { x: 119.11, y: 111.45 },
    { x: 153.41, y: 91.65 },
  ],
  [
    { x: 153.41, y: 131.26 },
    { x: 119.11, y: 151.06 },
    { x: 84.81, y: 131.26 },
    { x: 119.11, y: 111.46 },
  ],
  [
    { x: 119.11, y: 151.06 },
    { x: 84.81, y: 170.86 },
    { x: 50.51, y: 151.06 },
    { x: 84.81, y: 131.26 },
  ],
  [
    { x: 153.41, y: 170.86 },
    { x: 119.11, y: 190.66 },
    { x: 84.81, y: 170.86 },
    { x: 119.11, y: 151.06 },
  ],
  [
    { x: 187.7, y: 151.06 },
    { x: 153.4, y: 170.86 },
    { x: 119.1, y: 151.06 },
    { x: 153.4, y: 131.26 },
  ],
  [
    { x: 222, y: 131.25 },
    { x: 187.7, y: 151.06 },
    { x: 153.4, y: 131.25 },
    { x: 187.7, y: 111.45 },
  ],
];

const PANEL_BG = 0xeec7ff;
const PANEL_DIV = 0xc9a3d8;
const LABEL_COLOR = "#4a2a5a";
const LABEL_LIGHT = "#f0f0f0";
const LABEL_MUTED_LIGHT = "#c9c9c9";
const ITEM_ICON_SIZE = 24;
const ITEM_ALPHA_DISABLED = 0.35;
const OVERLAY_ALPHA = 0.35;
const OVERLAY_ALPHA_PREVIEW = 0.25;

function centroid(points) {
  const sum = points.reduce(
    (acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }),
    { x: 0, y: 0 }
  );
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function buildLocalCells() {
  const cells = TRAY_CELL_POINTS.map((points) => ({
    points,
    center: centroid(points),
  }));

  const sorted = [...cells].sort((a, b) => a.center.y - b.center.y);
  const rows = [sorted.slice(0, 3), sorted.slice(3, 6), sorted.slice(6, 9)];
  rows.forEach((rowCells, row) => {
    rowCells.sort((a, b) => a.center.x - b.center.x);
    rowCells.forEach((cell, col) => {
      cell.row = row;
      cell.col = col;
    });
  });

  return cells;
}

const LOCAL_TRAY_CELLS = buildLocalCells();

export default class TrayUI {
  constructor(scene, opts) {
    this.scene = scene;
    this.depth = opts.depth ?? 0;
    this.layout = opts.layout;
    this.layer = opts.layer;
    this.textOnly = opts.textOnly ?? false;

    this.cols = 3;
    this.rows = 3;

    this.itemsInTray = [];
    this.dragging = null;
    this.preview = null;
    this.lastError = "";
    this.accessEnabled = true;
    this.isOpen = false;

    this.panelX = this.layout.LEFT_W;
    this.panelW = this.layout.RIGHT_W;
    this.panelH = this.layout.TOP_STATS_H + this.layout.TOP_REQ_H + this.layout.WORLD_SIZE;
    this.panelCenterX = this.panelX + this.panelW / 2;

    if (this.textOnly) {
      this._drawTextOnly();
    } else {
      this._drawPanel();
      this._drawCabinet();
      this._drawTray();
      this._drawCabinetItems();
    }

    this.setAccessEnabled(false);
  }

  _add(obj) {
    if (this.layer) this.layer.add(obj);
    return obj;
  }

  _drawPanel() {
    const bg = this.scene.add.rectangle(this.panelCenterX, this.panelH / 2, this.panelW, this.panelH, PANEL_BG, 1)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(this.depth);
    const divider = this.scene.add.rectangle(this.panelX + 1, this.panelH / 2, 2, this.panelH, PANEL_DIV, 1)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 1);
    this._add(bg);
    this._add(divider);
  }

  _drawCabinet() {
    const label = this.scene.add.text(this.panelCenterX, 18, "SUPPLY", {
      fontFamily: "monospace",
      fontSize: "14px",
      fontStyle: "bold",
      color: LABEL_COLOR,
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(this.depth + 2);

    const cabinetTop = 40;
    this.cabinetScale = 1;
    this.cabinetBody = this.scene.add.image(this.panelCenterX, cabinetTop, "ui-cabinet-body")
      .setOrigin(0.5, 0)
      .setScale(this.cabinetScale)
      .setScrollFactor(0)
      .setDepth(this.depth + 2);

    this.cabinetDoor = this.scene.add.image(this.panelCenterX, cabinetTop, "ui-cabinet-door")
      .setOrigin(0.5, 0)
      .setScale(this.cabinetScale)
      .setScrollFactor(0)
      .setDepth(this.depth + 5);

    this.cabinetDoorClosed = { x: this.cabinetDoor.x, y: this.cabinetDoor.y };

    this._add(label);
    this._add(this.cabinetBody);
    this._add(this.cabinetDoor);
  }

  _drawTray() {
    this.trayLabel = this._add(this.scene.add.text(this.panelCenterX, 328, "TRAY", {
      fontFamily: "monospace",
      fontSize: "14px",
      fontStyle: "bold",
      color: LABEL_COLOR,
    }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(this.depth + 2));

    this.trayScale = 1;
    const trayW = 222 * this.trayScale;
    const trayH = 264 * this.trayScale;
    this.trayX = this.panelCenterX - trayW / 2;
    this.trayY = 350;

    this.trayInner = this.scene.add.image(this.trayX, this.trayY, "ui-cart-inner")
      .setOrigin(0, 0)
      .setScale(this.trayScale)
      .setScrollFactor(0)
      .setDepth(this.depth + 2);

    this.trayOverlay = this.scene.add.graphics().setScrollFactor(0).setDepth(this.depth + 3);

    this.trayOuter = this.scene.add.image(this.trayX, this.trayY, "ui-cart-outer")
      .setOrigin(0, 0)
      .setScale(this.trayScale)
      .setScrollFactor(0)
      .setDepth(this.depth + 4);

    this._add(this.trayInner);
    this._add(this.trayOverlay);
    this._add(this.trayOuter);

    this._buildTrayCells();
  }

  _buildTrayCells() {
    this.cells = [];
    this.cellByRC = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
    LOCAL_TRAY_CELLS.forEach((cell) => {
      const points = cell.points.map((p) => ({
        x: this.trayX + p.x * this.trayScale,
        y: this.trayY + p.y * this.trayScale,
      }));
      const poly = new Phaser.Geom.Polygon(points);
      const center = centroid(points);
      const scaled = { row: cell.row, col: cell.col, points, poly, center };
      this.cells.push(scaled);
      this.cellByRC[cell.row][cell.col] = scaled;
    });
  }

  _drawCabinetItems() {
    const shelfYs = [68, 146, 224];
    const shelfX = [-42, 42];
    const medIds = Object.keys(Meds);
    this.cabinetItems = [];

    medIds.forEach((medId, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2;
      const x = this.panelCenterX + shelfX[col];
      const y = 40 + shelfYs[row];

      const icon = this.scene.add.text(x, y, Meds[medId].icon, {
        fontFamily: "monospace",
        fontSize: `${ITEM_ICON_SIZE}px`,
        color: LABEL_COLOR,
      }).setOrigin(0.5).setScrollFactor(0).setDepth(this.depth + 4);

      const hit = this.scene.add.rectangle(x, y, 32, 32, 0x000000, 0)
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(this.depth + 6)
        .setInteractive({ useHandCursor: true });

      hit.on("pointerdown", (pointer) => {
        this._startDragNew(medId, pointer.x, pointer.y);
      });

      this._add(icon);
      this._add(hit);
      this.cabinetItems.push({ medId, icon, hit });
    });
  }

  _drawTextOnly() {
    const padding = 12;
    const gap = 8;
    const boxH = 28;
    const boxW = Math.floor((this.panelW - padding * 2 - gap) / 2);
    const labelX = this.panelX + padding;

    let y = 12;
    this.textSupplyLabel = this._add(this.scene.add.text(labelX, y, "SUPPLY (tap+drag)", {
      fontFamily: "monospace",
      fontSize: "14px",
      fontStyle: "bold",
      color: LABEL_LIGHT,
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(this.depth + 2));

    y += 18;
    this.textSupplyItems = [];
    const medIds = Object.keys(Meds);
    medIds.forEach((medId, i) => {
      const row = Math.floor(i / 2);
      const col = i % 2;
      const x = this.panelX + padding + col * (boxW + gap);
      const boxY = y + row * (boxH + gap);
      const med = Meds[medId];

      const box = this.scene.add.rectangle(x + boxW / 2, boxY + boxH / 2, boxW, boxH, 0x1d1f2a, 0.95)
        .setStrokeStyle(1, 0x6f6f7f, 1)
        .setScrollFactor(0)
        .setDepth(this.depth + 1);

      const label = this.scene.add.text(x + 6, boxY + boxH / 2, `${med.icon} ${med.label} ${med.w}x${med.h}`, {
        fontFamily: "monospace",
        fontSize: "12px",
        color: LABEL_LIGHT,
      }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(this.depth + 2);

      const hit = this.scene.add.rectangle(x + boxW / 2, boxY + boxH / 2, boxW, boxH, 0x000000, 0)
        .setScrollFactor(0)
        .setDepth(this.depth + 3)
        .setInteractive({ useHandCursor: true });

      hit.on("pointerdown", (pointer) => {
        this._startDragNew(medId, pointer.x, pointer.y);
      });

      this._add(box);
      this._add(label);
      this._add(hit);
      this.textSupplyItems.push({ medId, box, label, hit });
    });

    const rows = Math.ceil(medIds.length / 2);
    y += rows * (boxH + gap) + 8;

    this.trayLabel = this._add(this.scene.add.text(labelX, y, "TRAY (3x3)", {
      fontFamily: "monospace",
      fontSize: "14px",
      fontStyle: "bold",
      color: LABEL_LIGHT,
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(this.depth + 2));

    y += 18;
    const cellSize = 28;
    const gridW = cellSize * this.cols;
    const gridH = cellSize * this.rows;
    const gridX = this.panelX + Math.floor((this.panelW - gridW) / 2);
    const gridY = y + 6;

    this.trayGrid = this._add(this.scene.add.graphics().setScrollFactor(0).setDepth(this.depth + 1));
    this.trayGrid.lineStyle(1, 0x8d8d9b, 1);
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const x = gridX + col * cellSize;
        const y = gridY + row * cellSize;
        this.trayGrid.strokeRect(x, y, cellSize, cellSize);
      }
    }
    this.trayOverlay = this._add(this.scene.add.graphics().setScrollFactor(0).setDepth(this.depth + 2));

    this.cells = [];
    this.cellByRC = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const rect = new Phaser.Geom.Rectangle(gridX + col * cellSize, gridY + row * cellSize, cellSize, cellSize);
        const cell = { row, col, rect, center: { x: rect.centerX, y: rect.centerY } };
        this.cells.push(cell);
        this.cellByRC[row][col] = cell;
      }
    }

    this.textTrayStatus = this._add(this.scene.add.text(labelX, this.panelH - 20, "", {
      fontFamily: "monospace",
      fontSize: "12px",
      color: LABEL_MUTED_LIGHT,
    }).setOrigin(0, 0).setScrollFactor(0).setDepth(this.depth + 2));

    this._refreshTextTray();
  }

  _refreshTextTray() {
    if (!this.textOnly) return;
    if (this.textTrayStatus) this.textTrayStatus.setText(this._trayStatusText());
    this._redrawTrayOverlay();
  }

  _trayStatusText() {
    const ids = this.itemsInTray.map((it) => it.medId).join(", ");
    return `Items:${this.itemsInTray.length} Weight:${this.totalWeight()} Err:${this.lastError || "-"} [${ids}]`;
  }

  _addTextOnlyMed(medId) {
    if (!this.accessEnabled) return;
    const med = Meds[medId];
    const speciesSet = new Set(this.itemsInTray.map((it) => it.med.species));
    speciesSet.add(med.species);
    if (!isSpeciesMixAllowed(speciesSet)) {
      this.lastError = "Human + Alien not allowed";
      this._refreshTextTray();
      return;
    }

    const placement = this._findPlacement(med.w, med.h);
    if (!placement) {
      this.lastError = "Non ci sta";
      this._refreshTextTray();
      return;
    }

    const cell = this.cellByRC?.[placement.row]?.[placement.col];
    if (!cell?.center) {
      this.lastError = "Non ci sta";
      this._refreshTextTray();
      return;
    }

    const placed = this._tryPlace(cell.center.x, cell.center.y, {
      medId,
      cellW: med.w,
      cellH: med.h,
    });
    if (!placed) {
      this._refreshTextTray();
    }
  }

  _findPlacement(w, h) {
    for (let row = 0; row <= this.rows - h; row++) {
      for (let col = 0; col <= this.cols - w; col++) {
        const cand = { x: col, y: row, w, h };
        const overlap = this.itemsInTray.some((it) => rectsOverlap(cand, it));
        if (!overlap) return { col, row };
      }
    }
    return null;
  }

  _startDragNew(medId, x, y) {
    if (!this.accessEnabled) return;
    const med = Meds[medId];

    const icon = this.scene.add.text(x, y, med.icon, {
      fontFamily: "monospace",
      fontSize: "26px",
      color: "#ffffff",
    }).setOrigin(0.5).setScrollFactor(0).setDepth(this.depth + 8);
    this._add(icon);

    this.dragging = {
      medId,
      med,
      icon,
      cellW: med.w,
      cellH: med.h,
    };

    this._updateDragVisual(this.dragging, x, y);
    this._updatePreview(x, y, this.dragging);

    this.scene.input.on("pointermove", this._onMove, this);
    this.scene.input.once("pointerup", this._onUp, this);
    this.scene.input.keyboard.on("keydown-SPACE", this._onRotateKey, this);
  }

  _onMove(pointer) {
    if (!this.dragging) return;
    this._updateDragVisual(this.dragging, pointer.x, pointer.y);
    this._updatePreview(pointer.x, pointer.y, this.dragging);
  }

  _onUp(pointer) {
    this._detachDragHandlers();
    if (!this.dragging) return;

    const placed = this._tryPlace(pointer.x, pointer.y, this.dragging);
    this.dragging.icon.destroy();
    this.dragging = null;
    this.preview = null;
    this._redrawTrayOverlay();

    if (!placed) return;
  }

  _detachDragHandlers() {
    this.scene.input.off("pointermove", this._onMove, this);
    this.scene.input.off("pointerup", this._onUp, this);
    this.scene.input.keyboard.off("keydown-SPACE", this._onRotateKey, this);
  }

  _updateDragVisual(drag, centerX, centerY) {
    drag.icon.setPosition(centerX, centerY);
  }

  _onRotateKey(event) {
    if (!this.dragging) return;
    event?.stopPropagation?.();
    if (this.dragging.cellW === this.dragging.cellH) return;
    const tmp = this.dragging.cellW;
    this.dragging.cellW = this.dragging.cellH;
    this.dragging.cellH = tmp;
    this._updatePreview(this.dragging.icon.x, this.dragging.icon.y, this.dragging);
  }

  _updatePreview(x, y, drag) {
    const cell = this._cellFromPoint(x, y);
    if (!cell) {
      this.preview = null;
      this._redrawTrayOverlay();
      return;
    }

    const cells = this._cellsForPlacement(cell.col, cell.row, drag.cellW, drag.cellH);
    if (!cells) {
      this.preview = null;
      this._redrawTrayOverlay();
      return;
    }

    this.preview = { cells, med: drag.med };
    this._redrawTrayOverlay();
  }

  _cellFromPoint(x, y) {
    for (const cell of this.cells) {
      if (cell.poly && Phaser.Geom.Polygon.Contains(cell.poly, x, y)) return cell;
      if (cell.rect && Phaser.Geom.Rectangle.Contains(cell.rect, x, y)) return cell;
    }
    return null;
  }

  _cellsForPlacement(col, row, w, h) {
    const cells = [];
    if (col < 0 || row < 0 || col + w > this.cols || row + h > this.rows) return null;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const cell = this.cellByRC[row + dy]?.[col + dx];
        if (!cell) return null;
        cells.push(cell);
      }
    }
    return cells;
  }

  _tryPlace(x, y, drag) {
    const med = Meds[drag.medId];
    const cell = this._cellFromPoint(x, y);
    if (!cell) {
      this.lastError = "Fuori dal vassoio";
      return false;
    }

    const wCells = drag.cellW ?? med.w;
    const hCells = drag.cellH ?? med.h;

    if (cell.col + wCells > this.cols || cell.row + hCells > this.rows) {
      this.lastError = "Non ci sta";
      return false;
    }

    for (const it of this.itemsInTray) {
      const a = { x: cell.col, y: cell.row, w: wCells, h: hCells };
      const b = { x: it.x, y: it.y, w: it.w, h: it.h };
      if (rectsOverlap(a, b)) {
        this.lastError = "Slot occupied";
        return false;
      }
    }

    const speciesSet = new Set(this.itemsInTray.map((it) => it.med.species));
    speciesSet.add(med.species);
    if (!isSpeciesMixAllowed(speciesSet)) {
      this.lastError = "Human + Alien not allowed";
      return false;
    }

    const cells = this._cellsForPlacement(cell.col, cell.row, wCells, hCells);
    if (!cells) {
      this.lastError = "Non ci sta";
      return false;
    }

    const center = centroid(cells.map((c) => c.center));
    const icon = this.scene.add.text(center.x, center.y - 4, med.icon, {
      fontFamily: "monospace",
      fontSize: "26px",
      color: "#ffffff",
    }).setOrigin(0.5).setScrollFactor(0).setDepth(this.depth + 7);
    this._add(icon);

    const placed = { medId: drag.medId, med, x: cell.col, y: cell.row, w: wCells, h: hCells, icon };
    icon.setInteractive({ useHandCursor: true });
    icon.on("pointerdown", () => this._removePlaced(placed));
    this.itemsInTray.push(placed);
    this.lastError = "";
    if (this.textOnly) this._refreshTextTray();
    this._redrawTrayOverlay();
    return true;
  }

  _removePlaced(item) {
    if (!this.accessEnabled) return;
    this._destroyItem(item);
    this.itemsInTray = this.itemsInTray.filter((it) => it !== item);
    if (this.textOnly) this._refreshTextTray();
    this._redrawTrayOverlay();
  }

  _destroyItem(item) {
    if (item.icon?.destroy) item.icon.destroy();
  }

  _redrawTrayOverlay() {
    if (!this.trayOverlay) return;
    this.trayOverlay.clear();

    const drawCells = (cells, color, alpha) => {
      this.trayOverlay.fillStyle(color, alpha);
      cells.forEach((cell) => {
        if (cell.points) {
          this.trayOverlay.fillPoints(cell.points, true);
        } else if (cell.rect) {
          this.trayOverlay.fillRect(cell.rect.x, cell.rect.y, cell.rect.width, cell.rect.height);
        }
      });
    };

    this.itemsInTray.forEach((it) => {
      const cells = this._cellsForPlacement(it.x, it.y, it.w, it.h);
      if (!cells) return;
      const color = SpeciesColors[it.med.species] ?? 0x666666;
      drawCells(cells, color, OVERLAY_ALPHA);
    });

    if (this.preview?.cells) {
      const color = SpeciesColors[this.preview.med.species] ?? 0x666666;
      drawCells(this.preview.cells, color, OVERLAY_ALPHA_PREVIEW);
    }
  }

  setCabinetOpen(open) {
    if (this.isOpen === open) return;
    this.isOpen = open;
    this.setAccessEnabled(open);

    if (this.textOnly) return;
    if (this.doorTween) this.doorTween.stop();
    const target = open
      ? { alpha: 0, x: this.cabinetDoorClosed.x + 8, y: this.cabinetDoorClosed.y - 6 }
      : { alpha: 1, x: this.cabinetDoorClosed.x, y: this.cabinetDoorClosed.y };

    this.doorTween = this.scene.tweens.add({
      targets: this.cabinetDoor,
      duration: 250,
      ease: "Sine.easeOut",
      ...target,
    });
  }

  setAccessEnabled(enabled) {
    if (this.accessEnabled === enabled) return;
    this.accessEnabled = enabled;

    if (this.textOnly) {
      const alpha = enabled ? 1 : ITEM_ALPHA_DISABLED;
      this.textSupplyItems?.forEach((item) => {
        item.box.setAlpha(alpha);
        item.label.setAlpha(alpha);
        if (enabled) item.hit.setInteractive({ useHandCursor: true });
        else item.hit.disableInteractive();
      });
      this.trayGrid?.setAlpha(alpha);
      this.trayOverlay?.setAlpha(alpha);
      this.itemsInTray.forEach((it) => {
        if (!it.icon) return;
        it.icon.setAlpha(alpha);
        if (enabled) it.icon.setInteractive({ useHandCursor: true });
        else it.icon.disableInteractive();
      });
      this._refreshTextTray();
      return;
    }

    if (!enabled && this.dragging) {
      this.dragging.icon.destroy();
      this.dragging = null;
      this.preview = null;
      this._detachDragHandlers();
    }

    const alpha = enabled ? 1 : ITEM_ALPHA_DISABLED;
    this.trayInner?.setAlpha(alpha);
    this.trayOuter?.setAlpha(alpha);
    this.trayOverlay?.setAlpha(alpha);
    this.trayLabel?.setAlpha(alpha);

    this.cabinetItems?.forEach((item) => {
      item.icon.setAlpha(alpha);
      if (enabled) item.hit.setInteractive({ useHandCursor: true });
      else item.hit.disableInteractive();
    });

    this.itemsInTray.forEach((it) => {
      it.icon.setAlpha(alpha);
      if (enabled) it.icon.setInteractive({ useHandCursor: true });
      else it.icon.disableInteractive();
    });

    this._redrawTrayOverlay();
  }

  isDragging() {
    return !!this.dragging;
  }

  removeOneMatching(medId) {
    const idx = this.itemsInTray.findIndex((it) => it.medId === medId);
    if (idx === -1) return false;
    const it = this.itemsInTray[idx];
    this._destroyItem(it);
    this.itemsInTray.splice(idx, 1);
    if (this.textOnly) this._refreshTextTray();
    this._redrawTrayOverlay();
    return true;
  }

  totalWeight() {
    return this.itemsInTray.reduce((sum, it) => sum + it.med.weight, 0);
  }

  debugString() {
    const ids = this.itemsInTray.map((it) => it.medId).join(", ");
    return `Tray: [${ids}]  Weight:${this.totalWeight()}  Err:${this.lastError || "-"}`;
  }
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
