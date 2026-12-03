// Screenshot staging for VEYRA REACH: ?shot=cover|scan|belt|complete&seed=N.
// Each scene plays the real rules forward from a fresh world with a fixed seed,
// steered by a simple autopilot (fly to the target, scan it, harvest it, move
// on), so every frame is what a real expedition looks like and the same seed
// always gives the same frame.
import { STEP, STAR_RADIUS } from './config.js';
import { stepWorld, nearestScannable, nearestHarvestable, cargoTotal, surveyedCount } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Distance from the star (origin) to the segment ship->target. */
function starClearance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : (-(ax * dx) - ay * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(ax + dx * t, ay + dy * t);
}

/**
 * A waypoint that routes around the star: a point on a safe orbit, 0.9 rad
 * ahead of the ship in the direction that closes the angle to the target.
 * Recomputed every step, the ship spirals around the star until the direct
 * leg clears, then flies straight at the target.
 */
function orbitWaypoint(state, tx, ty) {
  const ship = state.ship;
  const shipAngle = Math.atan2(ship.y, ship.x);
  const targetAngle = Math.atan2(ty, tx);
  let diff = targetAngle - shipAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const dir = diff >= 0 ? 1 : -1;
  const wa = shipAngle + dir * 0.9;
  const r = STAR_RADIUS + 420;
  return { x: Math.cos(wa) * r, y: Math.sin(wa) * r };
}

/** Steering toward a point: turn to face it, thrust when aligned, brake close in. */
function pilotToward(state, tx, ty, arriveSpeed) {
  const ship = state.ship;
  // Never fly through the star: orbit around it while the direct leg is blocked.
  if (starClearance(ship.x, ship.y, tx, ty) < STAR_RADIUS + 260) {
    const detour = orbitWaypoint(state, tx, ty);
    tx = detour.x;
    ty = detour.y;
  }
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const want = Math.atan2(dy, dx);
  let diff = want - ship.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const speed = Math.hypot(ship.vx, ship.vy);
  const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  let thrust = 0;
  let brake = false;
  let boost = false;
  if (Math.abs(diff) < 0.7) {
    const cruise = Math.min(430, Math.max(arriveSpeed || 60, dist * 0.45));
    if (speed < cruise) thrust = 1;
    else if (speed > cruise * 1.25) brake = true;
    if (dist > 1400 && Math.abs(diff) < 0.25 && speed < 380) boost = true;
  }
  if (dist < 120 && speed > 90) brake = true;
  return { thrust, turn, boost, brake, scan: false, harvest: false, buy: null };
}

/**
 * Hold position near a body: steer to a standoff point at `standoff` from the
 * body's centre, on the ship's side of it — never thrust into the surface.
 */
function holdNear(state, bx, by, standoff) {
  const ship = state.ship;
  const dx = ship.x - bx;
  const dy = ship.y - by;
  const d = Math.hypot(dx, dy) || 1;
  return pilotToward(state, bx + (dx / d) * standoff, by + (dy / d) * standoff, 40);
}

/** Run the world until `done(state)` or `maxSteps`; return steps run. */
function runUntil(world, done, maxSteps, inputFn) {
  let steps = 0;
  while (steps < maxSteps) {
    const state = world.state;
    if (state.outcome) break;
    if (done(state)) break;
    const input = inputFn(state);
    stepWorld(world, input, STEP);
    steps += 1;
  }
  return steps;
}

function planetById(state, id) {
  return state.planets.find((p) => p.def.id === id);
}

/** Fly to a planet, scan it, harvest `units` of it. Returns steps used. */
function visitPlanet(world, id, units) {
  const target = planetById(world.state, id);
  let harvested = 0;
  const startCargo = cargoTotal(world.state);
  // 1. Fly into scan range and scan.
  runUntil(world, (s) => target.surveyed || s.outcome, 30000, (s) => {
    const scannable = nearestScannable(s);
    if (scannable === target) {
      const input = holdNear(s, target.x, target.y, target.radius + 300);
      input.scan = true;
      return input;
    }
    return pilotToward(s, target.x, target.y, 80);
  });
  // 2. Fly to the surface and harvest.
  runUntil(world, (s) => cargoTotal(s) - startCargo >= units || target.remaining <= 0 || s.outcome, 30000, (s) => {
    const harvestable = nearestHarvestable(s);
    if (harvestable === target) {
      const input = holdNear(s, target.x, target.y, target.radius + 50);
      input.harvest = true;
      return input;
    }
    return pilotToward(s, target.x, target.y, 60);
  });
  harvested = cargoTotal(world.state) - startCargo;
  return harvested;
}

