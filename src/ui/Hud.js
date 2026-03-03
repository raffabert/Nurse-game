import Phaser from "phaser";
import { SpeciesColors } from "../data/meds.js";

const REQUEST_SIZE = 60;
const REQUEST_GAP = 8;
const BADGE_SIZE = 22;
const RING_WIDTH = 4;

const BAR_STATS_COLOR = 0xf0c7ff;
const BAR_REQ_COLOR = 0xf7e3ff;
const TEXT_DARK = "#4a2a5a";
const TEXT_MUTED = "#6a4b7b";
const TEXT_LIGHT = "#f0f0f0";
const TEXT_MUTED_LIGHT = "#c9c9c9";

function ringColorFromPct(pct) {
  if (pct <= 0.3) return 0xe74747;
  if (pct <= 0.6) return 0xf3c623;
  return 0x3ecf76;
}

export default class Hud {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.depth = opts.depth ?? 0;
    this.layout = opts.layout;
    this.layer = opts.layer;
    this.textOnly = opts.textOnly ?? false;

    const { LEFT_W, TOP_STATS_H, TOP_REQ_H, WORLD_SIZE } = this.layout;
    const mainColor = this.textOnly ? TEXT_LIGHT : TEXT_DARK;
    const mutedColor = this.textOnly ? TEXT_MUTED_LIGHT : TEXT_MUTED;

    if (!this.textOnly) {
      this.bg = this._add(scene.add.graphics().setScrollFactor(0).setDepth(this.depth));
      this._drawBackground();
    }

    this.topText = this._add(scene.add.text(12, TOP_STATS_H / 2, "", {
      fontFamily: "monospace",
      fontSize: "19px",
      fontStyle: "bold",
      color: mainColor,
    }).setOrigin(0, 0.5).setScrollFactor(0).setDepth(this.depth + 1));

    this.bottomText = this._add(scene.add.text(12, TOP_STATS_H + TOP_REQ_H + WORLD_SIZE - 22, "", {
      fontFamily: "monospace",
      fontSize: "12px",
      color: mutedColor,
    }).setScrollFactor(0).setDepth(this.depth + 1));

    if (this.textOnly) {
      this.requestsText = this._add(scene.add.text(12, TOP_STATS_H + 6, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: mainColor,
        lineSpacing: 2,
      }).setScrollFactor(0).setDepth(this.depth + 1));
    } else {
      this.requestItems = new Map();
      this.requestOrigin = { x: 12, y: TOP_STATS_H, h: TOP_REQ_H };
      this.requestBarWidth = LEFT_W;
    }
  }

  _add(obj) {
    if (this.layer) this.layer.add(obj);
    return obj;
  }

  _drawBackground() {
    const { LEFT_W, TOP_STATS_H, TOP_REQ_H } = this.layout;
    this.bg.clear();
    this.bg.fillStyle(BAR_STATS_COLOR, 1);
    this.bg.fillRect(0, 0, LEFT_W, TOP_STATS_H);
    this.bg.fillStyle(BAR_REQ_COLOR, 1);
    this.bg.fillRect(0, TOP_STATS_H, LEFT_W, TOP_REQ_H);
  }

  update({ entered, discharged, died, active, requests }) {
    this.topText.setText(
      `Entered:${entered}  Discharged:${discharged}/8  Died:${died}  Active:${active}`
    );
    if (this.textOnly) {
      this._updateRequestsText(requests || []);
    } else {
      this._updateRequests(requests || []);
    }
  }

  setHint(msg) {
    this.bottomText.setText(msg);
  }

  _updateRequests(requests) {
    const seen = new Set();
    const maxPerRow = Math.floor((this.requestBarWidth - this.requestOrigin.x * 2 + REQUEST_GAP) / (REQUEST_SIZE + REQUEST_GAP));
    requests.forEach((req, i) => {
      const id = req.id ?? `req-${i}`;
      let item = this.requestItems.get(id);
      if (!item) {
        item = this._createRequestItem();
        this.requestItems.set(id, item);
      }
      const col = i % Math.max(1, maxPerRow);
      const row = Math.floor(i / Math.max(1, maxPerRow));
      this._positionRequestItem(item, col, row);
      this._renderRequestItem(item, req);
      seen.add(id);
    });

    for (const [id, item] of this.requestItems) {
      if (seen.has(id)) continue;
      item.destroy();
      this.requestItems.delete(id);
    }
  }

  _updateRequestsText(requests) {
    if (!this.requestsText) return;
    if (!requests.length) {
      this.requestsText.setText("No requests");
      return;
    }
    const lines = requests.map((req) => {
      const bed = req.bedId ?? "?";
      const icon = req.icon || "?";
      const secs = Math.ceil(req.timeLeft ?? 0);
      return `Bed ${bed}: ${icon} ${secs}s`;
    });
    this.requestsText.setText(lines.join("\n"));
  }

  _createRequestItem() {
    const ring = this._add(this.scene.add.graphics().setScrollFactor(0).setDepth(this.depth + 2));
    const icon = this._add(this.scene.add.text(0, 0, "", {
      fontFamily: "monospace",
      fontSize: "24px",
      color: TEXT_DARK,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(this.depth + 3));

    const badge = this._add(this.scene.add.rectangle(0, 0, BADGE_SIZE, BADGE_SIZE, 0xffffff, 1)
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(this.depth + 4));

    const badgeText = this._add(this.scene.add.text(0, 0, "", {
      fontFamily: "monospace",
      fontSize: "12px",
      color: "#ffffff",
      fontStyle: "bold",
    }).setOrigin(0.5).setScrollFactor(0).setDepth(this.depth + 5));

    return {
      ring,
      icon,
      badge,
      badgeText,
      destroy: () => {
        ring.destroy();
        icon.destroy();
        badge.destroy();
        badgeText.destroy();
      },
    };
  }

  _positionRequestItem(item, col, row) {
    const y = this.requestOrigin.y + this.requestOrigin.h / 2 + row * (REQUEST_SIZE + 6);
    const x = this.requestOrigin.x + REQUEST_SIZE / 2 + col * (REQUEST_SIZE + REQUEST_GAP);
    item.centerX = x;
    item.centerY = y;
    item.icon.setPosition(x, y + 1);
    item.badge.setPosition(x + REQUEST_SIZE / 2 - 6, y - REQUEST_SIZE / 2 + 6);
    item.badgeText.setPosition(x + REQUEST_SIZE / 2 - 6, y - REQUEST_SIZE / 2 + 6);
  }

  _renderRequestItem(item, req) {
    const pct = req.timeTotal > 0 ? Math.max(0, Math.min(1, req.timeLeft / req.timeTotal)) : 0;
    const ringColor = ringColorFromPct(pct);
    const borderColor = SpeciesColors[req.species] ?? 0x666666;

    const circleR = 24;
    const ringR = 28;

    item.ring.clear();
    item.ring.fillStyle(0xffffff, 1);
    item.ring.fillCircle(item.centerX, item.centerY, circleR);
    item.ring.lineStyle(3, borderColor, 1);
    item.ring.strokeCircle(item.centerX, item.centerY, circleR);
    item.ring.lineStyle(RING_WIDTH, ringColor, 1);
    item.ring.beginPath();
    item.ring.arc(
      item.centerX,
      item.centerY,
      ringR,
      Phaser.Math.DegToRad(-90),
      Phaser.Math.DegToRad(-90 + 360 * pct),
      false
    );
    item.ring.strokePath();

    item.icon.setText(req.icon || "?");

    item.badge.fillColor = borderColor;
    item.badgeText.setText(req.bedId ?? "?");
  }
}
