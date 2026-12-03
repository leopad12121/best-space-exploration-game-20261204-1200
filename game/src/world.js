// The world of VEYRA REACH: a seeded star system, its planets, sites, asteroid
// belt, solar flares, and the whole mission (survey, harvest, dock, win/lose).
// Pure logic, no DOM: main.js steps it at a fixed 1/60 s and render.js draws it.
import {
  STEP, WORLD_RADIUS, STAR_RADIUS, MISSION_SECONDS, CARGO_QUOTA, SHIP,
  SCAN, HARVEST, STATION, PLANETS, SITES, BELT, UPGRADES, SURVEY_LINES,
} from './config.js';
import { createRandom, randFloat, randInt } from './random.js';
import { createShip, updateShip, starGravity } from './ship.js';

export const EVENT_LOG = 1;
export const EVENT_DISCOVERY = 2;
export const EVENT_DAMAGE = 4;
export const EVENT_WIN = 8;
export const EVENT_LOSE = 16;
export const EVENT_SCAN_DONE = 32;
export const EVENT_HARVEST = 64;
export const EVENT_DOCK = 128;
export const EVENT_FLARE_WARN = 256;
export const EVENT_FLARE = 512;
export const EVENT_UPGRADE = 1024;
export const EVENT_LOW_FUEL = 2048;

const STATION_RADIUS = 54;
const STATION_ORBIT = 520;
const STATION_ANGLE = -0.9;

/** Build the system from a seed. Planets sit on fixed orbits, jittered by rng. */
function buildSystem(rng) {
  const planets = PLANETS.map((def) => {
    const orbit = def.orbit + randFloat(rng, -60, 60);
    const angle = def.angle + randFloat(rng, -0.12, 0.12);
    return {
      def, x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit,
      radius: def.radius, surveyed: false, remaining: def.yield,
      craters: Array.from({ length: 9 }, () => ({
        a: randFloat(rng, 0, Math.PI * 2),
        d: randFloat(rng, 0.15, 0.75),
        r: randFloat(rng, 0.06, 0.16),
      })),
    };
  });
  const sites = SITES.map((def) => {
    const orbit = def.orbit + randFloat(rng, -40, 40);
    const angle = def.angle + randFloat(rng, -0.1, 0.1);
    return {
      def, x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit,
      radius: def.radius, surveyed: false, salvaged: false,
    };
  });
  const asteroids = [];
  for (let i = 0; i < BELT.count; i += 1) {
    const angle = randFloat(rng, 0, Math.PI * 2);
    const orbit = BELT.orbit + randFloat(rng, -BELT.width / 2, BELT.width / 2);
    const speed = randFloat(rng, 6, 16) * (rng() < 0.5 ? 1 : -1);
    asteroids.push({
      x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit,
      vx: -Math.sin(angle) * speed, vy: Math.cos(angle) * speed,
      r: randFloat(rng, 9, 26), rot: randFloat(rng, 0, Math.PI * 2),
      spin: randFloat(rng, -0.4, 0.4), seed: randFloat(rng, 0, 100),
      remaining: 3,
    });
  }
  // Background stars and nebula blobs, fixed per seed, drawn in screen space.
  const stars = Array.from({ length: 260 }, () => ({
    x: randFloat(rng, 0, 1), y: randFloat(rng, 0, 1),
    r: randFloat(rng, 0.5, 1.8), tw: randFloat(rng, 0, Math.PI * 2),
    layer: rng() < 0.5 ? 0 : 1,
  }));
  const nebulae = Array.from({ length: 7 }, () => ({
    x: randFloat(rng, -WORLD_RADIUS, WORLD_RADIUS),
    y: randFloat(rng, -WORLD_RADIUS, WORLD_RADIUS),
    r: randFloat(rng, 500, 1100),
    color: ['#1d3a5f', '#3a1d4f', '#123f3a', '#4f2a1d'][randInt(rng, 0, 3)],
  }));
  const station = {
    x: Math.cos(STATION_ANGLE) * STATION_ORBIT,
    y: Math.sin(STATION_ANGLE) * STATION_ORBIT,
    radius: STATION_RADIUS,
  };
  return { planets, sites, asteroids, stars, nebulae, station };
}

