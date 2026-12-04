// All canvas drawing for VEYRA REACH: the starfield, the planets, the ship,
// the HUD, the minimap, the log, and the title / pause / mission-end screens.
// Everything on screen is drawn here from the live game state, so the
// screenshots are honest renders of the game itself.
import {
  CARGO_GOAL, FLARE, GATE, MISSION_TIME, RESOURCES,
  UPGRADES, VIEW_HEIGHT, VIEW_WIDTH,
} from './data.js';
import { allBodies, flarePhase, surveyedCount, totalBodies } from './world.js';
import { shipSpeed } from './ship.js';
import { makeRng } from './rng.js';

const TAU = Math.PI * 2;

// A fixed backdrop of stars, seeded once so it never changes.
const BACKDROP = (() => {
  const rng = makeRng(20261204);
  const stars = [];
  for (let i = 0; i < 260; i++) {
    stars.push({
      x: (rng() * 2 - 1) * 4600,
      y: (rng() * 2 - 1) * 4600,
      r: 0.6 + rng() * 1.7,
      tw: rng() * TAU,
      warm: rng() < 0.25,
    });
  }
  const nebulae = [];
  for (let i = 0; i < 9; i++) {
    nebulae.push({
      x: (rng() * 2 - 1) * 3600,
      y: (rng() * 2 - 1) * 3600,
      r: 500 + rng() * 700,
      hue: [265, 200, 320, 20][i % 4],
    });
  }
  return { stars, nebulae };
})();

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(8, 14, 26, 0.85)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
  ctx.fillStyle = '#e8f0f8';
  ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  if (text) {
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 6, y + h / 2 + 0.5);
  }
}

// ---- world ----------------------------------------------------------------

