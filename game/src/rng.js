// Seeded random numbers for VEYRA REACH.
// One tiny generator (mulberry32) drives the whole star system, so a seed
// number fully determines the layout: planets, rocks and flares alike.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick an integer in [lo, hi) from a rng function.
export function rollInt(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo));
}

// Pick a float in [lo, hi) from a rng function.
export function rollFloat(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

// Shuffle a copy of an array in place, using the seeded rng.
export function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}
