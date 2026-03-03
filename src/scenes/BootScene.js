import Phaser from "phaser";
import { UI_FLAGS } from "../config/ui.js";

export default class BootScene extends Phaser.Scene {
  constructor() { super("Boot"); }

  preload() {
    // Tilemap + tilesets
    const mapUrl = new URL("../assets/maps/first-test-clinic.json", import.meta.url).href;
    const aptUrl = new URL("../assets/tilesets/apartmentA5demo.png", import.meta.url).href;
    this.load.tilemapTiledJSON("clinic-map", mapUrl);
    this.load.image("tiles-apartment", aptUrl);
    if (!UI_FLAGS.textOnly) {
      // Force Vite to emit real files (avoid data: inline SVG that breaks Phaser's loader)
      const cabinetBodyUrl = new URL("../assets/UI/cabinet-body.svg?url", import.meta.url).href;
      const cabinetDoorUrl = new URL("../assets/UI/cabinet-door.svg?url", import.meta.url).href;
      const cartInnerUrl = new URL("../assets/UI/CART-inner.svg?url", import.meta.url).href;
      const cartOuterUrl = new URL("../assets/UI/CART-outer.svg?url", import.meta.url).href;
      this.load.svg("ui-cabinet-body", cabinetBodyUrl, { width: 200, height: 250 });
      this.load.svg("ui-cabinet-door", cabinetDoorUrl, { width: 200, height: 250 });
      this.load.svg("ui-cart-inner", cartInnerUrl, { width: 222, height: 264 });
      this.load.svg("ui-cart-outer", cartOuterUrl, { width: 222, height: 264 });
    }
  }

  create() {
    // Niente asset per ora: faccine/emoji via testo
    this.scene.start("Game");
  }
}