function drawBackdrop(ctx, cam, time) {
  ctx.fillStyle = '#04060d';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  for (const n of BACKDROP.nebulae) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -n.r || sx > VIEW_WIDTH + n.r || sy < -n.r || sy > VIEW_HEIGHT + n.r) continue;
    const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    grad.addColorStop(0, `hsla(${n.hue}, 60%, 32%, 0.16)`);
    grad.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }
  for (const s of BACKDROP.stars) {
    const sx = s.x - cam.x;
    const sy = s.y - cam.y;
    if (sx < -4 || sx > VIEW_WIDTH + 4 || sy < -4 || sy > VIEW_HEIGHT + 4) continue;
    const a = 0.45 + 0.4 * Math.sin(time * 1.3 + s.tw);
    ctx.fillStyle = s.warm ? `rgba(255, 226, 170, ${a})` : `rgba(214, 232, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, TAU);
    ctx.fill();
  }
}

function drawStar(ctx, world, cam, flare) {
  const sx = world.star.x - cam.x;
  const sy = world.star.y - cam.y;
  const r = world.star.r;
  const burn = flare.phase === 'burn';
  const glowR = r * (burn ? 3.4 : 2.4);
  const grad = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, glowR);
  grad.addColorStop(0, burn ? 'rgba(255, 120, 40, 0.55)' : 'rgba(255, 196, 90, 0.45)');
  grad.addColorStop(0.5, burn ? 'rgba(255, 80, 20, 0.18)' : 'rgba(255, 160, 60, 0.12)');
  grad.addColorStop(1, 'rgba(255, 140, 40, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(sx - glowR, sy - glowR, glowR * 2, glowR * 2);

  const body = ctx.createRadialGradient(sx - r * 0.25, sy - r * 0.25, r * 0.1, sx, sy, r);
  body.addColorStop(0, burn ? '#ffd9a0' : '#ffe9b0');
  body.addColorStop(0.55, burn ? '#ff8a30' : '#ffb347');
  body.addColorStop(1, burn ? '#d83c00' : '#e07b1f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, TAU);
  ctx.fill();

  // Flare burn zone: a faint red ring around the star while it burns.
  if (flare.phase !== 'calm') {
    ctx.strokeStyle = flare.phase === 'burn'
      ? 'rgba(255, 70, 30, 0.5)' : 'rgba(255, 170, 60, 0.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(sx, sy, FLARE.inner, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function planetFill(ctx, body, sx, sy) {
  const [c1, c2, c3, c4] = body.palette;
  const grad = ctx.createRadialGradient(
    sx - body.radius * 0.3, sy - body.radius * 0.35, body.radius * 0.1,
    sx, sy, body.radius,
  );
  grad.addColorStop(0, c3);
  grad.addColorStop(0.55, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(sx, sy, body.radius, 0, TAU);
  ctx.fill();
  // Surface bands, clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, body.radius, 0, TAU);
  ctx.clip();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = c4;
  for (let i = -2; i <= 2; i++) {
    const y = sy + i * body.radius * 0.36;
    ctx.fillRect(sx - body.radius, y - body.radius * 0.07, body.radius * 2, body.radius * 0.14);
  }
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(sx - body.radius * 0.3, sy - body.radius * 0.45, body.radius * 0.55, body.radius * 0.28, -0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawPlanet(ctx, body, cam, time, scanTarget, scanFrac) {
  const sx = body.x - cam.x;
  const sy = body.y - cam.y;
  if (sx < -body.radius - 220 || sx > VIEW_WIDTH + body.radius + 220
    || sy < -body.radius - 220 || sy > VIEW_HEIGHT + body.radius + 220) return;
  if (body.kind === 'gas giant') {
    // Rings first (behind), then the disc, then the front arc of the rings.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(232, 196, 130, 0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, body.radius * 1.75, body.radius * 0.42, 0, Math.PI, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200, 150, 90, 0.4)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, body.radius * 1.5, body.radius * 0.34, 0, Math.PI, TAU);
    ctx.stroke();
    ctx.restore();
  }
  planetFill(ctx, body, sx, sy);
  if (body.kind === 'gas giant') {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(240, 205, 140, 0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, body.radius * 1.75, body.radius * 0.42, 0, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(205, 155, 95, 0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, body.radius * 1.5, body.radius * 0.34, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }
  if (body.kind === 'lava') {
    // Glowing cracks.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius, 0, TAU);
    ctx.clip();
    ctx.strokeStyle = `rgba(255, 190, 60, ${0.5 + 0.3 * Math.sin(time * 3)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(sx - body.radius * 0.7, sy - body.radius * 0.2);
    ctx.lineTo(sx - body.radius * 0.1, sy + body.radius * 0.1);
    ctx.lineTo(sx + body.radius * 0.4, sy - body.radius * 0.3);
    ctx.moveTo(sx - body.radius * 0.2, sy + body.radius * 0.5);
    ctx.lineTo(sx + body.radius * 0.3, sy + body.radius * 0.7);
    ctx.stroke();
    ctx.restore();
  }
  if (body.kind === 'ice moon') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius, 0, TAU);
    ctx.clip();
    ctx.fillStyle = 'rgba(126, 240, 212, 0.5)';
    for (let i = 0; i < 5; i++) {
      const px = sx + Math.cos(i * 1.7 + 0.6) * body.radius * 0.55;
      const py = sy + Math.sin(i * 2.3) * body.radius * 0.5;
      ctx.beginPath();
      ctx.arc(px, py, 3.5 + (i % 3), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  drawBodyLabel(ctx, body, sx, sy);
  if (scanTarget === body) {
    // The scan ring closing in.
    ctx.strokeStyle = '#7ef0d4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius + 26, -Math.PI / 2, -Math.PI / 2 + TAU * scanFrac);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(126, 240, 212, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, body.radius + 26, 0, TAU);
    ctx.stroke();
  }
}

function drawBodyLabel(ctx, body, sx, sy) {
  ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const label = body.surveyed ? `${body.name} ✓` : body.name;
  const w = ctx.measureText(label).width + 14;
  const y = sy - body.radius - 26;
  ctx.fillStyle = body.surveyed ? 'rgba(20, 60, 50, 0.85)' : 'rgba(8, 14, 26, 0.8)';
  ctx.fillRect(sx - w / 2, y - 15, w, 17);
  ctx.strokeStyle = body.surveyed ? '#7ef0d4' : 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx - w / 2 + 0.5, y - 14.5, w - 1, 16);
  ctx.fillStyle = body.surveyed ? '#7ef0d4' : '#dfe9f5';
  ctx.fillText(label, sx, y + 1);
}

function drawSite(ctx, site, cam, time, scanTarget, scanFrac) {
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  if (sx < -160 || sx > VIEW_WIDTH + 160 || sy < -160 || sy > VIEW_HEIGHT + 160) return;
  if (site.kind === 'wreck') {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(0.5);
    ctx.fillStyle = '#8a94a6';
    ctx.fillRect(-26, -7, 52, 14);
    ctx.fillStyle = '#5c6675';
    ctx.fillRect(-34, -4, 12, 8);
    ctx.fillStyle = '#aab4c4';
    ctx.fillRect(8, -11, 16, 6);
    ctx.strokeStyle = 'rgba(255, 190, 80, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-26.5, -7.5, 53, 15);
    ctx.restore();
  } else {
    // The Whisper: a pulsing ring that never quite sits still. The pulse
    // runs off the scene clock, never the wall clock, so staged shots are
    // deterministic.
    const pulse = 1 + 0.12 * Math.sin(time * 2.6);
    ctx.strokeStyle = 'rgba(190, 140, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius * pulse, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190, 140, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius * 0.6 * pulse, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#d9c2ff';
    ctx.beginPath();
    ctx.arc(sx, sy, 4, 0, TAU);
    ctx.fill();
  }
  drawBodyLabel(ctx, site, sx, sy);
  if (scanTarget === site) {
    ctx.strokeStyle = '#7ef0d4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, site.radius + 22, -Math.PI / 2, -Math.PI / 2 + TAU * scanFrac);
    ctx.stroke();
  }
}

function drawGate(ctx, gate, cam, time, docked) {
  const sx = gate.x - cam.x;
  const sy = gate.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(time * 0.15);
  ctx.strokeStyle = docked ? '#7ef0d4' : '#9fc4e8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, gate.r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(159, 196, 232, 0.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * gate.r, Math.sin(a) * gate.r);
    ctx.lineTo(Math.cos(a) * (gate.r + 16), Math.sin(a) * (gate.r + 16));
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#dfe9f5';
  ctx.beginPath();
  ctx.arc(sx, sy, 10, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#1d5a8a';
  ctx.beginPath();
  ctx.arc(sx, sy, 5, 0, TAU);
  ctx.fill();
  // Dock ring.
  ctx.strokeStyle = docked ? 'rgba(126, 240, 212, 0.7)' : 'rgba(159, 196, 232, 0.35)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, gate.r + GATE.dockReach - 52, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  drawBodyLabel(ctx, { name: 'MERIDIAN GATE', surveyed: docked }, sx, sy);
}

function drawRocks(ctx, world, cam) {
  for (const rock of world.rocks) {
    const sx = rock.x - cam.x;
    const sy = rock.y - cam.y;
    if (sx < -50 || sx > VIEW_WIDTH + 50 || sy < -50 || sy > VIEW_HEIGHT + 50) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.angle * 3);
    ctx.fillStyle = rock.titanium > 0 ? '#7d7468' : '#4a443c';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      const rr = rock.r * (0.75 + ((i * 37) % 10) / 28);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    if (rock.titanium > 0) {
      ctx.fillStyle = 'rgba(204, 214, 228, 0.8)';
      ctx.beginPath();
      ctx.arc(-rock.r * 0.25, -rock.r * 0.2, 2.5, 0, TAU);
      ctx.arc(rock.r * 0.3, rock.r * 0.25, 2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  // Belt ring hint.
  ctx.strokeStyle = 'rgba(160, 150, 130, 0.14)';
  ctx.lineWidth = 60;
  ctx.beginPath();
  ctx.arc(world.star.x - cam.x, world.star.y - cam.y, 1950, 0, TAU);
  ctx.stroke();
}

function drawShip(ctx, ship, cam, time) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  if (ship.thrusting) {
    const flick = 26 + Math.sin(time * 42) * 7;
    const grad = ctx.createLinearGradient(0, 0, -flick - 14, 0);
    grad.addColorStop(0, 'rgba(255, 210, 90, 0.95)');
    grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = grad;
    ctx.rotate(ship.angle);
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-flick - 14, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(-ship.angle);
  }
  ctx.rotate(ship.angle);
  // KESTREL: a dart hull with swept wings and a teal canopy stripe.
  ctx.fillStyle = '#e8eef6';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-7, -4);
  ctx.lineTo(-7, 4);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f6ea8';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-4, -8);
  ctx.lineTo(-14, -13);
  ctx.lineTo(-14, 13);
  ctx.lineTo(-4, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7ef0d4';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(2, -3.5);
  ctx.lineTo(2, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Hull warning ring when badly damaged.
  if (ship.hull < 30) {
    ctx.strokeStyle = `rgba(255, 80, 50, ${0.4 + 0.3 * Math.sin(time * 6)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, TAU);
    ctx.stroke();
  }
}

function drawParticles(ctx, g, cam) {
  for (const p of g.particles) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, p.size * a + 0.5, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of g.floats) {
    const a = clamp(f.life / f.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y - 20 * (1 - a));
  }
  ctx.globalAlpha = 1;
}

function drawHarvestBeam(ctx, g, cam) {
  if (!g.harvestTarget) return;
  const t = g.harvestTarget;
  const tx = (t.x ?? t.rock?.x) - cam.x;
  const ty = (t.y ?? t.rock?.y) - cam.y;
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(g.ship.x - cam.x, g.ship.y - cam.y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  // Progress arc over the ship.
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(g.ship.x - cam.x, g.ship.y - cam.y, 24, -Math.PI / 2, -Math.PI / 2 + TAU * g.harvestFrac);
  ctx.stroke();
}

// ---- HUD ------------------------------------------------------------------

function drawTopBar(ctx, g) {
  ctx.fillStyle = 'rgba(5, 10, 20, 0.88)';
  ctx.fillRect(0, 0, VIEW_WIDTH, 46);
  ctx.fillStyle = 'rgba(126, 240, 212, 0.25)';
  ctx.fillRect(0, 46, VIEW_WIDTH, 1);
  ctx.fillStyle = '#7ef0d4';
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('VEYRA REACH', 16, 24);
  ctx.fillStyle = '#8fa8c0';
  ctx.font = '11px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('SURVEY SHIP KESTREL', 150, 25);

  const clockLeft = Math.max(0, MISSION_TIME - g.elapsed);
  ctx.fillStyle = clockLeft < 60 ? '#ff6a4a' : '#e8f0f8';
  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`T-${fmtClock(clockLeft)}`, VIEW_WIDTH / 2, 24);

  const cargo = g.cargoTotal;
  ctx.fillStyle = '#e8f0f8';
  ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`CARGO ${cargo}/${CARGO_GOAL}u`, VIEW_WIDTH - 330, 24);
  bar(ctx, VIEW_WIDTH - 316, 15, 130, 15, g.ship.fuel / g.ship.fuelCap,
    g.ship.fuel < 25 ? '#ff6a4a' : '#ffd166', 'FUEL', `${Math.round(g.ship.fuel)}`);
  bar(ctx, VIEW_WIDTH - 170, 15, 130, 15, g.ship.hull / 100,
    g.ship.hull < 30 ? '#ff6a4a' : '#5aa8d8', 'HULL', `${Math.round(g.ship.hull)}`);
}

function drawSurveyPanel(ctx, g) {
  const bodies = allBodies(g.world);
  const x = 16;
  const y = 60;
  const rowH = 20;
  const h = 30 + bodies.length * rowH;
  ctx.fillStyle = 'rgba(5, 10, 20, 0.78)';
  ctx.fillRect(x, y, 218, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.strokeRect(x + 0.5, y + 0.5, 217, h - 1);
  ctx.fillStyle = '#7ef0d4';
  ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`SURVEY  ${surveyedCount(g.world)}/${totalBodies(g.world)}`, x + 10, y + 15);
  bodies.forEach((b, i) => {
    const by = y + 32 + i * rowH;
    ctx.fillStyle = b.surveyed ? '#7ef0d4' : '#8fa8c0';
    ctx.fillText(b.surveyed ? '✓' : '○', x + 10, by);
    ctx.fillStyle = b.surveyed ? '#dfe9f5' : '#aebfd2';
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(b.name, x + 30, by);
    ctx.textAlign = 'right';
    ctx.fillStyle = RESOURCES[b.resource]?.colour ?? '#8fa8c0';
    ctx.fillText(RESOURCES[b.resource]?.tag ?? '', x + 206, by);
    ctx.textAlign = 'left';
    ctx.font = 'bold 12px "Segoe UI", system-ui, sans-serif';
  });
}

function drawMinimap(ctx, g) {
  const size = 168;
  const x = VIEW_WIDTH - size - 16;
  const y = 60;
  const scale = (size / 2 - 8) / 3800;
  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.fillStyle = 'rgba(5, 10, 20, 0.78)';
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  ctx.fillStyle = '#7ef0d4';
  ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('STAR CHART', x + 8, y + 12);

  const px = (wx) => cx + wx * scale;
  const py = (wy) => cy + wy * scale;
  // Flare zone.
  ctx.strokeStyle = 'rgba(255, 90, 40, 0.35)';
  ctx.beginPath();
  ctx.arc(cx, cy, FLARE.inner * scale, 0, TAU);
  ctx.stroke();
  // Belt ring.
  ctx.strokeStyle = 'rgba(160, 150, 130, 0.5)';
  ctx.beginPath();
  ctx.arc(cx, cy, 1950 * scale, 0, TAU);
  ctx.stroke();
  // Star.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, TAU);
  ctx.fill();
  // Gate.
  ctx.strokeStyle = '#9fc4e8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px(g.world.gate.x), py(g.world.gate.y), 5, 0, TAU);
  ctx.stroke();
  // Bodies.
  for (const b of allBodies(g.world)) {
    ctx.fillStyle = b.surveyed ? '#7ef0d4' : '#e8f0f8';
    ctx.beginPath();
    ctx.arc(px(b.x), py(b.y), b.surveyed ? 4 : 3, 0, TAU);
    ctx.fill();
  }
  // Ship.
  ctx.save();
  ctx.translate(px(g.ship.x), py(g.ship.y));
  ctx.rotate(g.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -4.5);
  ctx.lineTo(-5, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCargoPanel(ctx, g) {
  const x = VIEW_WIDTH - 184;
  const y = 240;
  const entries = Object.entries(RESOURCES);
  const h = 28 + entries.length * 19;
  ctx.fillStyle = 'rgba(5, 10, 20, 0.78)';
  ctx.fillRect(x, y, 168, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.strokeRect(x + 0.5, y + 0.5, 167, h - 1);
  ctx.fillStyle = '#7ef0d4';
  ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('HOLD', x + 8, y + 13);
  entries.forEach(([key, res], i) => {
    const by = y + 32 + i * 19;
    ctx.fillStyle = res.colour;
    ctx.fillText('●', x + 8, by);
    ctx.fillStyle = '#dfe9f5';
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(res.label, x + 24, by);
    ctx.textAlign = 'right';
    ctx.fillText(`${g.cargo[key] ?? 0}u`, x + 158, by);
    ctx.textAlign = 'left';
  });
}

function drawLog(ctx, g) {
  const lines = g.log.slice(-5);
  const x = 16;
  // The log ends above the hints strip so long lines never collide with it.
  const bottom = VIEW_HEIGHT - 44;
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    // Trim over-long lines with an ellipsis instead of running under the
    // centred hints strip.
    let shown = line;
    while (ctx.measureText(shown).width > 620 && shown.length > 10) {
      shown = shown.slice(0, -4) + '…';
    }
    const y = bottom - (lines.length - 1 - i) * 19;
    const w = ctx.measureText(shown).width + 16;
    ctx.fillStyle = 'rgba(5, 10, 20, 0.62)';
    ctx.fillRect(x, y - 9, w, 18);
    ctx.fillStyle = i === lines.length - 1 ? '#e8f0f8' : '#9fb4c8';
    ctx.fillText(shown, x + 8, y);
  });
}

function drawHints(ctx, g) {
  const hints = [];
  if (g.docked) hints.push('DOCKED — 1/2/3 buy upgrades · W undock');
  else if (g.scanTarget && !g.scanTarget.surveyed) hints.push('E — hold to scan');
  else if (g.harvestTarget) hints.push('H — hold to harvest');
  else hints.push('W thrust · A/D steer · SHIFT boost · SPACE brake');
  hints.push('E scan · H harvest · P pause · M mute');
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = hints.join('    ');
  const w = ctx.measureText(text).width + 24;
  const x = (VIEW_WIDTH - w) / 2;
  const y = VIEW_HEIGHT - 16;
  ctx.fillStyle = 'rgba(5, 10, 20, 0.62)';
  ctx.fillRect(x, y - 10, w, 20);
  ctx.fillStyle = '#c8d8e8';
  ctx.fillText(text, VIEW_WIDTH / 2, y);
}

function drawBanner(ctx, g) {
  if (!g.banner || g.elapsed > g.banner.until) return;
  const alpha = clamp((g.banner.until - g.elapsed) / 0.8, 0, 1);
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 30px "Segoe UI", system-ui, sans-serif';
  const w = ctx.measureText(g.banner.title).width + 60;
  ctx.fillStyle = 'rgba(5, 12, 22, 0.85)';
  ctx.fillRect((VIEW_WIDTH - w) / 2, 74, w, 62);
  ctx.strokeStyle = '#7ef0d4';
  ctx.lineWidth = 1.5;
  ctx.strokeRect((VIEW_WIDTH - w) / 2 + 0.5, 74.5, w - 1, 61);
  ctx.fillStyle = '#7ef0d4';
  ctx.fillText(g.banner.title, VIEW_WIDTH / 2, 96);
  if (g.banner.sub) {
    ctx.font = '13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#dfe9f5';
    ctx.fillText(g.banner.sub, VIEW_WIDTH / 2, 122);
  }
  ctx.globalAlpha = 1;
}

function drawFlareAlert(ctx, g, flare) {
  if (flare.phase === 'calm') return;
  const burning = flare.phase === 'burn';
  const inZone = Math.hypot(g.ship.x, g.ship.y) < FLARE.inner;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
  const text = burning
    ? (inZone ? '⚠ SOLAR FLARE — HULL BURNING — LEAVE THE INNER SYSTEM ⚠'
      : 'SOLAR FLARE BURNING — INNER SYSTEM')
    : `SOLAR FLARE IN ${Math.ceil(flare.left)}s — CLEAR THE INNER SYSTEM`;
  const w = ctx.measureText(text).width + 36;
  ctx.fillStyle = burning ? 'rgba(120, 10, 0, 0.85)' : 'rgba(90, 55, 0, 0.85)';
  ctx.fillRect((VIEW_WIDTH - w) / 2, 150, w, 30);
  ctx.fillStyle = burning ? '#ffb0a0' : '#ffd166';
  ctx.fillText(text, VIEW_WIDTH / 2, 166);
  if (burning && inZone) {
    const grad = ctx.createRadialGradient(
      VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.3,
      VIEW_WIDTH / 2, VIEW_HEIGHT / 2, VIEW_HEIGHT * 0.75,
    );
    grad.addColorStop(0, 'rgba(255, 60, 20, 0)');
    grad.addColorStop(1, 'rgba(255, 60, 20, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  }
}

function drawDockShop(ctx, g) {
  const x = 300;
  const y = 470;
  const w = VIEW_WIDTH - 600;
  const h = 150;
  ctx.fillStyle = 'rgba(5, 12, 22, 0.92)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#7ef0d4';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = '#7ef0d4';
  ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MERIDIAN GATE — REFUELLED · REPAIRING · UPGRADES', x + 18, y + 22);
  UPGRADES.forEach((up, i) => {
    const uy = y + 52 + i * 34;
    const owned = g.upgrades[up.id];
    const costText = Object.entries(up.cost)
      .map(([k, v]) => `${v}u ${RESOURCES[k].tag}`).join(' + ');
    ctx.fillStyle = owned ? '#7ef0d4' : '#e8f0f8';
    ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`[${up.key}] ${up.name}`, x + 18, uy);
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#9fb4c8';
    ctx.fillText(up.text, x + 260, uy);
    ctx.textAlign = 'right';
    ctx.fillStyle = owned ? '#7ef0d4' : '#ffd166';
    ctx.fillText(owned ? 'INSTALLED' : costText, x + w - 18, uy);
    ctx.textAlign = 'left';
  });
}

// ---- screens ----------------------------------------------------------------

function drawTitle(ctx, g, time) {
  // The world behind the briefing, slowly panning.
  const cam = { x: -VIEW_WIDTH / 2 + Math.sin(time * 0.05) * 60, y: -VIEW_HEIGHT / 2 };
  drawBackdrop(ctx, cam, time);
  drawStar(ctx, g.world, cam, { phase: 'calm', left: 0 });
  for (const p of g.world.planets) drawPlanet(ctx, p, cam, time, null, 0);
  drawGate(ctx, g.world.gate, cam, time, false);

  ctx.fillStyle = 'rgba(3, 6, 12, 0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7ef0d4';
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('MAKE.FUN · BEST SPACE EXPLORATION GAME', VIEW_WIDTH / 2, 118);
  ctx.fillStyle = '#f2f7fc';
  ctx.font = 'bold 72px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('VEYRA REACH', VIEW_WIDTH / 2, 190);
  ctx.fillStyle = '#c8d8e8';
  ctx.font = '19px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('A survey expedition across the Veyra star system', VIEW_WIDTH / 2, 248);
  ctx.font = '15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#aebfd2';
  const lines = [
    'Scan all 6 planets — and the wreck and the signal beyond them.',
    'Harvest 30 units of cargo and bring it home to MERIDIAN GATE.',
    'Fuel is finite: ice refines into the tank, the gate refuels for free.',
    'Solar flares burn the inner system. The Shatter belt is rich — and rough on hulls.',
    'You have 10:00 on the mission clock. Spend it well.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_WIDTH / 2, 300 + i * 26));
  ctx.fillStyle = '#7ef0d4';
  ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ENTER — LAUNCH EXPEDITION', VIEW_WIDTH / 2, 470);
  ctx.fillStyle = '#8fa8c0';
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('W thrust · A/D steer · SHIFT boost · SPACE brake · E scan · H harvest', VIEW_WIDTH / 2, 512);
  ctx.fillText('1/2/3 upgrades at the gate · P pause · M mute', VIEW_WIDTH / 2, 536);
  if (g.best) {
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`BEST EXPEDITION: ${g.best}`, VIEW_WIDTH / 2, 586);
  }
  ctx.fillStyle = 'rgba(200, 216, 232, 0.6)';
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Seeded system — every seed a new chart. No network, no library, just canvas.', VIEW_WIDTH / 2, 760);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3, 6, 12, 0.6)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8f0f8';
  ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 20);
  ctx.fillStyle = '#8fa8c0';
  ctx.font = '15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('P / ESC — resume', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 30);
}

function drawEnd(ctx, g) {
  const o = g.outcome;
  ctx.fillStyle = 'rgba(3, 6, 12, 0.72)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = o.won ? '#7ef0d4' : '#ff8a6a';
  ctx.font = 'bold 46px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(o.won ? 'EXPEDITION COMPLETE' : 'EXPEDITION LOST', VIEW_WIDTH / 2, 150);
  ctx.fillStyle = '#e8f0f8';
  ctx.font = '17px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(o.reason, VIEW_WIDTH / 2, 205);

  // Rating.
  ctx.font = 'bold 84px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = o.won ? '#ffd166' : '#8fa8c0';
  ctx.fillText(o.won ? `${o.rating} RATING` : '—', VIEW_WIDTH / 2, 300);
  ctx.font = '15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#c8d8e8';
  const rows = [
    `Planets surveyed: ${o.surveyed} of ${o.total}`,
    `Cargo delivered: ${o.cargo} of ${CARGO_GOAL}u`,
    `Mission time used: ${fmtClock(o.timeUsed)} of ${fmtClock(MISSION_TIME)}`,
    `Hull remaining: ${Math.round(o.hull)}% · Fuel remaining: ${Math.round(o.fuel)}%`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, VIEW_WIDTH / 2, 380 + i * 28));

  ctx.fillStyle = '#7ef0d4';
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('DISCOVERY LOG', VIEW_WIDTH / 2, 520);
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#aebfd2';
  const found = allBodies(g.world).filter((b) => b.surveyed);
  if (found.length === 0) {
    ctx.fillText('Nothing surveyed. The Reach keeps its secrets.', VIEW_WIDTH / 2, 548);
  } else {
    found.slice(0, 8).forEach((b, i) => {
      ctx.fillText(`${b.name} — ${b.note}`, VIEW_WIDTH / 2, 548 + i * 22);
    });
  }
  ctx.fillStyle = '#e8f0f8';
  ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('R — FLY AGAIN', VIEW_WIDTH / 2, 748);
}

// ---- entry point ------------------------------------------------------------

export function drawGame(ctx, g, time) {
  const cam = g.camera;
  if (g.mode === 'title') {
    drawTitle(ctx, g, time);
    return;
  }
  const flare = flarePhase(g.elapsed);
  drawBackdrop(ctx, cam, time);
  drawStar(ctx, g.world, cam, flare);
  drawRocks(ctx, g.world, cam);
  for (const p of g.world.planets) {
    drawPlanet(ctx, p, cam, time, g.scanTarget, g.scanFrac);
  }
  for (const s of g.world.sites) {
    drawSite(ctx, s, cam, time, g.scanTarget, g.scanFrac);
  }
  drawGate(ctx, g.world.gate, cam, time, g.docked);
  drawParticles(ctx, g, cam);
  drawHarvestBeam(ctx, g, cam);
  drawShip(ctx, g.ship, cam, time);
  if (g.mode === 'over') {
    // The mission-end screen owns the frame: no HUD, shop or hints under it.
    drawEnd(ctx, g);
    return;
  }
  drawTopBar(ctx, g);
  drawSurveyPanel(ctx, g);
  drawMinimap(ctx, g);
  drawCargoPanel(ctx, g);
  drawLog(ctx, g);
  drawHints(ctx, g);
  drawBanner(ctx, g);
  drawFlareAlert(ctx, g, flare);
  if (g.docked) drawDockShop(ctx, g);
  if (g.mode === 'paused') drawPaused(ctx);
  if (g.ship.fuel <= 0 && g.mode === 'play') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ff8a6a';
    ctx.fillText('OUT OF FUEL — drifting. If the gate is far, this expedition is over.',
      VIEW_WIDTH / 2, 200);
  }
}