/** Refuel at Meridian Gate and buy any affordable upgrade. */
function refuelAndUpgrade(world) {
  const st = world.state.station;
  runUntil(world, (s) => s.docked || s.outcome, 20000, (s) => pilotToward(s, st.x, st.y, 40));
  // Buy upgrades in order while docked (tanks, scanner, thrusters).
  for (const key of ['1', '2', '3']) {
    stepWorld(world, { thrust: 0, turn: 0, boost: false, brake: false, scan: false, harvest: false, buy: key }, STEP);
  }
  // Sit docked until the tank is full.
  runUntil(world, (s) => s.ship.fuel >= s.ship.fuelMax - 1 || s.outcome, 12000, () => ({
    thrust: 0, turn: 0, boost: false, brake: false, scan: false, harvest: false, buy: null,
  }));
  // Undock.
  stepWorld(world, { thrust: 1, turn: 0, boost: false, brake: false, scan: false, harvest: false, buy: null }, STEP);
}

/** Full-mission autopilot: survey every planet, fill the cargo quota, go home. */
function fullMission(world) {
  const order = ['tarnis', 'keth', 'sable', 'nereid', 'pyrrhos', 'veyra-minor'];
  for (const id of order) {
    if (world.state.outcome) break;
    if (world.state.ship.fuel < 35) refuelAndUpgrade(world);
    visitPlanet(world, id, 6);
    if (cargoTotal(world.state) >= 30 && world.state.planets.every((p) => p.surveyed)) break;
  }
  // Any planet still unscanned (a visit failed): try once more.
  for (const p of world.state.planets) {
    if (world.state.outcome) break;
    if (!p.surveyed) {
      if (world.state.ship.fuel < 35) refuelAndUpgrade(world);
      visitPlanet(world, p.def.id, 6);
    }
  }
  // Top the cargo up from the richest surveyed planet if short.
  let guard = 0;
  while (!world.state.outcome && cargoTotal(world.state) < 30 && guard < 6) {
    guard += 1;
    const rich = world.state.planets.find((p) => p.surveyed && p.remaining > 0);
    if (!rich) break;
    if (world.state.ship.fuel < 35) refuelAndUpgrade(world);
    visitPlanet(world, rich.def.id, 30 - cargoTotal(world.state));
  }
  // Fly home and dock.
  if (!world.state.outcome) {
    if (world.state.ship.fuel < 25) refuelAndUpgrade(world);
    const st = world.state.station;
    runUntil(world, (s) => s.docked || s.outcome, 30000, (s) => pilotToward(s, st.x, st.y, 40));
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Scenes: cover, scan, belt, complete.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'complete') {
    fullMission(world);
    return { screen: world.state.outcome ? SCREEN_OVER : SCREEN_PLAY, best: surveyedCount(world.state) };
  }
  if (name === 'scan') {
    // Sable, the ice moon: scan it and freeze the frame on the discovery.
    visitPlanet(world, 'sable', 0);
    // The banner lives 3.5 s; frame it just after the scan lands.
    return { screen: SCREEN_PLAY, best: surveyedCount(world.state) };
  }
  if (name === 'belt') {
    // Into the Shatter: scan Keth on the way, then mine an asteroid.
    visitPlanet(world, 'keth', 2);
    const state = world.state;
    const rock = state.asteroids.find((r) => r.remaining > 0);
    if (rock) {
      runUntil(world, (s) => {
        const h = nearestHarvestable(s);
        return h === rock && s.harvest !== null;
      }, 30000, (s) => {
        const harvestable = nearestHarvestable(s);
        if (harvestable === rock) {
          const input = holdNear(s, rock.x, rock.y, rock.r + 50);
          input.harvest = true;
          return input;
        }
        return pilotToward(s, rock.x, rock.y, 60);
      });
      // A few harvest ticks so the sparkles and +1 label show.
      for (let i = 0; i < 40; i += 1) {
        stepWorld(world, { thrust: 0, turn: 0, boost: false, brake: true, scan: false, harvest: true, buy: null }, STEP);
      }
    }
    return { screen: SCREEN_PLAY, best: surveyedCount(state) };
  }
  // cover (default): end at Tarnis, the ringed gas giant — scanned,
  // mid-harvest, ship thrusting past the rings, the log telling the story.
  // Keth first, so the log already holds two surveys when the frame lands.
  visitPlanet(world, 'keth', 2);
  visitPlanet(world, 'tarnis', 4);
  return { screen: SCREEN_PLAY, best: surveyedCount(world.state) };
}

export function shotTitle(name) {
  return { cover: 'cover', scan: 'scan', belt: 'belt', complete: 'complete' }[name] || 'cover';
}