export function createWorld(seed) {
  const world = { seed, state: null };
  world.reset = () => {
    const rng = createRandom(seed);
    const sys = buildSystem(rng);
    const ship = createShip(sys.station.x + 140, sys.station.y + 60, -Math.PI / 2);
    world.state = {
      rng, time: 0, clockLeft: MISSION_SECONDS,
      ship, station: sys.station, planets: sys.planets, sites: sys.sites,
      asteroids: sys.asteroids, stars: sys.stars, nebulae: sys.nebulae,
      cargo: { helium: 0, titanium: 0, xenocrystal: 0 },
      log: [], scan: null, harvest: null, docked: false, banner: null,
      dockCooldownUntil: 0,
      upgrades: { tanks: false, scanner: false, thrusters: false },
      outcome: null, outcomeReason: '',
      flare: { nextAt: 52, warnAt: 0, activeUntil: 0, warned: false },
      stats: { distance: 0, scans: 0, harvested: 0, flares: 0 },
      lowFuelWarned: false, flareInsideWarned: false,
      best: 0,
    };
    addLog(world.state, 'MISSION START — survey 6 planets, 30u cargo, return to GATE.', 'mission');
    addLog(world.state, 'Fuel is finite. Ice harvests into the tank. Clock: 10:00.', 'hint');
  };
  world.reset();
  return world;
}

/** Append a log entry (mission clock timestamp, capped list). */
export function addLog(state, text, kind) {
  const t = Math.max(0, MISSION_SECONDS - state.clockLeft);
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(Math.floor(t % 60)).padStart(2, '0');
  state.log.push({ t: `${mm}:${ss}`, text, kind: kind || 'info' });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

export function cargoTotal(state) {
  return state.cargo.helium + state.cargo.titanium + state.cargo.xenocrystal;
}

export function surveyedCount(state) {
  return state.planets.filter((p) => p.surveyed).length
    + state.sites.filter((s) => s.surveyed).length;
}

export function allPlanetsSurveyed(state) {
  return state.planets.every((p) => p.surveyed);
}

/** Nearest surveyable body (planet or site) within scan range, or null. */
export function nearestScannable(state) {
  const ship = state.ship;
  const range = state.upgrades.scanner ? SCAN.rangeUpgraded : SCAN.range;
  let best = null;
  let bestD = Infinity;
  for (const body of [...state.planets, ...state.sites]) {
    if (body.surveyed) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y) - body.radius;
    if (d < range && d < bestD) { best = body; bestD = d; }
  }
  return best;
}

/** Nearest surveyed body with yield left, within harvest reach, or null. */
export function nearestHarvestable(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const body of state.planets) {
    if (!body.surveyed || body.remaining <= 0) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y) - body.radius;
    if (d < HARVEST.reach && d < bestD) { best = body; bestD = d; }
  }
  if (!best) {
    for (const rock of state.asteroids) {
      if (rock.remaining <= 0) continue;
      const d = Math.hypot(rock.x - ship.x, rock.y - ship.y) - rock.r;
      if (d < HARVEST.reach && d < bestD) { best = rock; bestD = d; }
    }
  }
  return best;
}

function finishScan(state, body) {
  body.surveyed = true;
  state.stats.scans += 1;
  const name = body.def.name;
  state.banner = { text: `NEW DISCOVERY — ${name} SURVEYED`, until: state.time + 3.5 };
  addLog(state, `SURVEYED ${name} — ${SURVEY_LINES[body.def.id] || body.def.blurb}`, 'discovery');
  if (body.def.kind === 'wreck' && !body.salvaged) {
    body.salvaged = true;
    state.cargo.titanium += body.def.salvage;
    addLog(state, `SALVAGE — recovered ${body.def.salvage}u Titanium from the ${name}.`, 'cargo');
  }
  return EVENT_SCAN_DONE | EVENT_DISCOVERY | EVENT_LOG;
}

