// The survey ship KESTREL: position, velocity, fuel and hull, and the
// inertial flight model. Steering turns the nose; thrust pushes along it;
// everything drifts. Fuel only burns while thrusting, boosting or braking.
import { SHIP } from './data.js';

export function createShip(x, y, angle) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    fuel: SHIP.fuelCap,
    fuelCap: SHIP.fuelCap,
    hull: SHIP.hullCap,
    thrusting: false,
    boosting: false,
    braking: false,
  };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

// One physics step. `keys` is the live key set; `thrustEfficient` halves
// the fuel burn when the efficient-thrusters upgrade is fitted.
export function stepShip(ship, keys, dt, thrustEfficient) {
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const thrust = keys.has('KeyW') || keys.has('ArrowUp');
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const brake = keys.has('Space');

  if (left) ship.angle -= SHIP.steer * dt;
  if (right) ship.angle += SHIP.steer * dt;

  ship.thrusting = false;
  ship.boosting = false;
  ship.braking = false;
  const burnScale = thrustEfficient ? 0.6 : 1;

  if (thrust && ship.fuel > 0) {
    const power = SHIP.accel * (boost ? SHIP.boost : 1);
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
    ship.fuel -= (boost ? SHIP.burnBoost : SHIP.burnThrust) * burnScale * dt;
    ship.thrusting = true;
    ship.boosting = boost;
  }
  if (brake && shipSpeed(ship) > 1) {
    const speed = shipSpeed(ship);
    const cut = Math.min(speed, SHIP.brakeForce * dt);
    ship.vx -= (ship.vx / speed) * cut;
    ship.vy -= (ship.vy / speed) * cut;
    ship.fuel -= SHIP.burnBrake * burnScale * dt;
    ship.braking = true;
  }

  // Drag and the speed cap.
  const damp = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = shipSpeed(ship);
  if (speed > SHIP.topSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.topSpeed;
    ship.vy = (ship.vy / speed) * SHIP.topSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.fuel < 0) ship.fuel = 0;
  if (ship.fuel > ship.fuelCap) ship.fuel = ship.fuelCap;
}

// Push the ship off a solid body it has run into. Returns true on a hit.
export function collideCircle(ship, cx, cy, radius, damage) {
  const dx = ship.x - cx;
  const dy = ship.y - cy;
  const d = Math.hypot(dx, dy);
  const min = radius + SHIP.size;
  if (d >= min || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  ship.x = cx + nx * min;
  ship.y = cy + ny * min;
  // Bounce off, losing some speed into the impact.
  const into = ship.vx * nx + ship.vy * ny;
  if (into < 0) {
    ship.vx -= 1.6 * into * nx;
    ship.vy -= 1.6 * into * ny;
  }
  ship.hull = Math.max(0, ship.hull - damage);
  return true;
}

// Soft push away from the star's surface (the star burns, it does not
// bounce): damage is applied by the caller.
export function distanceTo(ship, x, y) {
  return Math.hypot(ship.x - x, ship.y - y);
}
