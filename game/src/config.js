// Tuning, names and definitions for VEYRA REACH. Everything invented: invented
// star, planets, ship, station and resources. No real places, no licensed ships.
export const STEP = 1 / 60;
export const WORLD_RADIUS = 3800;
export const STAR_RADIUS = 230;
export const MISSION_SECONDS = 600; // 10:00 on the mission clock
export const CARGO_QUOTA = 30; // resource units to collect before returning
export const VIEW_W = 1280;
export const VIEW_H = 800;

// ---- the ship -------------------------------------------------------------
export const SHIP = {
  radius: 16,
  turnRate: 3.4, // rad per second
  thrust: 170, // acceleration units/s^2
  boostMult: 1.9,
  drag: 0.14, // velocity damping per second
  maxSpeed: 540,
  brake: 260, // braking deceleration
  fuelMax: 100,
  fuelThrust: 2.4, // fuel per second at full thrust
  fuelBoost: 5.2,
  fuelBrake: 0.4,
  hullMax: 100,
};

// ---- scanning and harvesting ----------------------------------------------
export const SCAN = {
  range: 430,
  seconds: 2.0,
  rangeUpgraded: 660,
  secondsUpgraded: 1.2,
};
export const HARVEST = {
  reach: 70, // beyond the body's radius
  secondsPerUnit: 0.4,
  iceFuelPerUnit: 7, // ice harvested straight into the fuel tank
};
export const STATION = {
  dockRadius: 110, // beyond the station radius
  dockSpeed: 70, // must be slower than this to dock
  refuelPerSecond: 22,
  repairPerSecond: 3,
};

// ---- resources ------------------------------------------------------------
export const RESOURCES = {
  helium: { name: 'Helium-3', short: 'He-3', color: '#ffd166', unit: 'u' },
  titanium: { name: 'Titanium', short: 'Ti', color: '#c9d4e3', unit: 'u' },
  xenocrystal: { name: 'Xenocrystal', short: 'Xe', color: '#7ef0d4', unit: 'u' },
  ice: { name: 'Glacial Ice', short: 'Ice', color: '#9fd8ff', unit: 'u' },
};

// ---- the star system (orbits jittered by the seed; names and roles fixed) --
export const PLANETS = [
  {
    id: 'tarnis', name: 'TARNIS', kind: 'gas', resource: 'helium', yield: 14,
    radius: 150, orbit: 1050, angle: 0.6,
    colors: ['#e8a04c', '#c97e35', '#f2c078', '#a85f28'],
    blurb: 'Ringed gas giant. He-3 scoops read rich in the upper bands.',
  },
  {
    id: 'keth', name: 'KETH', kind: 'desert', resource: 'titanium', yield: 12,
    radius: 92, orbit: 1650, angle: 2.4,
    colors: ['#c96f3f', '#a8542c', '#e08a52', '#7e3f20'],
    blurb: 'Dust-red desert world. Titanium veins show in the canyon cuts.',
  },
  {
    id: 'sable', name: 'SABLE', kind: 'ice', resource: 'xenocrystal', yield: 12,
    radius: 78, orbit: 2250, angle: 4.1,
    colors: ['#bfe3f2', '#8ec6e8', '#dff2fb', '#6fa8cc'],
    blurb: 'Ice moon. Xenocrystal seams glow faint blue under the frost.',
  },
  {
    id: 'pyrrhos', name: 'PYRRHOS', kind: 'lava', resource: 'titanium', yield: 12,
    radius: 84, orbit: 2750, angle: 5.5,
    colors: ['#d84a2a', '#8f2413', '#f28a3c', '#5c1508'],
    blurb: 'Volcanic world. Fresh flows keep the titanium exposed.',
  },
  {
    id: 'nereid', name: 'NEREID', kind: 'ocean', resource: 'ice', yield: 14,
    radius: 104, orbit: 3250, angle: 1.5,
    colors: ['#2f7fb8', '#1d5a8a', '#5aa8d8', '#123f63'],
    blurb: 'Deep blue ocean world. Surface ice harvests straight to fuel.',
  },
  {
    id: 'veyra-minor', name: 'VEYRA MINOR', kind: 'rock', resource: 'xenocrystal', yield: 12,
    radius: 66, orbit: 2950, angle: 3.3,
    colors: ['#9a8f80', '#6f6455', '#b8ab98', '#4c443a'],
    blurb: 'Barren rock. Xenocrystal pockets hide in the crater floors.',
  },
];

// Sites worth reaching that are not planets: a wreck, an anomaly, a belt.
export const SITES = [
  {
    id: 'halcyon', name: 'SS HALCYON WRECK', kind: 'wreck', radius: 46,
    orbit: 1350, angle: 3.9,
    blurb: 'Derelict survey ship, adrift since the first expedition. Her cargo hold is intact.',
    salvage: 6, // titanium units recovered on first scan
  },
  {
    id: 'whisper', name: 'THE WHISPER', kind: 'anomaly', radius: 60,
    orbit: 2500, angle: 0.2,
    blurb: 'A signal that answers back a half-second late. No source found. Logged.',
    salvage: 0,
  },
];

// The asteroid belt: a ring of drifting rocks, rich in titanium, hard on hulls.
export const BELT = { orbit: 1950, width: 260, count: 46, titaniumYield: 10 };

export const UPGRADES = [
  {
    id: 'tanks', key: '1', name: 'EXTENDED TANKS', cost: { titanium: 6 },
    desc: '+60 max fuel',
  },
  {
    id: 'scanner', key: '2', name: 'LONG-RANGE SCANNER', cost: { helium: 6 },
    desc: 'Scan range 430 -> 660, scan 2.0s -> 1.2s',
  },
  {
    id: 'thrusters', key: '3', name: 'EFFICIENT THRUSTERS', cost: { xenocrystal: 6 },
    desc: 'Fuel burn x0.6',
  },
];

// Flavour lines the log uses when a body is surveyed.
export const SURVEY_LINES = {
  tarnis: 'Bands sampled. He-3 concentration 4.1x the Reach average.',
  keth: 'Canyon scans complete. Veins mapped, dust storm tracked.',
  sable: 'Seams located under the frost. Crystals sing on the scanner.',
  pyrrhos: 'Heat shielding held. Flows mapped between eruptions.',
  nereid: 'Ice cores clean. Fuel-grade water, ready to refine.',
  'veyra-minor': 'Crater floors swept. Pockets marked for harvest.',
  halcyon: 'Hold opened. Her manifest matches the cargo we carry home.',
  whisper: 'Signal logged and flagged. It answered again. We leave it be.',
};

export const BEST_KEY = 'veyra-reach-best';
