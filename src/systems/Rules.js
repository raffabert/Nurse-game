import { Species } from "../data/meds.js";

/**
 * Compatibilità:
 * - Human + Cat OK
 * - Alien + Cat OK
 * - Human + Alien NOT OK
 */
export function isSpeciesMixAllowed(speciesSet) {
  const hasHuman = speciesSet.has(Species.HUMAN);
  const hasAlien = speciesSet.has(Species.ALIEN);
  return !(hasHuman && hasAlien);
}

export function speedMultiplierFromWeight(totalWeight) {
  // proposta MVP: 0–3 => 1.0, 4–6 => 0.85, 7–9 => 0.70, 10+ => 0.55
  if (totalWeight <= 3) return 1.0;
  if (totalWeight <= 6) return 0.85;
  if (totalWeight <= 9) return 0.70;
  return 0.55;
}
