// VOID HARVEST — the screenshot scenes behind ?shot=start|play|wave|end.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot (repelled by nearby rocks,
// drawn to the nearest core, firing at the nearest rock, dashing out of a
// closing gap), so the frame is what a short game really looks like and the
// same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const WAVE_SECONDS = 12;
const END_LIMIT_SECONDS = 600;
const DANGER_RADIUS = 170;

/** Nearest active rock or shard to the ship, or null. */
function nearestThreat(state) {
  const ship = state.ship;
  let best = null;
  let bestDist = Infinity;
  for (const rock of state.rocks) {
    if (!rock.active) continue;
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = rock;
    }
  }
  for (const shard of state.shards) {
    if (!shard.active) continue;
    const d = Math.hypot(shard.x - ship.x, shard.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = shard;
    }
  }
  return best === null ? null : { entity: best, dist: bestDist };
}

function nearestCore(state) {
  const ship = state.ship;
  let best = null;
  let bestDist = Infinity;
  for (const core of state.cores) {
    if (!core.active) continue;
    const d = Math.hypot(core.x - ship.x, core.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = core;
    }
  }
  return best === null ? null : { entity: best, dist: bestDist };
}

/**
 * The autopilot's input for one step. `reckless` chases cores and ignores
 * rocks, so it is caught out as a hurried player is.
 */
function autopilot(state, reckless) {
  const ship = state.ship;
  let tx = 0;
  let ty = 0;
  const threat = nearestThreat(state);
  const core = nearestCore(state);

  if (!reckless) {
    for (const rock of state.rocks) {
      if (!rock.active) continue;
      const dx = ship.x - rock.x;
      const dy = ship.y - rock.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < DANGER_RADIUS) {
        const w = (DANGER_RADIUS - d) / DANGER_RADIUS;
        tx += (dx / d) * w * 2.2;
        ty += (dy / d) * w * 2.2;
      }
    }
    for (const shard of state.shards) {
      if (!shard.active) continue;
      const dx = ship.x - shard.x;
      const dy = ship.y - shard.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < DANGER_RADIUS) {
        const w = (DANGER_RADIUS - d) / DANGER_RADIUS;
        tx += (dx / d) * w * 2.2;
        ty += (dy / d) * w * 2.2;
      }
    }
  }
  if (core !== null && core.dist < 480) {
    const dx = core.entity.x - ship.x;
    const dy = core.entity.y - ship.y;
    const d = core.dist || 1;
    tx += (dx / d) * 0.9;
    ty += (dy / d) * 0.9;
  }
  if (tx === 0 && ty === 0) {
    tx = (FIELD.width / 2 - ship.x) / FIELD.width;
    ty = (FIELD.height / 2 - ship.y) / FIELD.height;
  }
  const len = Math.hypot(tx, ty) || 1;
  const aim = threat !== null && threat.dist < 700 ? threat.entity : core !== null ? core.entity : ship;
  return {
    thrustX: tx / len,
    thrustY: ty / len,
    aimX: aim.x,
    aimY: aim.y,
    firing: threat !== null && threat.dist < 650,
    dash: !reckless && threat !== null && threat.dist < 78,
  };
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    // Title backdrop: the world runs behind the panel, the ship untouchable.
    world.state.ship.invulnerable = 1e9;
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, autopilot(world.state, false));
    }
    world.state.ship.invulnerable = 0;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'wave') {
    world.skipToWave(4);
    for (let i = 0; i < WAVE_SECONDS / STEP; i += 1) {
      if (world.step(STEP, autopilot(world.state, false)) & EVENT_OVER) break;
    }
    const over = world.state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      if (world.step(STEP, autopilot(world.state, true)) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  if (name === 'play') {
    // Mid-fight in wave 2 (ring): step until the wave's rocks are all in the
    // field, then three more seconds of autopilot, so the frame is busy.
    world.skipToWave(2);
    let guard = 0;
    while (world.state.spawnQueue.length > 0 && guard < 8 / STEP) {
      if (world.step(STEP, autopilot(world.state, false)) & EVENT_OVER) break;
      guard += 1;
    }
    for (let i = 0; i < 3 / STEP; i += 1) {
      if (world.step(STEP, autopilot(world.state, false)) & EVENT_OVER) break;
    }
    const over = world.state.lives === 0;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
