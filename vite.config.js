import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    // Prevent small SVGs from being inlined as data: URIs (Phaser load.svg expects base64)
    assetsInlineLimit: 0,
  },
});
