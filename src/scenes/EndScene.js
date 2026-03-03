import Phaser from "phaser";

export default class EndScene extends Phaser.Scene {
  constructor() {
    super("End");
  }

  init(data) {
    this.stats = data;
  }

  create() {
    const { entered, discharged, died } = this.stats;

    const comment =
      died === 0
        ? "Ben fatto."
        : died <= 2
        ? "Ok… ma chi ti ha assunto?"
        : "Prima lavoravi in una macelleria?";

    this.add.text(
      24,
      160,
      `SHIFT OVER\n\nEntered: ${entered}\nDischarged: ${discharged}\nDied: ${died}\n\n${comment}\n\nClick/Tap to retry`,
      {
        fontFamily: "monospace",
        fontSize: "18px",
        color: "#e8e8ff",
      }
    );

    this.input.once("pointerdown", () => this.scene.start("Game"));
    this.input.keyboard.once("keydown-SPACE", () => this.scene.start("Game"));
  }
}
