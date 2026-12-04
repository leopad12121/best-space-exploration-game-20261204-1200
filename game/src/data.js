// Content and tuning for VEYRA REACH. Every star, planet, ship, station and
// resource in this file is invented for this game. Nothing here is a real
// place, a licensed ship, or a name borrowed from another game.

// Canvas the game draws into.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;

// Mission rules.
export const MISSION_TIME = 600; // seconds on the mission clock (10:00)
export const CARGO_GOAL = 30; // resource units to bring home
export const WORLD_EDGE = 3800; // how far the ship may fly from the star
export const STAR_SIZE = 230; // radius of the star Veyra

// The ship KESTREL.
export const SHIP = {
  size: 15, // collision radius
  steer: 3.6, // radians per second
  accel: 175, // thrust acceleration
  boost: 1.9, // thrust multiplier while boosting
  drag: 0.12, // velocity damping per second
  topSpeed: 560,
  brakeForce: 280,
  fuelCap: 100,
  burnThrust: 2.4, // fuel per second at full thrust
  burnBoost: 5.4,
  burnBrake: 0.4,
  hullCap: 100,
};

// Scanning a body: hold E inside range until the ring closes.
export const SCAN = {
  reach: 440,
  reachUpgraded: 680,
  time: 2.0,
  timeUpgraded: 1.2,
};

// Harvesting a surveyed body: hold H close to it.
export const HARVEST = {
  standoff: 72, // harvestable within body radius + this
  perUnit: 0.4, // seconds of holding per resource unit
  iceToFuel: 7, // each ice unit refines into this much fuel
};

// MERIDIAN GATE, the home station.
export const GATE = {
  size: 52,
  dockReach: 120, // dockable within station radius + this
  dockSpeed: 75, // must be drifting slower than this to dock
  refuelRate: 24, // fuel per second while docked
  repairRate: 3, // hull per second while docked
  cooldown: 2.5, // seconds after undocking before docking again
};

// What each resource is, for the HUD and the log.
export const RESOURCES = {
  helium: { label: 'Helium-3', tag: 'He-3', colour: '#ffd166' },
  titanium: { label: 'Titanium', tag: 'Ti', colour: '#ccd6e4' },
  xenocrystal: { label: 'Xenocrystal', tag: 'Xe', colour: '#7ef0d4' },
  ice: { label: 'Glacial Ice', tag: 'Ice', colour: '#9fd8ff' },
};

// The six planets of the Veyra system. Orbits are jittered by the seed;
// names, roles and palettes are fixed. `stock` is how many units the body
// yields before it runs dry.
export const PLANETS = [
  {
    id: 'tarnis', name: 'TARNIS', kind: 'gas giant', resource: 'helium',
    stock: 14, radius: 150, orbit: 1050, angle: 0.6,
    palette: ['#e8a04c', '#c97e35', '#f2c078', '#a85f28'],
    note: 'Ringed gas giant. Helium-3 reads rich in the upper bands.',
  },
  {
    id: 'keth', name: 'KETH', kind: 'desert', resource: 'titanium',
    stock: 12, radius: 92, orbit: 1650, angle: 2.4,
    palette: ['#c96f3f', '#a8542c', '#e08a52', '#7e3f20'],
    note: 'Dust-red desert world. Titanium veins cut through the canyons.',
  },
  {
    id: 'sable', name: 'SABLE', kind: 'ice moon', resource: 'xenocrystal',
    stock: 12, radius: 78, orbit: 2250, angle: 4.1,
    palette: ['#bfe3f2', '#8ec6e8', '#dff2fb', '#6fa8cc'],
    note: 'Ice moon. Xenocrystal seams glow blue beneath the frost.',
  },
  {
    id: 'pyrrhos', name: 'PYRRHOS', kind: 'volcanic', resource: 'titanium',
    stock: 12, radius: 84, orbit: 2750, angle: 5.5,
    palette: ['#d84a2a', '#8f2413', '#f28a3c', '#5c1508'],
    note: 'Volcanic world. Fresh lava keeps the titanium exposed.',
  },
  {
    id: 'nereid', name: 'NEREID', kind: 'ocean', resource: 'ice',
    stock: 14, radius: 104, orbit: 3250, angle: 1.5,
    palette: ['#2f7fb8', '#1d5a8a', '#5aa8d8', '#123f63'],
    note: 'Deep blue ocean world. Surface ice refines straight to fuel.',
  },
  {
    id: 'veyra-minor', name: 'VEYRA MINOR', kind: 'barren rock',
    resource: 'xenocrystal', stock: 12, radius: 66, orbit: 2950, angle: 3.3,
    palette: ['#9a8f80', '#6f6455', '#b8ab98', '#4c443a'],
    note: 'Barren rock. Xenocrystal pockets hide in the crater floors.',
  },
];

// Places that are not planets but are still worth reaching.
export const SITES = [
  {
    id: 'halcyon', name: 'SS HALCYON WRECK', kind: 'wreck', radius: 46,
    orbit: 1350, angle: 3.9,
    note: 'Derelict survey ship, adrift since the first expedition. Her hold is intact.',
    salvage: 6, // titanium units found when the wreck is surveyed
  },
  {
    id: 'whisper', name: 'THE WHISPER', kind: 'anomaly', radius: 60,
    orbit: 2500, angle: 0.2,
    note: 'A signal that answers back half a second late. No source found. Logged.',
    salvage: 0,
  },
];

// The Shatter belt: a ring of drifting rocks between Keth and Sable.
export const BELT = {
  orbit: 1950, width: 260, rocks: 46, stock: 10,
};

// Solar flares: on a schedule, the inner system burns.
export const FLARE = {
  period: 75, // seconds between flare warnings
  warn: 5, // seconds of warning before the burn starts
  burn: 8, // seconds the burn lasts
  inner: 1400, // radius from the star that burns
  damage: 9, // hull lost per second inside the burn zone
};

// Upgrades sold at the gate, paid for in cargo.
export const UPGRADES = [
  {
    id: 'tanks', key: '1', name: 'EXTENDED TANKS', cost: { titanium: 6 },
    text: '+60 max fuel',
  },
  {
    id: 'scanner', key: '2', name: 'LONG-RANGE SCANNER',
    cost: { helium: 6 },
    text: 'Scan reach 440 -> 680, scan time 2.0s -> 1.2s',
  },
  {
    id: 'thrusters', key: '3', name: 'EFFICIENT THRUSTERS',
    cost: { xenocrystal: 6 },
    text: 'Fuel burn x0.6',
  },
];

// Log lines written when a body is surveyed.
export const SURVEY_NOTES = {
  tarnis: 'Bands sampled. Helium-3 runs 4.1x the Reach average.',
  keth: 'Canyon scans done. Veins mapped, dust storm tracked.',
  sable: 'Seams found under the frost. The crystals sing on the scanner.',
  pyrrhos: 'Heat shielding held. Flows mapped between eruptions.',
  nereid: 'Ice cores clean. Fuel-grade water, ready to refine.',
  'veyra-minor': 'Crater floors swept. Pockets marked for harvest.',
  halcyon: 'Hold opened. Her manifest matches the cargo we carry home.',
  whisper: 'Signal logged and flagged. It answered again. We leave it be.',
};

// Local best result, kept in the browser only.
export const BEST_STORAGE_KEY = 'veyra-reach-best';
