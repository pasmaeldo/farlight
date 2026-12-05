// FARLIGHT — Last Survey of the Ember Star
// config.js — the single source of truth: palette, the system layout, tuning.
// Art bible (from the visual playbook): one light source (the dying star,
// warm orange-red), low-key dramatic mood, one accent hue (ember orange)
// reserved for the star, the flare and the objective. 12 colors total.

export const PALETTE = {
  space: '#0a0e1a',
  spaceDeep: '#05070f',
  cream: '#f4ecdf',
  creamDim: '#c9c2b2',
  ember: '#ff5a2a',
  amber: '#ffb347',
  ice: '#7fc4e8',
  teal: '#39d0c4',
  warning: '#e33f2f',
  hull: '#2a2f3a',
  hullLight: '#4a5160',
  gold: '#e8b64c',
};

// Mission: 12 minutes of game time before the flare sterilises the system.
export const MISSION_SECONDS = 720;
export const FLARE_START_RADIUS = 260;
export const FLARE_END_RADIUS = 4200;

// Ship tuning — Newtonian drift with a light hand so routes stay controllable.
export const SHIP = {
  thrustAccel: 26,
  boostMultiplier: 2.2,
  drag: 0.12,
  maxSpeed: 110,
  fuelMax: 100,
  fuelThrustPerSec: 0.9,
  fuelBoostPerSec: 2.6,
  fuelScanPerSec: 0.5,
  hullMax: 100,
  collisionDamage: 10,
  collisionCooldownSec: 1.0,
  flareDamagePerSec: 3,
  scanRange: 260,
  scanSeconds: 2.5,
  interactRange: 200,
  mineRatePerSec: 8,
  mineRockYield: 25,
  dockRange: 160,
};

// The system. Angles are degrees around the star; orbits are in world units.
// Every world is original: names, colours and stories invented for this game.
export const PLANETS = [
  {
    id: 'haldane', name: 'HALDANE', kind: 'moon', orbit: 500, radius: 42,
    angle: 40, speed: 0.011, color: '#9a9aa2', texture: 'craters',
    blurb: 'Dead moon. Dark side hides anomaly 1.',
    data: 60, hasSite: false, anomaly: true,
  },
  {
    id: 'vesk', name: 'VESK', kind: 'desert', orbit: 850, radius: 68,
    angle: 190, speed: 0.008, color: '#c98a4b', texture: 'desert',
    blurb: 'Ashen flats. Beacon buried in the dunes.',
    data: 60, hasSite: true, siteName: 'Ashen Flats', anomaly: false,
  },
  {
    id: 'thalassa', name: 'THALASSA', kind: 'ocean', orbit: 1250, radius: 74,
    angle: 320, speed: 0.006, color: '#2e6f8e', texture: 'ocean',
    blurb: 'Shallow seas. Tide pools hold a beacon.',
    data: 60, hasSite: true, siteName: 'Tide Pools', anomaly: false,
  },
  {
    id: 'korvac', name: 'KORVAC', kind: 'volcanic', orbit: 1750, radius: 58,
    angle: 95, speed: 0.0045, color: '#5a2320', texture: 'volcanic',
    blurb: 'Lava cracks glow. Too hot to land.',
    data: 60, hasSite: false, anomaly: false,
  },
  {
    id: 'meridian', name: 'MERIDIAN', kind: 'gas', orbit: 2400, radius: 150,
    angle: 250, speed: 0.003, color: '#d8b98a', texture: 'bands',
    blurb: 'Banded giant. Its rings hum the anomaly.',
    data: 60, hasSite: false, anomaly: true, rings: true,
  },
  {
    id: 'ilya', name: 'ILYA', kind: 'ice', orbit: 3100, radius: 60,
    angle: 15, speed: 0.0022, color: '#bcd8e8', texture: 'ice',
    blurb: 'Last cold world before the dark.',
    data: 60, hasSite: false, anomaly: false,
  },
];

// The Ark — home station, ring 700 out, where data is banked and fuel refilled.
export const ARK = { orbit: 700, angle: 140, radius: 26 };

// The asteroid belt, between Korvac and Meridian: fuel, and the third anomaly.
export const BELT = { inner: 2000, outer: 2220, count: 340, anomalyAngle: 285 };

// The First Signal — a derelict alien ring far beyond Ilya. It stays hidden
// (a faint shimmer only) until all three anomalies are triangulated.
export const FIRST_SIGNAL = { orbit: 3650, angle: 205, radius: 90 };

// Landing sites: the two worlds you can touch down on.
export const SITES = {
  vesk: { artifact: 'Vesk Beacon', artifactData: 150 },
  thalassa: { artifact: 'Tide Beacon', artifactData: 150 },
};

export const WIN_BANKED_DATA = 1000;
export const ANOMALY_SCANS_NEEDED = 3; // triangulation points per anomaly
export const ANOMALY_DATA = 80;

// HUD copy — the fiction, in the player's own words.
export const STORY = {
  title: 'FARLIGHT',
  subtitle: 'Last Survey of the Ember Star',
  brief: 'Ember is dying. In 12 minutes its final flare burns this system clean. '
    + 'You fly the survey skiff KESTREL — the last ship out here. Triangulate the '
    + 'First Signal, bank 1000 survey data at the Ark, and get home before the light takes you.',
  win: 'SURVEY COMPLETE — THE SIGNAL LIVES',
  loseHull: 'KESTREL LOST — HULL BREACH',
  loseFlare: 'KESTREL LOST — TAKEN BY THE FLARE',
};
