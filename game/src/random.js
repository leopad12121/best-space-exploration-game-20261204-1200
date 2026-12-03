// Seeded random numbers for VEYRA REACH. The whole game is deterministic under a
// fixed seed: same seed, same star system, same asteroid drift, same flare times.
// Nothing in the simulation uses Math.random or the wall clock.
export function createRandom(seed) {
  let a = seed >>> 0;
  if (a === 0) a = 0x9e3779b9;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from a seeded rng. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Float in [min, max) from a seeded rng. */
export function randFloat(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of an array from a seeded rng. */
export function randPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
