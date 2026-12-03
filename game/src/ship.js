// The survey ship: thrust, drift, braking and fuel. Pure logic, no DOM: the
// world owns the ship state and calls updateShip every fixed step.
// Input shape: { thrust: -1|0|1, turn: -1|0|1, boost: bool, brake: bool }
import { SHIP, STAR_RADIUS } from './config.js';

/** Fresh ship state, parked beside Meridian Gate station. */
export function createShip(x, y, heading) {
  return {
    x, y, vx: 0, vy: 0, heading,
    fuel: SHIP.fuelMax,
    fuelMax: SHIP.fuelMax,
    hull: SHIP.hullMax,
    thrusting: false,
    boosting: false,
    braking: false,
    // Star gravity pulls weakly when close to the star; set by the world.
    gravityX: 0, gravityY: 0,
  };
}

/**
 * One fixed step of ship flight. Returns nothing; mutates `ship`.
 * `fuelBurn` is a multiplier (1 normally, 0.6 with efficient thrusters).
 * `canThrust` is false when docked.
 */
export function updateShip(ship, input, dt, fuelBurn, canThrust) {
  ship.thrusting = false;
  ship.boosting = false;
  ship.braking = false;
  if (!canThrust) return;

  // Steering: turn first, then thrust along the new heading.
  ship.heading += input.turn * SHIP.turnRate * dt;

  const outOfFuel = ship.fuel <= 0;
  if (input.thrust !== 0 && !outOfFuel) {
    const boost = input.boost && input.thrust > 0;
    const accel = SHIP.thrust * (boost ? SHIP.boostMult : 1) * input.thrust;
    ship.vx += Math.cos(ship.heading) * accel * dt;
    ship.vy += Math.sin(ship.heading) * accel * dt;
    const burn = (boost ? SHIP.fuelBoost : SHIP.fuelThrust) * fuelBurn * dt;
    ship.fuel = Math.max(0, ship.fuel - burn);
    ship.thrusting = true;
    ship.boosting = boost;
  }
  if (input.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 0) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBrake * fuelBurn * dt);
      ship.braking = true;
    }
  }

  // Star gravity: a gentle pull inside twice the star radius.
  ship.vx += ship.gravityX * dt;
  ship.vy += ship.gravityY * dt;

  // Drag keeps speeds sane and makes drift readable, never a full stop.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
}

/** Distance from the ship's centre to the star's surface; negative is inside. */
export function starDistance(ship) {
  return Math.hypot(ship.x, ship.y) - STAR_RADIUS;
}

/** Gravity acceleration the star applies at the ship's position (0 far away). */
export function starGravity(ship) {
  const d = Math.hypot(ship.x, ship.y);
  if (d < 1 || d > STAR_RADIUS * 3) return { x: 0, y: 0 };
  const pull = 26000 / (d * d) * 60; // tuned so close passes bend the course
  const capped = Math.min(pull, 90);
  return { x: (-ship.x / d) * capped, y: (-ship.y / d) * capped };
}
