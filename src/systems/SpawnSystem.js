import { Species, MedId } from "../data/meds.js";

function pickWeighted(rng, options) {
  const total = options.reduce((s, o) => s + o.w, 0);
  let x = rng() * total;
  for (const o of options) {
    x -= o.w;
    if (x <= 0) return o.v;
  }
  return options[options.length - 1].v;
}

export default class SpawnSystem {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.entered = 0;
    this.discharged = 0;
    this.died = 0;

    this.maxActive = 2;
    this.spawnInterval = 7;
    this.timerBase = 20;

    this._spawnAcc = 0;
  }

  phase() {
    if (this.discharged <= 2) return 0;
    if (this.discharged <= 5) return 1;
    return 2;
  }

  updateTuning() {
    const p = this.phase();
    if (p === 0) { this.maxActive = 2; this.spawnInterval = 7; this.timerBase = 20; }
    if (p === 1) { this.maxActive = 3; this.spawnInterval = 6; this.timerBase = 18; }
    if (p === 2) { this.maxActive = 4; this.spawnInterval = 5; this.timerBase = 16; }
  }

  pickSeverity() {
    const p = this.phase();
    if (p === 0) return pickWeighted(this.rng, [{ v: 0, w: 30 }, { v: 1, w: 70 }]);
    if (p === 1) return pickWeighted(this.rng, [{ v: 0, w: 30 }, { v: 1, w: 60 }, { v: 2, w: 10 }]);
    return pickWeighted(this.rng, [{ v: 0, w: 25 }, { v: 1, w: 55 }, { v: 2, w: 20 }]);
  }

  timeForSeverity(sev) {
    if (sev === 0) return this.timerBase + 2;
    if (sev === 2) return this.timerBase - 2;
    return this.timerBase;
  }

  pickSpecies() {
    const p = this.phase();
    if (p === 0) return pickWeighted(this.rng, [
      { v: Species.HUMAN, w: 50 }, { v: Species.CAT, w: 50 }, { v: Species.ALIEN, w: 0 }
    ]);
    if (p === 1) return pickWeighted(this.rng, [
      { v: Species.HUMAN, w: 40 }, { v: Species.CAT, w: 35 }, { v: Species.ALIEN, w: 25 }
    ]);
    return pickWeighted(this.rng, [
      { v: Species.HUMAN, w: 35 }, { v: Species.CAT, w: 30 }, { v: Species.ALIEN, w: 35 }
    ]);
  }

  pickMedForSpecies(species) {
    if (species === Species.HUMAN) {
      return pickWeighted(this.rng, [{ v: MedId.PILLS, w: 70 }, { v: MedId.BLOODBAG, w: 30 }]);
    }
    if (species === Species.CAT) {
      return pickWeighted(this.rng, [{ v: MedId.MILK, w: 60 }, { v: MedId.VACCINE, w: 40 }]);
    }
    return pickWeighted(this.rng, [{ v: MedId.LAVALAMP, w: 80 }, { v: MedId.SNAKES, w: 20 }]);
  }

  pickRequestsTarget() {
    const p = this.phase();
    if (p === 0) return pickWeighted(this.rng, [{ v: 3, w: 80 }, { v: 4, w: 20 }]);
    if (p === 1) return pickWeighted(this.rng, [{ v: 3, w: 30 }, { v: 4, w: 60 }, { v: 5, w: 10 }]);
    return pickWeighted(this.rng, [{ v: 4, w: 40 }, { v: 5, w: 50 }, { v: 6, w: 10 }]);
  }

  tick(dt, activeCount) {
    this.updateTuning();
    this._spawnAcc += dt;
    if (activeCount >= this.maxActive) return false;
    if (this._spawnAcc < this.spawnInterval) return false;
    this._spawnAcc = 0;
    return true;
  }

  createPatient() {
    const species = this.pickSpecies();
    const medId = this.pickMedForSpecies(species);
    const severity = this.pickSeverity();
    const time = this.timeForSeverity(severity);

    this.entered += 1;

    return {
      id: `p${this.entered}`,
      species,
      medId,
      severity,
      timeLeft: time,
      requestsDone: 0,
      requestsTarget: this.pickRequestsTarget(),
      alive: true,
    };
  }
}
