// VEYRA REACH — game state, rules and the main loop.
// The loop: title -> play -> (paused) -> over. The rules live here: the
// mission clock, scanning, harvesting, docking, upgrades, flares, collisions
// and the win/lose conditions. Rendering lives in draw.js; the staged
// screenshot scenes live in shots.js.
import {
  BEST_STORAGE_KEY, CARGO_GOAL, FLARE, GATE, HARVEST, MISSION_TIME,
  RESOURCES, SCAN, SHIP, SURVEY_NOTES, UPGRADES, VIEW_HEIGHT, VIEW_WIDTH,
} from './data.js';
import { makeRng } from './rng.js';
import {
  allBodies, createWorld, distToStar, flarePhase, rocksNear, stepWorld,
  surveyedCount, totalBodies,
} from './world.js';
import { collideCircle, createShip, distanceTo, shipSpeed, stepShip } from './ship.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { drawGame } from './draw.js';
import { stageScene } from './shots.js';

const STEP = 1 / 60;

export function createGame(seed) {
  const world = createWorld(seed);
  // Start just outside the gate's dock ring, so the expedition begins
  // flying, not already docked.
  const ship = createShip(world.gate.x + 230, world.gate.y + 95, -0.6);
  return {
    seed,
    mode: 'title',
    world,
    ship,
    elapsed: 0,
    cargo: { helium: 0, titanium: 0, xenocrystal: 0, ice: 0 },
    cargoTotal: 0,
    docked: false,
    dockCooldown: 0,
    scanTarget: null,
    scanFrac: 0,
    harvestTarget: null,
    harvestFrac: 0,
    harvestTimer: 0,
    log: [],
    banner: null,
    particles: [],
    floats: [],
    upgrades: { tanks: false, scanner: false, thrusters: false },
    outcome: null,
    camera: { x: ship.x - VIEW_WIDTH / 2, y: ship.y - VIEW_HEIGHT / 2 },
    prng: makeRng((seed ^ 0x9e3779b9) >>> 0),
    best: null,
    flareAlarmed: false,
    time: 0,
  };
}

export function addLog(g, text) {
  g.log.push(text);
  if (g.log.length > 40) g.log.shift();
}

export function showBanner(g, title, sub, seconds) {
  g.banner = { title, sub: sub || '', until: g.elapsed + (seconds || 4) };
}

function spawnSparks(g, x, y, color, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = g.prng() * Math.PI * 2;
    const v = (0.4 + g.prng() * 0.6) * speed;
    g.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 0.5 + g.prng() * 0.4, max: 0.9,
      color, size: 1.5 + g.prng() * 2,
    });
  }
}

function addFloat(g, x, y, text, color) {
  g.floats.push({ x, y, text, color, life: 1.5, max: 1.5 });
}

function cargoCount(g) {
  return g.cargo.helium + g.cargo.titanium + g.cargo.xenocrystal;
}

