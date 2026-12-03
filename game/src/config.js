// Every tuning number, colour, track and rival in one place. LANTERN RUN is a top-down
// night-market street-circuit racer: the whole 1280x480 circuit is visible at once, so one
// screenshot always shows the track, every cart, the lap counter, the speed and the finish
// line. The city is Kota Lentera; every race is 3 laps, 8 carts, lantern boost on the line.
export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in every race (championship, single race and time trial alike). */
export const LAPS = 3;
/** Carts on the grid: the player plus seven named rivals. */
export const RACERS = 8;
/** Championship points for places 1-8. */
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

export const CAR = {
  length: 34,
  width: 20,
  /** World units per second at full throttle on dry asphalt. */
  topSpeed: 300,
  accel: 260,
  brake: 480,
  reverseMax: 110,
  /** Radians per second of steering at full lock and full speed. */
  turnRate: 3.0,
  /** How fast sideways slide dies out: high grip on dry asphalt, low while drifting. */
  grip: 8.0,
  driftGrip: 2.1,
  /** Extra drag while the handbrake is held: a drift scrubs speed but charges the lantern. */
  driftDrag: 0.55,
  /** Off the asphalt (market floor, grass): heavy drag and a lower top speed. */
  offTrackDrag: 1.8,
  offTrackTop: 0.55,
  /** Collision circle radius, used cart to cart. */
  radius: 15,
};

/** The lantern economy: pickups on the racing line, drift and slipstream charge it, boost spends it. */
export const LANTERN = {
  /** Charge (0-100) a paper lantern on the line is worth. */
  pickup: 25,
  /** Charge per second while drifting on wet asphalt. */
  driftPerSec: 26,
  /** Charge per second while slipstreaming a cart ahead. */
  draftPerSec: 30,
  /** Charge spent per second of boost. */
  boostDrain: 34,
  /** Boost only starts with at least this much charge. */
  boostMin: 20,
  /** Top-speed multiplier while boosting. */
  boostMult: 1.38,
  /** Pickups respawn this many seconds after being taken. */
  respawnSec: 9,
};

/** Rain 0 (dry) to 3 (monsoon): grip, puddles and spray all scale with it. */
export const RAIN = [
  { grip: 1.0, puddles: 2, drops: 0, label: 'DRY' },
  { grip: 0.96, puddles: 5, drops: 70, label: 'DRIZZLE' },
  { grip: 0.92, puddles: 9, drops: 150, label: 'RAIN' },
  { grip: 0.87, puddles: 14, drops: 260, label: 'MONSOON' },
];

/**
 * The five championship circuits of Kota Lentera. Control points are a closed loop through the
 * 1280x480 field; the spline builder turns them into a smooth centreline. `rain` is the weather,
 * `width` the asphalt half-width in world units, `surface` the off-track story.
 */
export const TRACKS = [
  {
    id: 'pasar-malam', name: 'Pasar Malam', sub: 'Night Market Circuit', seed: 101,
    rain: 1, width: 96, surface: 'market floor',
    blurb: 'Stalls and lantern strings line every straight; the chicane by the satay smoke bites.',
    points: [
      [190, 110], [430, 78], [700, 88], [960, 108], [1130, 170], [1100, 330],
      [900, 398], [650, 382], [540, 300], [390, 398], [180, 382], [128, 240],
    ],
  },
  {
    id: 'monsoon-pass', name: 'Monsoon Pass', sub: 'Mountain Hairpins', seed: 202,
    rain: 3, width: 84, surface: 'wet mountain road',
    blurb: 'Four hairpins in the rain, one long climb, and puddles deep enough to drown a boost.',
    points: [
      [150, 108], [350, 76], [560, 108], [760, 76], [1000, 118], [1140, 215],
      [1080, 358], [880, 400], [700, 338], [560, 418], [340, 398], [160, 358], [112, 238],
    ],
  },
  {
    id: 'harbour-docks', name: 'Harbour Docks', sub: 'Container Straight', seed: 303,
    rain: 0, width: 100, surface: 'concrete quay',
    blurb: 'Two flat-out straights past the cranes, ninety-degree corners, nowhere to hide.',
    points: [
      [150, 100], [640, 78], [1130, 100], [1150, 205], [900, 212], [880, 360],
      [640, 382], [390, 360], [368, 212], [150, 205],
    ],
  },
  {
    id: 'rice-terrace', name: 'Rice Terrace', sub: 'Flowing S-Curves', seed: 404,
    rain: 2, width: 104, surface: 'terrace road',
    blurb: 'One long ribbon of S-curves through the paddies; carry speed and the lap is yours.',
    points: [
      [150, 240], [280, 110], [480, 130], [650, 180], [830, 110], [1020, 150],
      [1150, 240], [1000, 350], [800, 380], [620, 310], [430, 380], [230, 350],
    ],
  },
  {
    id: 'old-town', name: 'Old Town', sub: 'Tight Lantern Alleys', seed: 505,
    rain: 1, width: 88, surface: 'cobbles',
    blurb: 'Narrow cobbled alleys, a square with a fountain to thread, and no runoff anywhere.',
    points: [
      [200, 118], [500, 88], [800, 118], [1100, 108], [1150, 238], [900, 300],
      [700, 218], [520, 318], [300, 278], [140, 358], [120, 218],
    ],
  },
];

/** The seven rivals: name, cart colour, number, skill (fraction of the player's top speed) and nerve. */
export const RIVALS = [
  { name: 'Mira', color: '#e5488f', number: 3, skill: 0.985, nerve: 0.9 },
  { name: 'Bimo', color: '#ff7a1a', number: 11, skill: 0.96, nerve: 0.8 },
  { name: 'Sari', color: '#ffd23e', number: 5, skill: 0.94, nerve: 0.75 },
  { name: 'Dedi', color: '#3ddc84', number: 27, skill: 0.915, nerve: 0.7 },
  { name: 'Laras', color: '#9b7bff', number: 8, skill: 0.89, nerve: 0.65 },
  { name: 'Agus', color: '#4aa8ff', number: 42, skill: 0.865, nerve: 0.6 },
  { name: 'Nina', color: '#ff8fb3', number: 19, skill: 0.84, nerve: 0.55 },
];

/** The player's cart: teal, number 7, named for the lantern it carries. */
export const PLAYER = { name: 'Rendy', color: '#2dd4bf', number: 7, cart: 'Lentera-7' };

export const PALETTE = {
  backdrop: '#0a0e14',
  ground: '#101820',
  asphalt: '#2b2f3a',
  asphaltEdge: '#3a4152',
  centreLine: '#d8c26a',
  curbA: '#e8e4da',
  curbB: '#c0392b',
  stallRoof: ['#c0392b', '#d35400', '#7d3c98', '#196f5d', '#b9770e'],
  building: '#1c2431',
  windowLit: '#ffcf6e',
  tree: '#1e4d2b',
  puddle: '#3d6a8a',
  text: '#f5f1e6',
  muted: '#9aa3b2',
  accent: '#ffc857',
  teal: '#2dd4bf',
  panel: '#171e29',
  panelEdge: '#2c3646',
  red: '#ff5a4e',
  green: '#3ddc84',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where best laps and the championship are kept between visits (this browser only). */
export const BEST_KEY = 'lantern-run.best';
export const GHOST_KEY = 'lantern-run.ghost.';
export const CHAMP_KEY = 'lantern-run.champ';
