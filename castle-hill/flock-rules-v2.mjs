export const SPECIES = ['chicken', 'block-sheep', 'pig'];
export const SPECIES_NAMES = ['Chicken', 'Sheep', 'Pig'];
export const FLOCK_SIZE = 15;
export const randomSpecies = (random = Math.random) => Math.floor(random() * SPECIES.length);

export function inBlast(x, z, targetX, targetZ, radius) {
  return (targetX - x) ** 2 + (targetZ - z) ** 2 <= radius ** 2;
}

export function roundWon(phase, humansHit) {
  return phase === 'result' && humansHit > 0;
}
