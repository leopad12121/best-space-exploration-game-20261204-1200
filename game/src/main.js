// Boot and the one loop for VEYRA REACH: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there. The
// game moves between title, play, paused and mission-over screens.
// ?seed=N fixes the star system. ?shot=cover|scan|belt|complete (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, stepWorld } from './world.js';
import {
  EVENT_DISCOVERY, EVENT_DAMAGE, EVENT_WIN, EVENT_LOSE, EVENT_SCAN_DONE,
  EVENT_HARVEST, EVENT_DOCK, EVENT_FLARE_WARN, EVENT_UPGRADE,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE, ACTION_LOG,
  ACTION_BUY_1, ACTION_BUY_2, ACTION_BUY_3, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed)() * 4294967296 | 0);
// Debug handle for play-testing (read-only state inspection from a console).
window.__veyra = world;
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let logOpen = false;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.confirm();
    announce('Expedition launched. Survey all 6 planets, collect 30 units of cargo, return to Meridian Gate.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const surveyed = world.state.planets.filter((p) => p.surveyed).length
      + world.state.sites.filter((s) => s.surveyed).length;
    if (surveyed > best) {
      best = surveyed;
      saveBest(best);
    }
    if (world.state.outcome === 'win') audio.win();
    else audio.alarm();
    announce(world.state.outcomeReason);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Expedition resumed.');
    }
    if (actions & ACTION_LOG && screen === SCREEN_PLAY) {
      logOpen = !logOpen;
      announce(logOpen ? 'Log open.' : 'Log closed.');
    }
    if (screen === SCREEN_PLAY && world.state.docked) {
      if (actions & ACTION_BUY_1) buy('1');
      else if (actions & ACTION_BUY_2) buy('2');
      else if (actions & ACTION_BUY_3) buy('3');
    }
  }

  function buy(key) {
    // The purchase itself runs through the world's step input next frame;
    // stash the key so step() hands it to the world exactly once.
    pendingBuy = key;
  }
  let pendingBuy = null;

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title holds the world still: the mission clock must not run
      // before the expedition launches.
      return;
    }
    const base = input.read();
    base.buy = pendingBuy;
    pendingBuy = null;
    const events = stepWorld(world, base, STEP);
    if (events & EVENT_SCAN_DONE) audio.discovery();
    else if (events & EVENT_HARVEST) audio.harvest();
    else if (events & EVENT_DAMAGE) audio.damage();
    else if (events & EVENT_DOCK) audio.confirm();
    else if (events & EVENT_FLARE_WARN) audio.alarm();
    else if (events & EVENT_UPGRADE) audio.confirm();
    audio.setThrust(world.state.ship.thrusting ? (world.state.ship.boosting ? 1 : 0.6) : 0);
    if (events & EVENT_WIN || events & EVENT_LOSE) endGame();
    else if (events & EVENT_DISCOVERY) announce('New discovery logged.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Clicking the canvas also launches, so the game is playable by mouse too.
  canvas.addEventListener('mousedown', () => {
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
  });
  frame(performance.now());
}

if (shot) runShot(shot);
else runGame();