function nearestUnsurveyed(g) {
  const reach = g.upgrades.scanner ? SCAN.reachUpgraded : SCAN.reach;
  let best = null;
  let bestD = Infinity;
  for (const b of allBodies(g.world)) {
    if (b.surveyed) continue;
    const d = distanceTo(g.ship, b.x, b.y) - b.radius;
    if (d < reach && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

function nearestHarvestable(g) {
  // Surveyed bodies first, then belt rocks with titanium left.
  let best = null;
  let bestD = Infinity;
  for (const b of allBodies(g.world)) {
    if (!b.surveyed || b.remaining <= 0) continue;
    const d = distanceTo(g.ship, b.x, b.y) - b.radius;
    if (d < HARVEST.standoff && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  if (best) return { body: best, kind: 'body' };
  const rocks = rocksNear(g.world, g.ship.x, g.ship.y, 90);
  for (const { rock } of rocks) {
    if (rock.titanium > 0) return { body: rock, kind: 'rock' };
  }
  return null;
}

function finishScan(g, body, sound) {
  body.surveyed = true;
  const note = SURVEY_NOTES[body.id] || 'Surveyed.';
  addLog(g, `${body.name} surveyed — ${note}`);
  showBanner(g, `NEW DISCOVERY — ${body.name} SURVEYED`, note, 4.5);
  sound.discovery();
  spawnSparks(g, body.x, body.y, '#7ef0d4', 26, 160);
  if (body.kind === 'wreck' && body.salvage > 0) {
    g.cargo.titanium += body.salvage;
    g.cargoTotal = cargoCount(g);
    addLog(g, `Salvaged ${body.salvage}u titanium from the wreck's hold.`);
    addFloat(g, g.ship.x, g.ship.y, `+${body.salvage}u Ti`, RESOURCES.titanium.colour);
  }
}

function collectUnit(g, target, sound) {
  const res = target.kind === 'rock' ? 'titanium' : target.body.resource;
  if (target.kind === 'rock') {
    target.body.titanium -= 1;
  } else {
    target.body.remaining -= 1;
  }
  if (res === 'ice') {
    g.ship.fuel = Math.min(g.ship.fuelCap, g.ship.fuel + HARVEST.iceToFuel);
    addFloat(g, g.ship.x, g.ship.y, `+${HARVEST.iceToFuel} FUEL`, RESOURCES.ice.colour);
    addLog(g, `Ice refined: +${HARVEST.iceToFuel} fuel.`);
  } else {
    g.cargo[res] += 1;
    g.cargoTotal = cargoCount(g);
    addFloat(g, g.ship.x, g.ship.y, `+1 ${RESOURCES[res].tag}`, RESOURCES[res].colour);
  }
  spawnSparks(g, g.ship.x, g.ship.y, RESOURCES[res].colour, 6, 90);
  sound.harvestTick();
}

function tryBuy(g, up, sound) {
  if (g.upgrades[up.id]) return;
  for (const [res, cost] of Object.entries(up.cost)) {
    if (g.cargo[res] < cost) {
      addLog(g, `Cannot afford ${up.name}: need ${cost}u ${RESOURCES[res].tag}.`);
      return;
    }
  }
  for (const [res, cost] of Object.entries(up.cost)) g.cargo[res] -= cost;
  g.cargoTotal = cargoCount(g);
  g.upgrades[up.id] = true;
  if (up.id === 'tanks') {
    g.ship.fuelCap += 60;
    g.ship.fuel = Math.min(g.ship.fuelCap, g.ship.fuel + 60);
  }
  addLog(g, `${up.name} installed.`);
  showBanner(g, `${up.name} INSTALLED`, up.text, 3);
  sound.docked();
}

function rateExpedition(g) {
  const surveyed = surveyedCount(g.world);
  const total = totalBodies(g.world);
  const timeLeft = MISSION_TIME - g.elapsed;
  if (surveyed === total && timeLeft > 240 && g.ship.hull > 70) return 'S';
  if (surveyed >= 6 && timeLeft > 120) return 'A';
  if (surveyed >= 4) return 'B';
  return 'C';
}

export function endMission(g, won, reason, sound) {
  if (g.mode === 'over') return;
  g.mode = 'over';
  g.outcome = {
    won,
    reason,
    rating: won ? rateExpedition(g) : null,
    surveyed: surveyedCount(g.world),
    total: totalBodies(g.world),
    cargo: g.cargoTotal,
    timeUsed: g.elapsed,
    hull: g.ship.hull,
    fuel: g.ship.fuel,
  };
  if (won) {
    sound.win();
    const summary = `${g.outcome.rating} · ${g.outcome.surveyed}/${g.outcome.total} surveyed · ${g.cargoTotal}u delivered`;
    try {
      const prev = window.localStorage.getItem(BEST_STORAGE_KEY);
      if (!prev) window.localStorage.setItem(BEST_STORAGE_KEY, summary);
    } catch { /* best result is optional */ }
    g.best = summary;
  } else {
    sound.alarm();
  }
  addLog(g, won ? 'Expedition complete. Cargo delivered to MERIDIAN GATE.'
    : `Expedition lost: ${reason}`);
}

// One fixed step of the live game. Exported so the staged scenes and the
// headless tests can drive the rules without a browser.
export function stepGame(g, dt, keys, sound) {
  if (g.mode !== 'play') return;
  g.elapsed += dt;
  g.time += dt;
  stepWorld(g.world, dt);

  const flare = flarePhase(g.elapsed);
  const inInner = distToStar(g.world, g.ship.x, g.ship.y) < FLARE.inner;
  if (flare.phase === 'warn' && !g.flareAlarmed) {
    g.flareAlarmed = true;
    addLog(g, 'Solar flare warning — clear the inner system.');
    sound.alarm();
  }
  if (flare.phase === 'calm') g.flareAlarmed = false;
  if (flare.phase === 'burn' && inInner) {
    g.ship.hull = Math.max(0, g.ship.hull - FLARE.damage * dt);
    if (g.prng() < dt * 6) {
      spawnSparks(g, g.ship.x, g.ship.y, '#ff7a3c', 2, 120);
    }
  }

  // Docking: slow and close to the gate, with a cooldown after undocking.
  g.dockCooldown = Math.max(0, g.dockCooldown - dt);
  const gateDist = distanceTo(g.ship, g.world.gate.x, g.world.gate.y);
  if (!g.docked && g.dockCooldown <= 0 && gateDist < g.world.gate.r + GATE.dockReach
    && shipSpeed(g.ship) < GATE.dockSpeed) {
    g.docked = true;
    g.ship.vx = 0;
    g.ship.vy = 0;
    addLog(g, 'Docked at MERIDIAN GATE. Refuelling and repairing.');
    showBanner(g, 'DOCKED — MERIDIAN GATE', 'Refuel · Repair · Upgrades', 3);
    sound.docked();
    if (g.cargoTotal >= CARGO_GOAL) {
      endMission(g, true, 'Cargo delivered. The Reach is charted.', sound);
      return;
    }
  }

  if (g.docked) {
    g.ship.fuel = Math.min(g.ship.fuelCap, g.ship.fuel + GATE.refuelRate * dt);
    g.ship.hull = Math.min(SHIP.hullCap, g.ship.hull + GATE.repairRate * dt);
    // Undock on thrust.
    if (keys.has('KeyW') || keys.has('ArrowUp')) {
      g.docked = false;
      g.dockCooldown = GATE.cooldown;
      g.ship.angle = Math.atan2(
        g.ship.y - g.world.gate.y, g.ship.x - g.world.gate.x,
      );
      addLog(g, 'Undocked. Expedition resumes.');
    }
  } else {
    stepShip(g.ship, keys, dt, g.upgrades.thrusters);
    if (g.ship.thrusting && g.prng() < dt * 20) {
      spawnSparks(g, g.ship.x - Math.cos(g.ship.angle) * 16,
        g.ship.y - Math.sin(g.ship.angle) * 16, '#ffb347', 1, 40);
    }
  }

  // Collisions: the star burns, planets and rocks bruise.
  const starD = distToStar(g.world, g.ship.x, g.ship.y);
  if (starD < g.world.star.r + SHIP.size) {
    const nx = g.ship.x / (starD || 1);
    const ny = g.ship.y / (starD || 1);
    g.ship.x = nx * (g.world.star.r + SHIP.size);
    g.ship.y = ny * (g.world.star.r + SHIP.size);
    g.ship.hull = Math.max(0, g.ship.hull - 24 * dt);
    spawnSparks(g, g.ship.x, g.ship.y, '#ff8a30', 3, 140);
  }
  for (const body of allBodies(g.world)) {
    if (collideCircle(g.ship, body.x, body.y, body.radius, 8)) {
      addLog(g, `Hull scrape on ${body.name} — hull ${Math.round(g.ship.hull)}%.`);
      spawnSparks(g, g.ship.x, g.ship.y, '#c9d4e3', 8, 130);
      sound.thud();
    }
  }
  for (const { rock } of rocksNear(g.world, g.ship.x, g.ship.y, 4)) {
    if (collideCircle(g.ship, rock.x, rock.y, rock.r, 6)) {
      addLog(g, 'Rock strike in the Shatter belt — hull down.');
      spawnSparks(g, g.ship.x, g.ship.y, '#ffb347', 10, 150);
      sound.thud();
    }
  }

  // World edge: turn the ship back with a nudge.
  if (Math.hypot(g.ship.x, g.ship.y) > 3800) {
    const d = Math.hypot(g.ship.x, g.ship.y);
    g.ship.x = (g.ship.x / d) * 3800;
    g.ship.y = (g.ship.y / d) * 3800;
    g.ship.vx *= -0.4;
    g.ship.vy *= -0.4;
    addLog(g, 'Chart edge reached — turning back.');
  }

  // Scanning: hold E near an unsurveyed body.
  if (!g.docked && keys.has('KeyE')) {
    const target = nearestUnsurveyed(g);
    if (target) {
      if (g.scanTarget !== target) {
        g.scanTarget = target;
        g.scanFrac = 0;
      }
      const scanTime = g.upgrades.scanner ? SCAN.timeUpgraded : SCAN.time;
      g.scanFrac += dt / scanTime;
      if (g.prng() < dt * 8) {
        spawnSparks(g, target.x, target.y, '#7ef0d4', 1, 60);
      }
      if (g.scanFrac >= 1) {
        finishScan(g, target, sound);
        g.scanTarget = null;
        g.scanFrac = 0;
      }
    } else {
      g.scanTarget = null;
      g.scanFrac = 0;
    }
  } else {
    g.scanTarget = null;
    g.scanFrac = 0;
  }

  // Harvesting: hold H near a surveyed body with stock, or a live rock.
  if (!g.docked && keys.has('KeyH')) {
    const target = nearestHarvestable(g);
    if (target) {
      g.harvestTarget = target;
      g.harvestTimer += dt;
      g.harvestFrac = (g.harvestTimer % HARVEST.perUnit) / HARVEST.perUnit;
      if (g.harvestTimer >= HARVEST.perUnit) {
        g.harvestTimer -= HARVEST.perUnit;
        collectUnit(g, target, sound);
      }
    } else {
      g.harvestTarget = null;
      g.harvestFrac = 0;
      g.harvestTimer = 0;
    }
  } else {
    g.harvestTarget = null;
    g.harvestFrac = 0;
    g.harvestTimer = 0;
  }

  // Particles and floating texts age out.
  for (const p of g.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  for (const f of g.floats) f.life -= dt;
  g.floats = g.floats.filter((f) => f.life > 0);

  // Camera follows the ship, clamped to the chart.
  const tx = g.ship.x - VIEW_WIDTH / 2;
  const ty = g.ship.y - VIEW_HEIGHT / 2;
  g.camera.x += (tx - g.camera.x) * Math.min(1, dt * 4);
  g.camera.y += (ty - g.camera.y) * Math.min(1, dt * 4);

  // Lose conditions.
  if (g.ship.hull <= 0) {
    endMission(g, false, 'KESTREL broke apart. Hull at zero.', sound);
  } else if (g.elapsed >= MISSION_TIME) {
    endMission(g, false, 'The mission clock ran out before the cargo came home.', sound);
  }
}

// ---- boot -----------------------------------------------------------------

function boot() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || '1') || 1;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const input = createInput();
  const sound = createSound();
  input.attach();

  const g = createGame(seed);
  try {
    g.best = window.localStorage.getItem(BEST_STORAGE_KEY);
  } catch { /* no best result stored */ }
  addLog(g, 'Expedition brief: scan 6 planets, harvest 30u, return to the gate.');
  addLog(g, 'MERIDIAN GATE is home. Solar flares burn the inner system.');

  const shot = params.get('shot');
  if (shot) {
    // Staged scene for screenshots: fixed steps, then one still frame.
    g.mode = 'play';
    stageScene(g, shot, sound);
    if (!g.cameraLocked) {
      g.camera.x = g.ship.x - VIEW_WIDTH / 2;
      g.camera.y = g.ship.y - VIEW_HEIGHT / 2;
    }
    drawGame(ctx, g, 12.5);
    window.__veyra = { game: g, staged: shot };
    document.title = `VEYRA REACH — ${shot}`;
    return;
  }

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const tapped = input.takePressed();
    for (const code of tapped) {
      sound.unlock();
      if (code === 'Enter' && g.mode === 'title') {
        g.mode = 'play';
        addLog(g, 'Expedition launched.');
        sound.docked();
      } else if (code === 'KeyR' && g.mode === 'over') {
        const fresh = createGame(g.seed);
        Object.assign(g, fresh);
        g.mode = 'play';
        addLog(g, 'Expedition launched.');
      } else if ((code === 'KeyP' || code === 'Escape') && g.mode === 'play') {
        g.mode = 'paused';
      } else if ((code === 'KeyP' || code === 'Escape') && g.mode === 'paused') {
        g.mode = 'play';
      } else if (code === 'KeyM') {
        const muted = sound.toggleMute();
        addLog(g, muted ? 'Sound muted.' : 'Sound on.');
      } else if (g.docked && g.mode === 'play') {
        const up = UPGRADES.find((u) => u.key === code.replace('Digit', ''));
        if (up) tryBuy(g, up, sound);
      }
    }

    if (g.mode === 'play') {
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 5) {
        stepGame(g, STEP, input.keys, sound);
        acc -= STEP;
        guard++;
      }
    }
    drawGame(ctx, g, now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Test hook: lets the headless checks drive the real game.
  window.__veyra = { game: g, stepGame, createGame };
}

boot();
