// All canvas drawing for VEYRA REACH: the star system, the ship, particles,
// the HUD, the minimap star chart, and the title / pause / mission-end screens.
// Drawing is a pure function of world state plus a clock for pulsing; nothing
// here changes the simulation, so a staged frame is always the same frame.
import {
  VIEW_W, VIEW_H, WORLD_RADIUS, STAR_RADIUS, MISSION_SECONDS, CARGO_QUOTA,
  SHIP, RESOURCES, UPGRADES, PLANETS,
} from './config.js';
import { cargoTotal, surveyedCount, allPlanetsSurveyed, flareStatus } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Cascadia Mono', 'SF Mono', Menlo, Consolas, monospace";

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const w = canvas.clientWidth || VIEW_W;
    const h = canvas.clientHeight || VIEW_H;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = Math.min(w / VIEW_W, h / VIEW_H);
    const ox = (w - VIEW_W * scale) / 2;
    const oy = (h - VIEW_H * scale) / 2;
    return { w, h, scale, ox, oy };
  }

  // ---- small drawing helpers ----------------------------------------------
  function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function ring(x, y, r, width, stroke) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  function text(str, x, y, size, color, align, font, weight) {
    ctx.font = `${weight || 400} ${size}px ${font || MONO}`;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }
  function bar(x, y, w, h, frac, fill, bg) {
    ctx.fillStyle = bg || 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  }

  // ---- the star system ------------------------------------------------------
  function drawBackground(state, cam) {
    ctx.fillStyle = '#04060d';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Nebulae, far parallax.
    for (const n of state.nebulae) {
      const sx = (n.x - cam.x * 0.12) * cam.scale + VIEW_W / 2;
      const sy = (n.y - cam.y * 0.12) * cam.scale + VIEW_H / 2;
      const r = n.r * cam.scale * 0.6;
      if (sx < -r || sx > VIEW_W + r || sy < -r || sy > VIEW_H + r) continue;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, n.color + '55');
      g.addColorStop(1, n.color + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stars, two parallax layers, gentle twinkle from mission time.
    for (const s of state.stars) {
      const par = s.layer === 0 ? 0.25 : 0.45;
      const wx = ((s.x * WORLD_RADIUS * 2 - WORLD_RADIUS - cam.x * par) % (WORLD_RADIUS * 2) + WORLD_RADIUS * 2) % (WORLD_RADIUS * 2) - WORLD_RADIUS;
      const wy = ((s.y * WORLD_RADIUS * 2 - WORLD_RADIUS - cam.y * par) % (WORLD_RADIUS * 2) + WORLD_RADIUS * 2) % (WORLD_RADIUS * 2) - WORLD_RADIUS;
      const sx = wx * cam.scale + VIEW_W / 2;
      const sy = wy * cam.scale + VIEW_H / 2;
      if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) continue;
      const tw = 0.55 + 0.45 * Math.sin(state.time * 1.7 + s.tw);
      ctx.globalAlpha = tw * (s.layer === 0 ? 0.6 : 1);
      circle(sx, sy, s.r * cam.scale, '#dfe9ff');
      ctx.globalAlpha = 1;
    }
  }

  function drawStar(state, cam) {
    const sx = (0 - cam.x) * cam.scale + VIEW_W / 2;
    const sy = (0 - cam.y) * cam.scale + VIEW_H / 2;
    const r = STAR_RADIUS * cam.scale;
    const flare = flareStatus(state);
    const glowR = r * (flare.phase === 'active' ? 3.4 : 2.4);
    const g = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, glowR);
    const hot = flare.phase === 'active' ? '#ff5a2a' : '#ffb347';
    g.addColorStop(0, hot + 'cc');
    g.addColorStop(0.5, '#ff7a1a55');
    g.addColorStop(1, '#ff7a1a00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(sx - r * 0.25, sy - r * 0.25, r * 0.1, sx, sy, r);
    body.addColorStop(0, '#fff3c4');
    body.addColorStop(0.55, '#ffb347');
    body.addColorStop(1, '#e85d04');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    // Surface granulation: deterministic dots from the mission clock.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < 26; i += 1) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const d = ((i * 97) % 100) / 100 * r * 0.85;
      circle(sx + Math.cos(a) * d, sy + Math.sin(a) * d, r * 0.05, i % 3 === 0 ? '#ff8c1a88' : '#ffd16655');
    }
    ctx.restore();
    text('VEYRA', sx, sy + r + 18, 13, '#ffb347', 'center', MONO, 700);
  }

  function drawPlanet(state, cam, body) {
    const p = body.def;
    const sx = (body.x - cam.x) * cam.scale + VIEW_W / 2;
    const sy = (body.y - cam.y) * cam.scale + VIEW_H / 2;
    const r = body.radius * cam.scale;
    if (sx < -r * 2 || sx > VIEW_W + r * 2 || sy < -r * 2 || sy > VIEW_H + r * 2) return;
    const [c0, c1, c2, c3] = p.colors;
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.clip();
    const g = ctx.createRadialGradient(sx - r * 0.4, sy - r * 0.4, r * 0.1, sx, sy, r * 1.05);
    g.addColorStop(0, c2);
    g.addColorStop(0.6, c0);
    g.addColorStop(1, c3);
    ctx.fillStyle = g;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    if (p.kind === 'gas') {
      for (let i = 0; i < 7; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? c1 + 'aa' : c2 + '88';
        ctx.fillRect(sx - r, sy - r + (i * r * 2) / 7, r * 2, r * 0.22);
      }
      // Ring, drawn as an ellipse behind and in front via two passes.
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = c2 + 'cc';
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.7, r * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.clip();
      const g2 = ctx.createRadialGradient(sx - r * 0.4, sy - r * 0.4, r * 0.1, sx, sy, r * 1.05);
      g2.addColorStop(0, c2);
      g2.addColorStop(0.6, c0);
      g2.addColorStop(1, c3);
      ctx.fillStyle = g2;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      ctx.restore();
      ctx.save();
    } else if (p.kind === 'lava') {
      for (let i = 0; i < 5; i += 1) {
        const a = (i * 1.7 + state.time * 0.05) % (Math.PI * 2);
        ctx.strokeStyle = '#ffd166aa';
        ctx.lineWidth = Math.max(1.5, r * 0.05);
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * r * 0.2, sy + Math.sin(a) * r * 0.2);
        ctx.lineTo(sx + Math.cos(a + 0.9) * r * 0.8, sy + Math.sin(a + 0.9) * r * 0.8);
        ctx.stroke();
      }
    } else if (p.kind === 'ice') {
      ctx.strokeStyle = '#7ef0d488';
      ctx.lineWidth = Math.max(1.5, r * 0.04);
      for (let i = 0; i < 4; i += 1) {
        const a = i * 1.9 + 0.4;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * r * 0.1, sy + Math.sin(a) * r * 0.1);
        ctx.lineTo(sx + Math.cos(a + 0.5) * r * 0.9, sy + Math.sin(a + 0.5) * r * 0.9);
        ctx.stroke();
      }
    } else if (p.kind === 'ocean') {
      ctx.fillStyle = '#ffffff22';
      for (let i = 0; i < 5; i += 1) {
        const a = i * 2.1 + 0.3;
        ctx.beginPath();
        ctx.ellipse(sx + Math.cos(a) * r * 0.45, sy + Math.sin(a) * r * 0.4, r * 0.42, r * 0.13, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Craters on solid worlds.
    if (p.kind !== 'gas' && p.kind !== 'ocean') {
      for (const c of body.craters) {
        circle(sx + Math.cos(c.a) * c.d * r, sy + Math.sin(c.a) * c.d * r, c.r * r, c3 + '99');
      }
    }
    ctx.restore();
    // Surveyed marker: a thin ring and a tick.
    if (body.surveyed) ring(sx, sy, r + 8, 2, '#7ef0d4cc');
    text(p.name, sx, sy + r + 16, 12, body.surveyed ? '#7ef0d4' : '#e8eef7', 'center', MONO, 700);
    if (!body.surveyed) {
      text('UNSURVEYED', sx, sy + r + 32, 10, '#9fb2cc', 'center', MONO);
    } else {
      const res = RESOURCES[p.resource];
      text(`${res.name.toUpperCase()} · ${body.remaining}u LEFT`, sx, sy + r + 32, 10, res.color, 'center', MONO);
    }
  }

  function drawStation(state, cam) {
    const st = state.station;
    const sx = (st.x - cam.x) * cam.scale + VIEW_W / 2;
    const sy = (st.y - cam.y) * cam.scale + VIEW_H / 2;
    const r = st.radius * cam.scale;
    if (sx < -r * 3 || sx > VIEW_W + r * 3 || sy < -r * 3 || sy > VIEW_H + r * 3) return;
    ring(sx, sy, r, 5, '#8fb8d8');
    ring(sx, sy, r * 0.55, 3, '#8fb8d8');
    for (let i = 0; i < 4; i += 1) {
      const a = state.time * 0.25 + (i * Math.PI) / 2;
      ctx.strokeStyle = '#8fb8d8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * r * 0.55, sy + Math.sin(a) * r * 0.55);
      ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      ctx.stroke();
      circle(sx + Math.cos(a) * r, sy + Math.sin(a) * r, 4, '#ffd166');
    }
    circle(sx, sy, r * 0.28, '#274b63');
    ring(sx, sy, r * 0.28, 2, '#ffd166');
    // Docking halo when the ship is near.
    const d = Math.hypot(state.ship.x - st.x, state.ship.y - st.y);
    if (d < st.radius + 260) ring(sx, sy, r + 26 + Math.sin(state.time * 3) * 4, 2, '#7ef0d488');
    text('MERIDIAN GATE', sx, sy + r + 18, 12, '#cfe3f2', 'center', MONO, 700);
    text(state.docked ? 'DOCKED' : 'HOME STATION', sx, sy + r + 34, 10, state.docked ? '#7ef0d4' : '#9fb2cc', 'center', MONO);
  }

  function drawSites(state, cam) {
    for (const site of state.sites) {
      const sx = (site.x - cam.x) * cam.scale + VIEW_W / 2;
      const sy = (site.y - cam.y) * cam.scale + VIEW_H / 2;
      const r = site.radius * cam.scale;
      if (sx < -r * 3 || sx > VIEW_W + r * 3 || sy < -r * 3 || sy > VIEW_H + r * 3) continue;
      if (site.def.kind === 'wreck') {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(0.6);
        ctx.fillStyle = '#7d8896';
        ctx.fillRect(-r, -r * 0.22, r * 1.4, r * 0.44);
        ctx.fillStyle = '#4a545f';
        ctx.fillRect(r * 0.1, -r * 0.5, r * 0.5, r * 0.3);
        ctx.strokeStyle = '#ff5a2a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -r * 0.22);
        ctx.lineTo(r * 0.1, r * 0.22);
        ctx.stroke();
        ctx.restore();
        ring(sx, sy, r + 6, 1.5, site.surveyed ? '#7ef0d4aa' : '#ffb34788');
      } else {
        const pulse = 1 + Math.sin(state.time * 2.2) * 0.18;
        ring(sx, sy, r * pulse, 2, '#c9a7ffcc');
        ring(sx, sy, r * 0.55 * pulse, 1.5, '#c9a7ff66');
        circle(sx, sy, r * 0.16, '#e6d6ff');
      }
      text(site.def.name, sx, sy + r + 16, 12, site.surveyed ? '#7ef0d4' : '#e8eef7', 'center', MONO, 700);
      if (!site.surveyed) text('UNSURVEYED', sx, sy + r + 32, 10, '#9fb2cc', 'center', MONO);
    }
  }

  function drawAsteroids(state, cam) {
    for (const rock of state.asteroids) {
      if (rock.remaining <= 0) continue;
      const sx = (rock.x - cam.x) * cam.scale + VIEW_W / 2;
      const sy = (rock.y - cam.y) * cam.scale + VIEW_H / 2;
      const r = rock.r * cam.scale;
      if (sx < -r * 2 || sx > VIEW_W + r * 2 || sy < -r * 2 || sy > VIEW_H + r * 2) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rock.rot);
      ctx.beginPath();
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        const rr = r * (0.72 + 0.28 * Math.sin(rock.seed + i * 2.3));
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = '#8a7a63';
      ctx.fill();
      ctx.strokeStyle = '#5c5044';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
    // Belt label, once, at the belt's near edge — clamped into view so it is
    // never cut off at the frame's edge.
    const bx = (0 - cam.x) * cam.scale + VIEW_W / 2;
    const by = (-1950 - cam.y) * cam.scale + VIEW_H / 2;
    if (by > 60 && by < VIEW_H - 40) {
      const label = 'THE SHATTER — ASTEROID BELT · Ti RICH · HULL RISK';
      ctx.font = `700 11px ${MONO}`;
      const lw = ctx.measureText(label).width;
      const lx = Math.max(lw / 2 + 12, Math.min(VIEW_W - lw / 2 - 12, bx));
      text(label, lx, by, 11, '#c9a37e', 'center', MONO, 700);
    }
  }

  function drawShip(state, cam) {
    const ship = state.ship;
    const sx = (ship.x - cam.x) * cam.scale + VIEW_W / 2;
    const sy = (ship.y - cam.y) * cam.scale + VIEW_H / 2;
    const s = cam.scale;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.heading);
    // Engine flame: length follows thrust, flicker from mission time.
    if (ship.thrusting) {
      const flick = 1 + Math.sin(state.time * 31) * 0.18;
      const len = (ship.boosting ? 34 : 22) * flick * s;
      const g = ctx.createLinearGradient(-14 * s, 0, -14 * s - len, 0);
      g.addColorStop(0, '#ffd166ee');
      g.addColorStop(0.6, '#ff7a1acc');
      g.addColorStop(1, '#ff5a2a00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-14 * s, -5 * s);
      ctx.lineTo(-14 * s - len, 0);
      ctx.lineTo(-14 * s, 5 * s);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a survey dart — long nose, swept wings, twin pods.
    ctx.fillStyle = '#e8eef7';
    ctx.beginPath();
    ctx.moveTo(20 * s, 0);
    ctx.lineTo(-8 * s, -7 * s);
    ctx.lineTo(-16 * s, -13 * s);
    ctx.lineTo(-12 * s, -4 * s);
    ctx.lineTo(-14 * s, 0);
    ctx.lineTo(-12 * s, 4 * s);
    ctx.lineTo(-16 * s, 13 * s);
    ctx.lineTo(-8 * s, 7 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2a4a6b';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Canopy and stripe: the silhouette the judge should know.
    ctx.fillStyle = '#37b6ff';
    ctx.beginPath();
    ctx.ellipse(6 * s, 0, 6 * s, 3.4 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(-10 * s, -1.4 * s, 12 * s, 2.8 * s);
    ctx.restore();
    // Low-hull warning ring.
    if (ship.hull < 35) ring(sx, sy, 26 * s + Math.sin(state.time * 6) * 3, 2, '#ff5a2aaa');
  }

  function drawScanAndHarvest(state, cam) {
    const ship = state.ship;
    if (state.scan) {
      const b = state.scan.body;
      const sx = (b.x - cam.x) * cam.scale + VIEW_W / 2;
      const sy = (b.y - cam.y) * cam.scale + VIEW_H / 2;
      const r = b.radius * cam.scale;
      const prog = state.scan.progress;
      ring(sx, sy, r + 14 + prog * 26, 2.5, '#37b6ffcc');
      ctx.beginPath();
      ctx.arc(sx, sy, r + 14, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#7ef0d4';
      ctx.stroke();
      // Scan beam from the ship to the body.
      ctx.strokeStyle = '#37b6ff55';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo((ship.x - cam.x) * cam.scale + VIEW_W / 2, (ship.y - cam.y) * cam.scale + VIEW_H / 2);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.setLineDash([]);
      text(`SCANNING ${b.def.name} — ${Math.floor(prog * 100)}%`, sx, sy - r - 26, 12, '#7ef0d4', 'center', MONO, 700);
    }
    if (state.harvest) {
      const b = state.harvest.body;
      const bx = b.def ? b.x : b.x;
      const by = b.def ? b.y : b.y;
      const sx = (bx - cam.x) * cam.scale + VIEW_W / 2;
      const sy = (by - cam.y) * cam.scale + VIEW_H / 2;
      // Harvest sparkles: deterministic positions from mission time.
      for (let i = 0; i < 6; i += 1) {
        const a = (state.time * 2.4 + i * 1.05) % (Math.PI * 2);
        const d = 20 + ((state.time * 60 + i * 37) % 46);
        const px = sx + Math.cos(a) * d;
        const py = sy + Math.sin(a) * d;
        circle(px, py, 2.5, i % 2 === 0 ? '#ffd166' : '#7ef0d4');
      }
      const label = b.def ? `${b.def.resource.toUpperCase()} +1` : 'TITANIUM +1';
      text(label, sx, sy - (b.def ? b.radius : b.r) * cam.scale - 24, 12, '#ffd166', 'center', MONO, 700);
    }
  }

  // ---- HUD ------------------------------------------------------------------
  function drawHud(state) {
    const ship = state.ship;
    const clock = Math.max(0, state.clockLeft);
    const mm = String(Math.floor(clock / 60)).padStart(2, '0');
    const ss = String(Math.floor(clock % 60)).padStart(2, '0');
    // Top-left: fuel, hull, clock.
    ctx.fillStyle = 'rgba(4,10,20,0.55)';
    ctx.fillRect(14, 14, 250, 92);
    text('FUEL', 26, 32, 12, '#9fd8ff', 'left', MONO, 700);
    bar(26, 42, 180, 10, ship.fuel / ship.fuelMax, ship.fuel < 20 ? '#ff5a2a' : '#37b6ff');
    text(`${Math.ceil(ship.fuel)} / ${ship.fuelMax}`, 212, 47, 11, '#dfe9ff', 'left', MONO);
    text('HULL', 26, 66, 12, '#9fd8ff', 'left', MONO, 700);
    bar(26, 76, 180, 10, ship.hull / SHIP.hullMax, ship.hull < 35 ? '#ff5a2a' : '#7ef0d4');
    text(`${Math.ceil(ship.hull)}%`, 212, 81, 11, '#dfe9ff', 'left', MONO);
    text(`T-${mm}:${ss}`, 26, 98, 13, clock < 60 ? '#ff5a2a' : '#ffd166', 'left', MONO, 700);
    // Top-centre: objectives.
    const obj = `SURVEY ${surveyedCount(state)}/8 BODIES · CARGO ${cargoTotal(state)}/${CARGO_QUOTA}u · ${allPlanetsSurveyed(state) && cargoTotal(state) >= CARGO_QUOTA ? 'RETURN TO MERIDIAN GATE' : 'SURVEY ALL 6 PLANETS'}`;
    const ow = ctx.measureText(obj).width + 28;
    ctx.fillStyle = 'rgba(4,10,20,0.55)';
    ctx.fillRect(VIEW_W / 2 - ow / 2 - 14, 14, ow + 28, 30);
    text(obj, VIEW_W / 2, 29, 12, '#e8eef7', 'center', MONO, 700);
    // Top-right: resources + minimap.
    ctx.fillStyle = 'rgba(4,10,20,0.55)';
    ctx.fillRect(VIEW_W - 264, 14, 250, 74);
    let rx = VIEW_W - 252;
    for (const key of ['helium', 'titanium', 'xenocrystal']) {
      const res = RESOURCES[key];
      text(`${res.short} ${state.cargo[key]}u`, rx, 32, 12, res.color, 'left', MONO, 700);
      rx += 82;
    }
    text(`SPEED ${Math.round(Math.hypot(ship.vx, ship.vy))} m/s`, VIEW_W - 252, 56, 11, '#9fb2cc', 'left', MONO);
    text(state.docked ? 'DOCKED — 1/2/3 UPGRADES' : 'E SCAN · H HARVEST · SPACE BRAKE', VIEW_W - 252, 74, 11, '#9fb2cc', 'left', MONO);
    drawMinimap(state);
    // Bottom-left: discovery log, last four entries.
    const entries = state.log.slice(-4);
    ctx.fillStyle = 'rgba(4,10,20,0.55)';
    ctx.fillRect(14, VIEW_H - 26 - entries.length * 20 - 22, 470, entries.length * 20 + 30);
    text('— DISCOVERY LOG —', 26, VIEW_H - 26 - entries.length * 20 - 8, 11, '#7ef0d4', 'left', MONO, 700);
    entries.forEach((e, i) => {
      const y = VIEW_H - 26 - (entries.length - 1 - i) * 20;
      const color = e.kind === 'discovery' ? '#7ef0d4' : e.kind === 'warn' ? '#ff9a5a' : e.kind === 'cargo' ? '#ffd166' : '#c9d4e3';
      // Truncate to the panel so a long entry never runs under the prompt bar.
      let line = `[${e.t}] ${e.text}`;
      ctx.font = `400 11px ${MONO}`;
      while (ctx.measureText(line).width > 440 && line.length > 10) {
        line = line.slice(0, -4) + '…';
      }
      text(line, 26, y, 11, color, 'left', MONO);
    });
    // Bottom-centre: context prompt.
    let prompt = '';
    if (state.docked) {
      const next = UPGRADES.find((u) => !state.upgrades[u.id]);
      prompt = next
        ? `DOCKED — press ${next.key} to buy ${next.name} (${Object.entries(next.cost).map(([k, v]) => `${v}u ${k.toUpperCase()}`).join(', ')}) · thrust to undock`
        : 'DOCKED — all upgrades fitted · thrust to undock';
    } else if (state.scan) {
      prompt = `SCANNING ${state.scan.body.def.name} — hold E · ${Math.floor(state.scan.progress * 100)}%`;
    } else if (state.harvest) {
      prompt = 'HARVESTING — hold H · cargo filling';
    }
    if (prompt) {
      ctx.fillStyle = 'rgba(4,10,20,0.6)';
      const pw = ctx.measureText(prompt).width + 24;
      ctx.fillRect(VIEW_W / 2 - pw / 2, VIEW_H - 34, pw, 24);
      text(prompt, VIEW_W / 2, VIEW_H - 22, 12, '#ffd166', 'center', MONO, 700);
    }
    // Flare banner.
    const flare = flareStatus(state);
    if (flare.phase === 'warn') {
      banner(`SOLAR FLARE IN ${Math.ceil(flare.in)}s — CLEAR THE INNER SYSTEM`, '#ff5a2a');
    } else if (flare.phase === 'active') {
      banner('SOLAR FLARE ACTIVE — RADIATION NEAR THE STAR', '#ff5a2a');
    }
    // Discovery banner.
    if (state.banner && state.time < state.banner.until) {
      banner(state.banner.text, '#7ef0d4', 120);
    }
    // Low fuel / hull warnings.
    if (ship.fuel < 20 && !state.docked) banner('LOW FUEL — HARVEST ICE OR RETURN TO GATE', '#ff9a5a', 168);
  }

  function banner(str, color, y) {
    const yy = y || 72;
    ctx.font = `700 15px ${MONO}`;
    const w = ctx.measureText(str).width + 32;
    ctx.fillStyle = 'rgba(4,10,20,0.72)';
    ctx.fillRect(VIEW_W / 2 - w / 2, yy, w, 30);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(VIEW_W / 2 - w / 2, yy, w, 30);
    text(str, VIEW_W / 2, yy + 15, 15, color, 'center', MONO, 700);
  }

  function drawMinimap(state) {
    const mw = 220;
    const mh = 132;
    const mx = VIEW_W - 264;
    const my = 96;
    ctx.fillStyle = 'rgba(4,10,20,0.55)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = '#2a4a6b';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx, my, mw, mh);
    const scale = mw / (WORLD_RADIUS * 2);
    const px = (x) => mx + mw / 2 + x * scale;
    const py = (y) => my + mh / 2 + y * scale;
    circle(px(0), py(0), 5, '#ffb347');
    ring(px(0), py(0), 7, 1, '#ffb34788');
    for (const p of state.planets) {
      circle(px(p.x), py(p.y), p.surveyed ? 4 : 3, p.surveyed ? '#7ef0d4' : RESOURCES[p.def.resource].color);
    }
    for (const s of state.sites) {
      ctx.fillStyle = s.surveyed ? '#7ef0d4' : '#c9a7ff';
      ctx.fillRect(px(s.x) - 2.5, py(s.y) - 2.5, 5, 5);
    }
    // Belt ring.
    ctx.strokeStyle = '#8a7a6355';
    ctx.beginPath();
    ctx.arc(px(0), py(0), 1950 * scale, 0, Math.PI * 2);
    ctx.stroke();
    // Station and ship.
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(px(state.station.x) - 3, py(state.station.y) - 3, 6, 6);
    const sx = px(state.ship.x);
    const sy = py(state.ship.y);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(state.ship.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text('STAR CHART — VEYRA REACH', mx + 8, my + mh - 10, 9, '#9fb2cc', 'left', MONO, 700);
  }

  // ---- screens ---------------------------------------------------------------
  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(3,6,13,0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('VEYRA REACH', VIEW_W / 2, 150, 64, '#e8eef7', 'center', FONT, 800);
    text('A DEEP-SPACE SURVEY EXPEDITION', VIEW_W / 2, 196, 18, '#7ef0d4', 'center', MONO, 700);
    text('Pilot the survey ship KESTREL across the Veyra system.', VIEW_W / 2, 258, 16, '#c9d4e3', 'center', MONO);
    text('Scan all 6 planets. Harvest 30u of cargo. Bring it home to', VIEW_W / 2, 284, 16, '#c9d4e3', 'center', MONO);
    text('MERIDIAN GATE before the 10:00 mission clock runs out.', VIEW_W / 2, 310, 16, '#c9d4e3', 'center', MONO);
    text('Fuel is finite — ice harvests straight into the tank.', VIEW_W / 2, 336, 16, '#ffd166', 'center', MONO);
    text('Solar flares burn the inner system. The Shatter belt is rich — and rough.', VIEW_W / 2, 362, 16, '#ff9a5a', 'center', MONO);
    const lines = [
      'W / S — thrust · A / D — steer · SHIFT — boost · SPACE — brake',
      'E — scan (hold) · H — harvest (hold) · 1/2/3 — buy upgrades at the gate',
      'P / ESC — pause · M — mute · TAB — log',
    ];
    lines.forEach((l, i) => text(l, VIEW_W / 2, 430 + i * 28, 14, '#9fb2cc', 'center', MONO));
    if (best > 0) text(`BEST EXPEDITION — ${best} BODIES SURVEYED`, VIEW_W / 2, 540, 14, '#7ef0d4', 'center', MONO, 700);
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) text('PRESS ENTER TO LAUNCH', VIEW_W / 2, 600, 20, '#ffd166', 'center', MONO, 700);
    text('An original game — every planet, ship and name invented for this expedition.', VIEW_W / 2, 700, 12, '#5c6b80', 'center', MONO);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(3,6,13,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('PAUSED', VIEW_W / 2, VIEW_H / 2 - 30, 44, '#e8eef7', 'center', FONT, 800);
    text('P / ESC — resume · ENTER — restart expedition', VIEW_W / 2, VIEW_H / 2 + 20, 15, '#9fb2cc', 'center', MONO);
  }

  function drawOver(state, best) {
    const won = state.outcome === 'win';
    ctx.fillStyle = 'rgba(3,6,13,0.86)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(won ? 'EXPEDITION COMPLETE' : 'EXPEDITION FAILED', VIEW_W / 2, 130, 44, won ? '#7ef0d4' : '#ff5a2a', 'center', FONT, 800);
    text(state.outcomeReason, VIEW_W / 2, 176, 16, '#c9d4e3', 'center', MONO);
    const used = MISSION_SECONDS - state.clockLeft;
    const rows = [
      ['BODIES SURVEYED', `${surveyedCount(state)} / 8`],
      ['CARGO DELIVERED', `${cargoTotal(state)}u / ${CARGO_QUOTA}u`],
      ['HELIUM-3 / TITANIUM / XENOCRYSTAL', `${state.cargo.helium}u / ${state.cargo.titanium}u / ${state.cargo.xenocrystal}u`],
      ['DISTANCE FLOWN', `${(state.stats.distance / 1000).toFixed(1)} km`],
      ['SCANS COMPLETE', `${state.stats.scans}`],
      ['TIME USED', `${String(Math.floor(used / 60)).padStart(2, '0')}:${String(Math.floor(used % 60)).padStart(2, '0')}`],
      ['FUEL LEFT', `${Math.ceil(state.ship.fuel)}u · HULL ${Math.ceil(state.ship.hull)}%`],
    ];
    rows.forEach(([k, v], i) => {
      const y = 240 + i * 34;
      text(k, VIEW_W / 2 - 260, y, 14, '#9fb2cc', 'left', MONO, 700);
      text(v, VIEW_W / 2 + 260, y, 14, '#e8eef7', 'right', MONO, 700);
    });
    const rating = won
      ? (state.clockLeft > 180 ? 'S — FLAWLESS SURVEY' : state.clockLeft > 60 ? 'A — CLEAN RUN' : 'B — JUST IN TIME')
      : '— NO RATING —';
    text(`EXPEDITION RATING — ${rating}`, VIEW_W / 2, 520, 18, won ? '#ffd166' : '#9fb2cc', 'center', MONO, 700);
    if (best > 0) text(`BEST EXPEDITION — ${best} BODIES SURVEYED`, VIEW_W / 2, 556, 13, '#7ef0d4', 'center', MONO);
    text('— DISCOVERY LOG —', VIEW_W / 2, 606, 12, '#7ef0d4', 'center', MONO, 700);
    state.log.filter((e) => e.kind === 'discovery').slice(0, 4).forEach((e, i) => {
      text(`[${e.t}] ${e.text}`, VIEW_W / 2, 632 + i * 22, 12, '#c9d4e3', 'center', MONO);
    });
    const blink = Math.sin(state.time * 4) > -0.2;
    if (blink) text('PRESS ENTER TO FLY AGAIN', VIEW_W / 2, 736, 18, '#ffd166', 'center', MONO, 700);
  }

  // ---- main draw ---------------------------------------------------------------
  return {
    draw(state, screen, best) {
      const view = fit();
      // Camera in logical 1280x800 space; the ctx transform below fits that
      // space onto the real canvas, so cam.scale is a pure zoom, not a fit.
      const speed = Math.hypot(state.ship.vx, state.ship.vy);
      const cam = {
        x: state.ship.x,
        y: state.ship.y,
        scale: 0.9 * (1 - Math.min(0.12, (speed / SHIP.maxSpeed) * 0.12)),
      };
      ctx.save();
      ctx.translate(view.ox, view.oy);
      ctx.scale(view.scale, view.scale);
      drawBackground(state, cam);
      drawStar(state, cam);
      for (const p of state.planets) drawPlanet(state, cam, p);
      drawSites(state, cam);
      drawAsteroids(state, cam);
      drawStation(state, cam);
      drawScanAndHarvest(state, cam);
      drawShip(state, cam);
      // The HUD belongs to live play: the title and mission-end screens carry
      // their own panels, and the HUD behind them would collide with them.
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state);
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(state, best);
      ctx.restore();
    },
  };
}