function collectUnit(state, body) {
  if (body.def) {
    body.remaining -= 1;
    state.stats.harvested += 1;
    const res = body.def.resource;
    if (res === 'ice') {
      state.ship.fuel = Math.min(state.ship.fuelMax, state.ship.fuel + HARVEST.iceFuelPerUnit);
      if (body.remaining === 0) addLog(state, `ICE HARVESTED — ${body.def.name} depleted, tank topped from the melt.`, 'cargo');
    } else {
      state.cargo[res] += 1;
      if (body.remaining === 0) {
        addLog(state, `HARVEST COMPLETE — ${body.def.yield}u ${body.def.resource.toUpperCase()} taken from ${body.def.name}.`, 'cargo');
      }
    }
  } else {
    // An asteroid: titanium, and the rock breaks apart when spent.
    body.remaining -= 1;
    state.stats.harvested += 1;
    state.cargo.titanium += 1;
    if (body.remaining === 0) addLog(state, 'ASTEROID MINED OUT — +3u Titanium, the rock broke apart.', 'cargo');
  }
  return EVENT_HARVEST;
}

function tryBuy(state, key) {
  const up = UPGRADES.find((u) => u.key === key && !state.upgrades[u.id]);
  if (!up || !state.docked) return 0;
  const cost = up.cost;
  for (const [res, amount] of Object.entries(cost)) {
    if (state.cargo[res] < amount) {
      addLog(state, `${up.name} — need ${amount}u ${res.toUpperCase()}, have ${state.cargo[res]}u.`, 'warn');
      return EVENT_LOG;
    }
  }
  for (const [res, amount] of Object.entries(cost)) state.cargo[res] -= amount;
  state.upgrades[up.id] = true;
  if (up.id === 'tanks') {
    state.ship.fuelMax += 60;
    state.ship.fuel = Math.min(state.ship.fuelMax, state.ship.fuel + 60);
  }
  addLog(state, `UPGRADE FITTED — ${up.name} (${up.desc}).`, 'upgrade');
  return EVENT_UPGRADE | EVENT_LOG;
}

/**
 * One fixed step. `input` is { thrust, turn, boost, brake, scan, harvest, buy }.
 * Returns an event bitmask for sounds and announcements.
 */
