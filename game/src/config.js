// VOID HARVEST — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 16,
  /** Thrust acceleration, px/s^2. */
  thrust: 1500,
  /** Top speed without dashing, px/s. */
  maxSpeed: 430,
  /** Velocity damping, per second. */
  drag: 2.4,
  /** Seconds of invulnerability after a hit. */
  hitInvulnerable: 2.0,
};

export const DASH = {
  /** Dash speed, px/s, while dashing. */
  speed: 980,
  /** How long a dash lasts, in seconds. */
  time: 0.18,
  /** Cooldown after a dash, in seconds. */
  cooldown: 2.5,
  /** Invulnerability granted by the dash itself, in seconds. */
  invulnerable: 0.35,
};

export const BULLET = {
  radius: 4,
  speed: 760,
  /** Seconds between shots while firing. */
  interval: 0.16,
  /** Seconds a bullet lives before it fades. */
  life: 0.9,
};

export const ROCK = {
  /** Big rock radius range. */
  minRadius: 34,
  maxRadius: 46,
  /** Shard radius range (what a big rock splits into). */
  shardMinRadius: 15,
  shardMaxRadius: 20,
  /** Base drift speed, px/s, plus per-wave growth. */
  speed: 55,
  speedPerWave: 6,
  /** Shards fly faster than the rock they came from. */
  shardSpeed: 150,
  /** Hits a big rock takes before it splits. */
  hits: 3,
  /** Points for destroying a big rock / a shard. */
  bigPoints: 100,
  shardPoints: 25,
};

export const CORE = {
  radius: 10,
  /** Drift speed, px/s. */
  speed: 32,
  /** Base points; multiplied by the chain. */
  points: 50,
  /** Seconds between core spawns at wave 1; shrinks slightly per wave. */
  interval: 2.4,
  intervalPerWave: 0.08,
  minInterval: 1.4,
};

/** The pickup chain: each core within the window raises the multiplier. */
export const CHAIN = {
  /** Seconds after a pickup before the chain resets. */
  window: 4,
  /** Highest multiplier the chain reaches. */
  max: 8,
};

/** Points for a near miss, multiplied by the chain; once per rock. */
export const NEAR_MISS = { points: 25, distance: 26 };

export const LIVES = 3;

/** A wave's rock count and spawn pattern. */
export const WAVE = {
  /** Rocks in wave n (before the cap). */
  rocks: (wave) => 4 + wave * 2,
  maxRocks: 26,
  /** Seconds between waves (banner time). */
  breather: 2.5,
  /** Bonus for clearing wave n. */
  clearBonus: (wave) => 200 + 50 * wave,
  /** Spawn patterns, in order, then repeating. */
  patterns: ['stream', 'ring', 'cross', 'spiral'],
};

/** How many of each thing can exist at once; pools are allocated once, at boot. */
export const POOL = { rocks: 48, shards: 64, cores: 24, bullets: 48, particles: 256 };

export const PALETTE = {
  backdrop: '#05070f',
  field: '#0a0e1a',
  nebulaA: '#2a1b4a',
  nebulaB: '#0f2a4a',
  star: '#dfe8ff',
  ship: '#37e0ff',
  shipCore: '#eafcff',
  flame: '#ffb020',
  rock: '#ff4d3d',
  rockDark: '#b3271e',
  core: '#ffb020',
  coreGlow: '#ffd76a',
  bullet: '#eafcff',
  panel: '#141a2c',
  panelEdge: '#2a3350',
  text: '#f2f6ff',
  muted: '#8b93a3',
  danger: '#ff5d4d',
  good: '#7dff9e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'void-harvest.best';
