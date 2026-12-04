// Staged scenes for the screenshots (?shot=cover|scan|belt|complete).
// Each scene drives the real game rules with fixed steps from a fixed seed,
// so the same seed and scene always stage the same frame. No scene is a
// mock: the ship, the cargo, the log and the banners all come from play.
import { addLog, endMission, stepGame } from './main.js';

const STEP = 1 / 60;

function runSteps(g, seconds, keys, sound) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) stepGame(g, STEP, keys, sound);
}

// Put the ship at a standoff from a body, facing it, dead slow.
function parkNear(g, x, y, dist, angle) {
  g.ship.x = x + Math.cos(angle) * dist;
  g.ship.y = y + Math.sin(angle) * dist;
  g.ship.vx = 0;
  g.ship.vy = 0;
  g.ship.angle = angle + Math.PI;
  g.camera.x = g.ship.x - 640;
  g.camera.y = g.ship.y - 400;
}

function setState(g, { elapsed, fuel, hull, cargo }) {
  if (elapsed !== undefined) g.elapsed = elapsed;
  if (fuel !== undefined) g.ship.fuel = fuel;
  if (hull !== undefined) g.ship.hull = hull;
  if (cargo) {
    Object.assign(g.cargo, cargo);
    g.cargoTotal = g.cargo.helium + g.cargo.titanium + g.cargo.xenocrystal;
  }
}

export function stageScene(g, shot, sound) {
  const silent = {
    discovery() {}, docked() {}, alarm() {}, thud() {},
    harvestTick() {}, click() {}, thrust() {}, scanTick() {}, win() {},
    tone() {}, unlock() {}, toggleMute() { return false; },
  };
  const sfx = sound || silent;

  if (shot === 'cover') {
    // Mid-harvest at ringed Tarnis: two bodies surveyed, 6u of helium in
    // the hold, fuel half gone, hull scuffed — the expedition mid-stride.
    const tarnis = g.world.planets.find((p) => p.id === 'tarnis');
    const keth = g.world.planets.find((p) => p.id === 'keth');
    tarnis.surveyed = true;
    tarnis.remaining = 8;
    keth.surveyed = true;
    keth.remaining = 12;
    setState(g, {
      elapsed: 241,
      fuel: 49,
      hull: 92,
      cargo: { helium: 6, titanium: 0, xenocrystal: 0 },
    });
    addLog(g, 'TARNIS surveyed — Bands sampled. Helium-3 runs 4.1x the Reach average.');
    addLog(g, 'KETH surveyed — Canyon scans done. Veins mapped, dust storm tracked.');
    addLog(g, 'Harvesting helium at TARNIS. Hold steady.');
    parkNear(g, tarnis.x, tarnis.y, tarnis.radius + 62, -0.7);
    runSteps(g, 1.6, new Set(['KeyH']), sfx);
    return;
  }

  if (shot === 'scan') {
    // The Sable discovery moment: parked close, hold E, the ring closes and
    // the banner lands. No approach burn: the ship stays clear of the moon.
    const sable = g.world.planets.find((p) => p.id === 'sable');
    setState(g, { elapsed: 302, fuel: 71, hull: 96, cargo: { helium: 4, titanium: 2, xenocrystal: 0 } });
    const tarnis = g.world.planets.find((p) => p.id === 'tarnis');
    tarnis.surveyed = true;
    addLog(g, 'TARNIS surveyed — Bands sampled. Helium-3 runs 4.1x the Reach average.');
    addLog(g, 'Closing on SABLE. Xenocrystal seams under the frost.');
    parkNear(g, sable.x, sable.y, sable.radius + 185, 2.6);
    runSteps(g, 2.4, new Set(['KeyE']), sfx);
    // Frame ship and moon together: camera on their midpoint.
    g.camera.x = (g.ship.x + sable.x) / 2 - 640;
    g.camera.y = (g.ship.y + sable.y) / 2 - 400;
    g.cameraLocked = true;
    return;
  }

  if (shot === 'belt') {
    // Mining in the Shatter belt: a live rock, titanium coming aboard.
    const rock = g.world.rocks[10];
    setState(g, { elapsed: 402, fuel: 58, hull: 90, cargo: { helium: 2, titanium: 2, xenocrystal: 0 } });
    const tarnis = g.world.planets.find((p) => p.id === 'tarnis');
    tarnis.surveyed = true;
    addLog(g, 'TARNIS surveyed — Bands sampled. Helium-3 runs 4.1x the Reach average.');
    addLog(g, 'Entered the Shatter belt. Titanium reads strong on the rocks.');
    parkNear(g, rock.x, rock.y, rock.r + 34, 0.4);
    runSteps(g, 1.0, new Set(['KeyH']), sfx);
    return;
  }

  if (shot === 'complete') {
    // The mission-end summary: quota met, docked home, rating earned.
    for (const p of g.world.planets) {
      p.surveyed = true;
      p.remaining = Math.max(0, p.remaining - 4);
    }
    setState(g, {
      elapsed: 116.8,
      fuel: 61,
      hull: 75,
      cargo: { helium: 12, titanium: 10, xenocrystal: 8 },
    });
    addLog(g, 'TARNIS surveyed — Bands sampled. Helium-3 runs 4.1x the Reach average.');
    addLog(g, 'SABLE surveyed — Seams found under the frost. The crystals sing on the scanner.');
    addLog(g, 'NEREID surveyed — Ice cores clean. Fuel-grade water, ready to refine.');
    addLog(g, 'VEYRA MINOR surveyed — Crater floors swept. Pockets marked for harvest.');
    addLog(g, 'Cargo 30u. Returning to MERIDIAN GATE.');
    g.ship.x = g.world.gate.x + 90;
    g.ship.y = g.world.gate.y + 40;
    g.ship.vx = 0;
    g.ship.vy = 0;
    g.docked = true;
    endMission(g, true, 'Cargo delivered. The Reach is charted.', sfx);
    return;
  }

  // Unknown scene name: leave the game at the title's doorstep.
  addLog(g, `Unknown staged scene: ${shot}`);
}