export function stepWorld(world, input, dt) {
  const state = world.state;
  if (state.outcome) return 0;
  let events = 0;
  state.time += dt;
  state.clockLeft = Math.max(0, MISSION_SECONDS - state.time);
  const ship = state.ship;

  // --- solar flares: warn, then burn anything close to the star ------------
  const flare = state.flare;
  if (state.time >= flare.nextAt && flare.activeUntil === 0) {
    flare.warnAt = state.time;
    flare.activeUntil = state.time + 4 + 6; // 4 s warning, 6 s burn
    flare.warned = false;
    state.stats.flares += 1;
    addLog(state, 'SOLAR FLARE WARNING — the star is about to blow. Clear the inner system.', 'warn');
    events |= EVENT_FLARE_WARN | EVENT_LOG;
  }
  const flareActive = state.time >= flare.warnAt + 4 && state.time < flare.activeUntil;
  if (flareActive && state.time >= flare.activeUntil - 6 && !flare.warned) {
    flare.warned = true;
    events |= EVENT_FLARE;
  }
  if (flareActive) {
    const d = Math.hypot(ship.x, ship.y);
    if (d < STAR_RADIUS * 1.9) {
      ship.hull = Math.max(0, ship.hull - 6 * dt);
      events |= EVENT_DAMAGE;
      if (!state.flareInsideWarned) {
        state.flareInsideWarned = true;
        addLog(state, 'HULL BURNING — flare radiation inside the inner system!', 'warn');
        events |= EVENT_LOG;
      }
    }
  }
  if (state.time >= flare.activeUntil && flare.activeUntil !== 0) {
    flare.nextAt = state.time + 42 + state.rng() * 18;
    flare.activeUntil = 0;
    flare.warnAt = 0;
    flare.warned = false;
    state.flareInsideWarned = false;
  }

  // --- flight ---------------------------------------------------------------
  const g = starGravity(ship);
  ship.gravityX = g.x;
  ship.gravityY = g.y;
  const wasDocked = state.docked;
  const speed = Math.hypot(ship.vx, ship.vy);
  const distToStation = Math.hypot(ship.x - state.station.x, ship.y - state.station.y);
  if (wasDocked) {
    // Docked: parked. Thrust undocks; otherwise refuel and repair.
    if (input.thrust !== 0 || input.turn !== 0) {
      state.docked = false;
      // Grace period: the ship must clear the dock before it can dock again,
      // or it would undock and re-dock on alternate steps and never leave.
      state.dockCooldownUntil = state.time + 2.5;
      addLog(state, 'UNDOCKED from MERIDIAN GATE.', 'info');
      events |= EVENT_LOG;
    } else {
      ship.fuel = Math.min(ship.fuelMax, ship.fuel + STATION.refuelPerSecond * dt);
      ship.hull = Math.min(SHIP.hullMax, ship.hull + STATION.repairPerSecond * dt);
      ship.vx = 0; ship.vy = 0;
    }
  } else {
    updateShip(ship, input, dt, state.upgrades.thrusters ? 0.6 : 1, true);
    state.stats.distance += Math.hypot(ship.vx, ship.vy) * dt;
    // Dock when slow and close to the station.
    const d2 = Math.hypot(ship.x - state.station.x, ship.y - state.station.y);
    const s2 = Math.hypot(ship.vx, ship.vy);
    if (d2 < state.station.radius + STATION.dockRadius && s2 < STATION.dockSpeed
      && state.time >= state.dockCooldownUntil) {
      state.docked = true;
      ship.vx = 0; ship.vy = 0;
      ship.x = state.station.x + (ship.x - state.station.x) * 0.9;
      ship.y = state.station.y + (ship.y - state.station.y) * 0.9;
      addLog(state, 'DOCKED at MERIDIAN GATE — refuelling, repairs running.', 'info');
      events |= EVENT_DOCK | EVENT_LOG;
    }
  }

  // --- world bounds: the Reach ends in a soft push back ---------------------
  const r = Math.hypot(ship.x, ship.y);
  if (r > WORLD_RADIUS) {
    ship.x *= WORLD_RADIUS / r;
    ship.y *= WORLD_RADIUS / r;
    ship.vx *= -0.4; ship.vy *= -0.4;
  }

  // --- star collision: too close burns --------------------------------------
  const starD = Math.hypot(ship.x, ship.y);
  if (starD < STAR_RADIUS + SHIP.radius) {
    const push = (STAR_RADIUS + SHIP.radius - starD);
    ship.x += (ship.x / (starD || 1)) * push;
    ship.y += (ship.y / (starD || 1)) * push;
    ship.vx *= -0.5; ship.vy *= -0.5;
    ship.hull = Math.max(0, ship.hull - 12 * dt);
    events |= EVENT_DAMAGE;
  }

  // --- planet collision: bounce off the surface -----------------------------
  for (const body of state.planets) {
    const d = Math.hypot(ship.x - body.x, ship.y - body.y);
    const min = body.radius + SHIP.radius;
    if (d < min && d > 0) {
      const nx = (ship.x - body.x) / d;
      const ny = (ship.y - body.y) / d;
      ship.x = body.x + nx * min;
      ship.y = body.y + ny * min;
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) {
        ship.vx -= 1.6 * dot * nx;
        ship.vy -= 1.6 * dot * ny;
        ship.hull = Math.max(0, ship.hull - 4);
        events |= EVENT_DAMAGE;
      }
    }
  }

  // --- asteroids drift and hit ----------------------------------------------
  for (const rock of state.asteroids) {
    if (rock.remaining <= 0) continue;
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    const d = Math.hypot(ship.x - rock.x, ship.y - rock.y);
    const min = rock.r + SHIP.radius;
    if (d < min && d > 0) {
      const nx = (ship.x - rock.x) / d;
      const ny = (ship.y - rock.y) / d;
      ship.x = rock.x + nx * min;
      ship.y = rock.y + ny * min;
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) {
        ship.vx -= 1.7 * dot * nx;
        ship.vy -= 1.7 * dot * ny;
        ship.hull = Math.max(0, ship.hull - 6);
        rock.vx -= dot * nx * 0.4;
        rock.vy -= dot * ny * 0.4;
        events |= EVENT_DAMAGE;
      }
    }
  }

  // --- scanning --------------------------------------------------------------
  const scannable = nearestScannable(state);
  if (input.scan && scannable) {
    if (!state.scan || state.scan.body !== scannable) {
      state.scan = { body: scannable, progress: 0 };
    }
    const need = state.upgrades.scanner ? SCAN.secondsUpgraded : SCAN.seconds;
    state.scan.progress += dt / need;
    if (state.scan.progress >= 1) {
      events |= finishScan(state, scannable);
      state.scan = null;
    }
  } else {
    state.scan = null;
  }

  // --- harvesting ------------------------------------------------------------
  const harvestable = nearestHarvestable(state);
  if (input.harvest && harvestable) {
    if (!state.harvest || state.harvest.body !== harvestable) {
      state.harvest = { body: harvestable, progress: 0 };
    }
    state.harvest.progress += dt / HARVEST.secondsPerUnit;
    if (state.harvest.progress >= 1) {
      state.harvest.progress = 0;
      events |= collectUnit(state, harvestable);
      if (harvestable.remaining <= 0) state.harvest = null;
    }
  } else {
    state.harvest = null;
  }

  // --- upgrades at the station ----------------------------------------------
  if (input.buy) events |= tryBuy(state, input.buy);

  // --- low fuel warning ------------------------------------------------------
  if (ship.fuel < 20 && !state.lowFuelWarned) {
    state.lowFuelWarned = true;
    addLog(state, 'LOW FUEL — harvest ice or return to MERIDIAN GATE.', 'warn');
    events |= EVENT_LOW_FUEL | EVENT_LOG;
  } else if (ship.fuel > 35) {
    state.lowFuelWarned = false;
  }

  // --- win / lose ------------------------------------------------------------
  if (state.docked && allPlanetsSurveyed(state) && cargoTotal(state) >= CARGO_QUOTA) {
    state.outcome = 'win';
    state.outcomeReason = 'Expedition complete — all planets surveyed, cargo home.';
    addLog(state, 'MISSION COMPLETE — survey done, cargo delivered. The Reach is mapped.', 'mission');
    events |= EVENT_WIN | EVENT_LOG;
  } else if (state.clockLeft <= 0) {
    state.outcome = 'lose';
    state.outcomeReason = 'Mission clock ran out before the cargo came home.';
    addLog(state, 'MISSION CLOCK EXPIRED — the window closed.', 'warn');
    events |= EVENT_LOSE | EVENT_LOG;
  } else if (ship.hull <= 0) {
    state.outcome = 'lose';
    state.outcomeReason = 'Hull breached — the Kestrel was towed home.';
    addLog(state, 'HULL BREACH — emergency tow to MERIDIAN GATE.', 'warn');
    events |= EVENT_LOSE | EVENT_LOG;
  }
  return events;
}

/** Seconds until the next flare, for the HUD warning. */
export function flareStatus(state) {
  if (state.flare.activeUntil !== 0 && state.time < state.flare.activeUntil) {
    const warnLeft = state.flare.warnAt + 4 - state.time;
    return warnLeft > 0 ? { phase: 'warn', in: warnLeft } : { phase: 'active', in: state.flare.activeUntil - state.time };
  }
  return { phase: 'quiet', in: Math.max(0, state.flare.nextAt - state.time) };
}
