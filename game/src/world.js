// The star system: builds the Veyra system from a seed and keeps it moving.
// Planets sit at seeded positions around the star; the Shatter belt's rocks
// drift slowly along their ring; solar flares run on a fixed schedule.
import { BELT, FLARE, PLANETS, SITES, STAR_SIZE, WORLD_EDGE } from './data.js';
import { makeRng, rollFloat } from './rng.js';

export const GATE_ORBIT = 650;
export const GATE_ANGLE = 1.9;

// Build a whole system for one seed. Deterministic: same seed, same system.
export function createWorld(seed) {
  const rng = makeRng(seed);
  const planets = PLANETS.map((def) => {
    const orbit = def.orbit + rollFloat(rng, -70, 70);
    const angle = def.angle + rollFloat(rng, -0.12, 0.12);
    return {
      ...def,
      x: Math.cos(angle) * orbit,
      y: Math.sin(angle) * orbit,
      surveyed: false,
      remaining: def.stock,
    };
  });
  const sites = SITES.map((def) => {
    const orbit = def.orbit + rollFloat(rng, -60, 60);
    const angle = def.angle + rollFloat(rng, -0.1, 0.1);
    return {
      ...def,
      x: Math.cos(angle) * orbit,
      y: Math.sin(angle) * orbit,
      surveyed: false,
      remaining: def.salvage,
    };
  });
  const rocks = [];
  for (let i = 0; i < BELT.rocks; i++) {
    const angle = (i / BELT.rocks) * Math.PI * 2 + rollFloat(rng, -0.05, 0.05);
    const orbit = BELT.orbit + rollFloat(rng, -BELT.width / 2, BELT.width / 2);
    rocks.push({
      angle,
      orbit,
      x: Math.cos(angle) * orbit,
      y: Math.sin(angle) * orbit,
      r: rollFloat(rng, 12, 30),
      // Rocks creep along the ring; inner rocks lap the outer ones.
      spin: rollFloat(rng, 0.004, 0.009) * (orbit < BELT.orbit ? 1 : -1),
      titanium: BELT.stock,
      mined: false,
    });
  }
  return {
    seed,
    star: { x: 0, y: 0, r: STAR_SIZE },
    gate: {
      x: Math.cos(GATE_ANGLE) * GATE_ORBIT,
      y: Math.sin(GATE_ANGLE) * GATE_ORBIT,
      r: 52,
    },
    planets,
    sites,
    rocks,
    elapsed: 0,
  };
}

// Every surveyed body (planet or site) in one list, for the HUD checklist.
export function allBodies(world) {
  return [...world.planets, ...world.sites];
}

export function surveyedCount(world) {
  return allBodies(world).filter((b) => b.surveyed).length;
}

export function totalBodies(world) {
  return world.planets.length + world.sites.length;
}

// Flare phase from the mission clock alone: calm, then a warning, then the
// burn. The inner system (inside FLARE.inner of the star) takes damage
// while the burn runs.
export function flarePhase(elapsed) {
  const t = elapsed % FLARE.period;
  const calmEnd = FLARE.period - FLARE.warn - FLARE.burn;
  if (t < calmEnd) return { phase: 'calm', left: calmEnd - t };
  if (t < calmEnd + FLARE.warn) {
    return { phase: 'warn', left: calmEnd + FLARE.warn - t };
  }
  return { phase: 'burn', left: FLARE.period - t };
}

// Move the belt rocks one step. Their drift is slow and purely a function
// of elapsed time, so replays stay identical.
export function stepWorld(world, dt) {
  world.elapsed += dt;
  for (const rock of world.rocks) {
    rock.angle += rock.spin * dt;
    rock.x = Math.cos(rock.angle) * rock.orbit;
    rock.y = Math.sin(rock.angle) * rock.orbit;
  }
}

// Rocks within `reach` of a point, nearest first.
export function rocksNear(world, x, y, reach) {
  const found = [];
  for (const rock of world.rocks) {
    const dx = rock.x - x;
    const dy = rock.y - y;
    const d = Math.hypot(dx, dy);
    if (d < reach + rock.r) found.push({ rock, dist: d });
  }
  found.sort((a, b) => a.dist - b.dist);
  return found;
}

// Distance from a point to the star's centre.
export function distToStar(world, x, y) {
  return Math.hypot(x - world.star.x, y - world.star.y);
}

export function outsideWorld(x, y) {
  return Math.hypot(x, y) > WORLD_EDGE;
}
