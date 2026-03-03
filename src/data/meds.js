export const Species = Object.freeze({
  HUMAN: "human",
  CAT: "cat",
  ALIEN: "alien",
});

export const MedId = Object.freeze({
  // humans
  PILLS: "pills",
  BLOODBAG: "bloodbag",
  // cats
  MILK: "milk",
  VACCINE: "vaccine",
  // aliens
  LAVALAMP: "lavalamp",
  SNAKES: "snakes",
});

export const SpeciesColors = Object.freeze({
  [Species.HUMAN]: 0x3b6bff, // blu
  [Species.CAT]: 0xf28c28,   // arancio
  [Species.ALIEN]: 0x32b45f, // verde
});

export const Meds = Object.freeze({
  [MedId.PILLS]:    { id: MedId.PILLS,    label: "Pills",    icon: "💊", species: Species.HUMAN, w: 1, h: 1, weight: 1, color: SpeciesColors[Species.HUMAN] },
  [MedId.BLOODBAG]: { id: MedId.BLOODBAG, label: "Blood",    icon: "🩸", species: Species.HUMAN, w: 1, h: 2, weight: 2, color: SpeciesColors[Species.HUMAN] },
  [MedId.MILK]:     { id: MedId.MILK,     label: "Milk",     icon: "🥛", species: Species.CAT,   w: 1, h: 1, weight: 2, color: SpeciesColors[Species.CAT] },
  [MedId.VACCINE]:  { id: MedId.VACCINE,  label: "Vaccine",  icon: "💉", species: Species.CAT,   w: 1, h: 2, weight: 1, color: SpeciesColors[Species.CAT] },
  [MedId.LAVALAMP]: { id: MedId.LAVALAMP, label: "Lava",     icon: "🧪", species: Species.ALIEN, w: 1, h: 1, weight: 3, color: SpeciesColors[Species.ALIEN] },
  [MedId.SNAKES]:   { id: MedId.SNAKES,   label: "Snakes",   icon: "🐍", species: Species.ALIEN, w: 1, h: 3, weight: 1, color: SpeciesColors[Species.ALIEN] },
});

export const MedList = Object.values(Meds);
