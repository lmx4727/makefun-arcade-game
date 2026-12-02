// VOID HARVEST — the game's rules and state, with no drawing and no browser
// in it: the ship, the rocks and shards, the cores, the bullets, the waves,
// collisions, score, chain, lives. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld
// returns: every entity comes from a pool.
import { BULLET, CHAIN, CORE, DASH, FIELD, LIVES, NEAR_MISS, POOL, ROCK, SHIP, WAVE } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_CORE = 2;
export const EVENT_NEAR_MISS = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE_CLEAR = 16;
export const EVENT_SPLIT = 32;
export const EVENT_DASH = 64;
export const EVENT_SHOOT = 128;

const TAU = Math.PI * 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makePool(size, make) {
  const pool = [];
  for (let i = 0; i < size; i += 1) pool.push(make());
  return pool;
}

export function createWorld(random) {
  const ship = {
    x: FIELD.width / 2,
    y: FIELD.height / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    radius: SHIP.radius,
    invulnerable: 0,
    dashTime: 0,
    dashCooldown: 0,
    dashX: 0,
    dashY: 0,
    alive: true,
  };
  const rocks = makePool(POOL.rocks, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 40, hits: ROCK.hits,
    angle: 0, spin: 0, verts: [], nearMissed: false,
  }));
  const shards = makePool(POOL.shards, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, radius: 18, hits: 1,
    angle: 0, spin: 0, verts: [], nearMissed: false,
  }));
  const cores = makePool(POOL.cores, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, radius: CORE.radius, pulse: 0,
  }));
  const bullets = makePool(POOL.bullets, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, radius: BULLET.radius,
  }));
  const particles = makePool(POOL.particles, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff',
  }));
  const floaters = makePool(24, () => ({
    active: false, x: 0, y: 0, text: '', life: 0, maxLife: 1,
  }));

  const state = {
    ship, rocks, shards, cores, bullets, particles, floaters,
    score: 0, chain: 1, chainTimer: 0, lives: LIVES,
    wave: 1, waveState: 'active', waveTimer: 0, wavePattern: WAVE.patterns[0],
    spawnQueue: [], spawnTimer: 0, coreTimer: CORE.interval,
    fireTimer: 0, elapsed: 0, kills: 0, causeOfDeath: '',
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function jaggedVerts() {
    const verts = [];
    for (let i = 0; i < 10; i += 1) verts.push(0.78 + random() * 0.36);
    return verts;
  }

  function spawnParticle(x, y, color, count, speed, size, life) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * TAU;
      const v = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * v;
      p.vy = Math.sin(angle) * v;
      p.maxLife = life * (0.6 + random() * 0.6);
      p.life = p.maxLife;
      p.size = size * (0.6 + random() * 0.8);
      p.color = color;
    }
  }

  function addFloater(x, y, text) {
    const f = free(floaters);
    if (f === null) return;
    f.active = true;
    f.x = x;
    f.y = y;
    f.text = text;
    f.maxLife = 1.1;
    f.life = f.maxLife;
  }

  function rockSpeed() {
    return ROCK.speed + ROCK.speedPerWave * (state.wave - 1) + random() * 30;
  }

  function rockRadius() {
    return ROCK.minRadius + random() * (ROCK.maxRadius - ROCK.minRadius);
  }

  function startWave(wave) {
    const pattern = WAVE.patterns[(wave - 1) % WAVE.patterns.length];
    state.wavePattern = pattern;
    const count = Math.min(WAVE.rocks(wave), WAVE.maxRocks);
    const queue = [];
    const speed = rockSpeed();
    for (let i = 0; i < count; i += 1) {
      if (pattern === 'stream') {
        queue.push({
          x: 60 + random() * (FIELD.width - 120), y: -50,
          vx: (random() - 0.5) * 40, vy: speed * (0.8 + random() * 0.4),
          radius: rockRadius(),
        });
      } else if (pattern === 'ring') {
        const angle = (i / count) * TAU;
        const x = FIELD.width / 2 + Math.cos(angle) * (FIELD.width / 2);
        const y = FIELD.height / 2 + Math.sin(angle) * (FIELD.height / 2);
        const dx = FIELD.width / 2 - x;
        const dy = FIELD.height / 2 - y;
        const len = Math.hypot(dx, dy) || 1;
        queue.push({
          x, y,
          vx: (dx / len) * speed + -Math.sin(angle) * 30,
          vy: (dy / len) * speed + Math.cos(angle) * 30,
          radius: rockRadius(),
        });
      } else if (pattern === 'cross') {
        const fromLeft = i % 2 === 0;
        queue.push({
          x: fromLeft ? -50 : FIELD.width + 50,
          y: 80 + random() * (FIELD.height - 160),
          vx: (fromLeft ? 1 : -1) * speed,
          vy: (random() - 0.5) * 60,
          radius: rockRadius(),
        });
      } else {
        // spiral: each rock enters on the field edge at the golden angle.
        const angle = i * 2.39996;
        const x = FIELD.width / 2 + Math.cos(angle) * (FIELD.width / 2);
        const y = FIELD.height / 2 + Math.sin(angle) * (FIELD.height / 2);
        const dx = FIELD.width / 2 - x;
        const dy = FIELD.height / 2 - y;
        const len = Math.hypot(dx, dy) || 1;
        queue.push({ x, y, vx: (dx / len) * speed, vy: (dy / len) * speed, radius: rockRadius() });
      }
    }
    state.spawnQueue = queue;
    state.spawnTimer = 0.3;
    state.waveState = 'active';
  }

  function spawnRock(desc) {
    const rock = free(rocks);
    if (rock === null) return;
    rock.active = true;
    rock.x = desc.x;
    rock.y = desc.y;
    rock.vx = desc.vx;
    rock.vy = desc.vy;
    rock.radius = desc.radius;
    rock.hits = ROCK.hits;
    rock.angle = random() * TAU;
    rock.spin = (random() - 0.5) * 2.2;
    rock.verts = jaggedVerts();
    rock.nearMissed = false;
  }

  function spawnShard(x, y, baseAngle) {
    const shard = free(shards);
    if (shard === null) return;
    shard.active = true;
    shard.x = x;
    shard.y = y;
    const angle = baseAngle + (random() - 0.5) * 1.2;
    shard.vx = Math.cos(angle) * ROCK.shardSpeed * (0.7 + random() * 0.6);
    shard.vy = Math.sin(angle) * ROCK.shardSpeed * (0.7 + random() * 0.6);
    shard.radius = ROCK.shardMinRadius + random() * (ROCK.shardMaxRadius - ROCK.shardMinRadius);
    shard.hits = 1;
    shard.angle = random() * TAU;
    shard.spin = (random() - 0.5) * 4;
    shard.verts = jaggedVerts();
    shard.nearMissed = false;
  }

  function spawnCore() {
    const core = free(cores);
    if (core === null) return;
    // Cores drift in from a random edge, slowly, toward the field.
    const edge = Math.floor(random() * 4);
    if (edge === 0) { core.x = random() * FIELD.width; core.y = -20; core.vx = 0; core.vy = CORE.speed; }
    else if (edge === 1) { core.x = random() * FIELD.width; core.y = FIELD.height + 20; core.vx = 0; core.vy = -CORE.speed; }
    else if (edge === 2) { core.x = -20; core.y = random() * FIELD.height; core.vx = CORE.speed; core.vy = 0; }
    else { core.x = FIELD.width + 20; core.y = random() * FIELD.height; core.vx = -CORE.speed; core.vy = 0; }
    core.active = true;
    core.pulse = random() * TAU;
  }

  function respawnShip() {
    ship.x = FIELD.width / 2;
    ship.y = FIELD.height / 2;
    ship.vx = 0;
    ship.vy = 0;
    ship.invulnerable = SHIP.hitInvulnerable;
    // Clear the rocks around the respawn point so the next hit is the player's fault.
    for (const rock of rocks) {
      if (rock.active && distance(rock.x, rock.y, ship.x, ship.y) < 150) rock.active = false;
    }
    for (const shard of shards) {
      if (shard.active && distance(shard.x, shard.y, ship.x, ship.y) < 150) shard.active = false;
    }
  }

  function wrap(entity) {
    const m = entity.radius + 4;
    if (entity.x < -m) entity.x += FIELD.width + m * 2;
    else if (entity.x > FIELD.width + m) entity.x -= FIELD.width + m * 2;
    if (entity.y < -m) entity.y += FIELD.height + m * 2;
    else if (entity.y > FIELD.height + m) entity.y -= FIELD.height + m * 2;
  }

  function reset() {
    ship.x = FIELD.width / 2;
    ship.y = FIELD.height / 2;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.invulnerable = 0;
    ship.dashTime = 0;
    ship.dashCooldown = 0;
    ship.alive = true;
    for (const pool of [rocks, shards, cores, bullets, particles, floaters]) {
      for (const e of pool) e.active = false;
    }
    state.score = 0;
    state.chain = 1;
    state.chainTimer = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.waveTimer = 0;
    state.coreTimer = CORE.interval;
    state.fireTimer = 0;
    state.elapsed = 0;
    state.kills = 0;
    state.causeOfDeath = '';
    startWave(1);
  }

  /**
   * Jump to a wave (screenshot staging only): sets the wave and starts its
   * spawn pattern immediately.
   */
  function skipToWave(n) {
    state.wave = n;
    startWave(n);
  }

  /**
   * One fixed step. `input` is { thrustX, thrustY, aimX, aimY, firing, dash }
   * in field coordinates. Returns event flags.
   */
  function step(dt, input) {
    let events = 0;
    state.elapsed += dt;

    // --- chain decay ---
    if (state.chainTimer > 0) {
      state.chainTimer -= dt;
      if (state.chainTimer <= 0) {
        state.chain = 1;
        state.chainTimer = 0;
      }
    }

    // --- ship ---
    if (ship.alive) {
      if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
      if (ship.dashCooldown > 0) ship.dashCooldown = Math.max(0, ship.dashCooldown - dt);
      const aimDx = input.aimX - ship.x;
      const aimDy = input.aimY - ship.y;
      if (Math.hypot(aimDx, aimDy) > 4) ship.angle = Math.atan2(aimDy, aimDx);

      if (input.dash && ship.dashCooldown <= 0 && ship.dashTime <= 0) {
        let dx = input.thrustX;
        let dy = input.thrustY;
        if (dx === 0 && dy === 0) {
          dx = Math.cos(ship.angle);
          dy = Math.sin(ship.angle);
        }
        const len = Math.hypot(dx, dy) || 1;
        ship.dashX = dx / len;
        ship.dashY = dy / len;
        ship.dashTime = DASH.time;
        ship.dashCooldown = DASH.cooldown;
        ship.invulnerable = Math.max(ship.invulnerable, DASH.invulnerable);
        events |= EVENT_DASH;
        spawnParticle(ship.x, ship.y, '#37e0ff', 10, 160, 3, 0.4);
      }

      if (ship.dashTime > 0) {
        ship.dashTime -= dt;
        ship.vx = ship.dashX * DASH.speed;
        ship.vy = ship.dashY * DASH.speed;
      } else {
        ship.vx += input.thrustX * SHIP.thrust * dt;
        ship.vy += input.thrustY * SHIP.thrust * dt;
        const damp = Math.max(0, 1 - SHIP.drag * dt);
        ship.vx *= damp;
        ship.vy *= damp;
        const speed = Math.hypot(ship.vx, ship.vy);
        if (speed > SHIP.maxSpeed) {
          ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
          ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
        }
      }
      ship.x = Math.min(FIELD.width - ship.radius, Math.max(ship.radius, ship.x + ship.vx * dt));
      ship.y = Math.min(FIELD.height - ship.radius, Math.max(ship.radius, ship.y + ship.vy * dt));
      if (ship.x === ship.radius || ship.x === FIELD.width - ship.radius) ship.vx = 0;
      if (ship.y === ship.radius || ship.y === FIELD.height - ship.radius) ship.vy = 0;

      // --- firing ---
      state.fireTimer -= dt;
      if (input.firing && state.fireTimer <= 0) {
        const bullet = free(bullets);
        if (bullet !== null) {
          const nx = ship.x + Math.cos(ship.angle) * (ship.radius + 8);
          const ny = ship.y + Math.sin(ship.angle) * (ship.radius + 8);
          bullet.active = true;
          bullet.x = nx;
          bullet.y = ny;
          bullet.vx = Math.cos(ship.angle) * BULLET.speed;
          bullet.vy = Math.sin(ship.angle) * BULLET.speed;
          bullet.life = BULLET.life;
          state.fireTimer = BULLET.interval;
          events |= EVENT_SHOOT;
        }
      }
    }

    // --- wave spawning ---
    if (state.waveState === 'active' && state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnRock(state.spawnQueue.shift());
        state.spawnTimer = 0.3;
      }
    } else if (state.waveState === 'breather') {
      state.waveTimer -= dt;
      // The epsilon covers float error from 150 subtractions of 1/60.
      if (state.waveTimer <= 1e-9) {
        state.wave += 1;
        startWave(state.wave);
      }
    }

    // --- cores ---
    state.coreTimer -= dt;
    if (state.coreTimer <= 0) {
      spawnCore();
      state.coreTimer = Math.max(CORE.minInterval, CORE.interval - CORE.intervalPerWave * (state.wave - 1));
    }

    // --- move everything ---
    for (const rock of rocks) {
      if (!rock.active) continue;
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      wrap(rock);
    }
    for (const shard of shards) {
      if (!shard.active) continue;
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      shard.angle += shard.spin * dt;
      wrap(shard);
    }
    for (const core of cores) {
      if (!core.active) continue;
      core.x += core.vx * dt;
      core.y += core.vy * dt;
      core.pulse += dt * 4;
      wrap(core);
    }
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
      }
    }
    for (const p of particles) {
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.max(0, 1 - 3 * dt);
      p.vy *= Math.max(0, 1 - 3 * dt);
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }
    for (const f of floaters) {
      if (!f.active) continue;
      f.y -= 32 * dt;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
    }

    // --- bullets vs rocks and shards ---
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      for (const rock of rocks) {
        if (!rock.active) continue;
        if (distance(bullet.x, bullet.y, rock.x, rock.y) < bullet.radius + rock.radius) {
          bullet.active = false;
          rock.hits -= 1;
          spawnParticle(bullet.x, bullet.y, '#ffd76a', 6, 140, 2, 0.3);
          if (rock.hits <= 0) {
            rock.active = false;
            state.kills += 1;
            state.score += ROCK.bigPoints;
            events |= EVENT_SPLIT;
            addFloater(rock.x, rock.y, `+${ROCK.bigPoints}`);
            spawnParticle(rock.x, rock.y, '#ff4d3d', 18, 260, 3, 0.6);
            const base = Math.atan2(bullet.vy, bullet.vx);
            spawnShard(rock.x, rock.y, base + Math.PI / 2);
            spawnShard(rock.x, rock.y, base - Math.PI / 2);
          }
          break;
        }
      }
      if (!bullet.active) continue;
      for (const shard of shards) {
        if (!shard.active) continue;
        if (distance(bullet.x, bullet.y, shard.x, shard.y) < bullet.radius + shard.radius) {
          bullet.active = false;
          shard.active = false;
          state.kills += 1;
          state.score += ROCK.shardPoints;
          addFloater(shard.x, shard.y, `+${ROCK.shardPoints}`);
          spawnParticle(shard.x, shard.y, '#ff4d3d', 10, 200, 2, 0.5);
          break;
        }
      }
    }

    // --- ship vs cores, rocks, shards ---
    if (ship.alive) {
      for (const core of cores) {
        if (!core.active) continue;
        if (distance(core.x, core.y, ship.x, ship.y) < core.radius + ship.radius) {
          core.active = false;
          const gained = CORE.points * state.chain;
          state.score += gained;
          addFloater(core.x, core.y, `+${gained}${state.chain > 1 ? ` x${state.chain}` : ''}`);
          state.chain = Math.min(state.chain + 1, CHAIN.max);
          state.chainTimer = CHAIN.window;
          events |= EVENT_CORE;
          spawnParticle(core.x, core.y, '#ffb020', 8, 120, 2, 0.4);
        }
      }

      const hitTargets = [];
      for (const rock of rocks) if (rock.active) hitTargets.push([rock, 'asteroid']);
      for (const shard of shards) if (shard.active) hitTargets.push([shard, 'shard']);
      for (const [target, kind] of hitTargets) {
        const gap = distance(target.x, target.y, ship.x, ship.y) - (target.radius + ship.radius);
        if (gap < 0) {
          if (ship.invulnerable <= 0) {
            target.active = false;
            state.lives -= 1;
            state.chain = 1;
            state.chainTimer = 0;
            state.causeOfDeath = kind;
            events |= EVENT_HIT;
            spawnParticle(ship.x, ship.y, '#ff4d3d', 26, 320, 3, 0.8);
            spawnParticle(ship.x, ship.y, '#37e0ff', 14, 220, 2, 0.6);
            if (state.lives <= 0) {
              ship.alive = false;
              events |= EVENT_OVER;
            } else {
              respawnShip();
            }
          }
          break;
        }
        // A near miss: close enough to feel, far enough to live — once per rock.
        if (!target.nearMissed && gap < NEAR_MISS.distance) {
          target.nearMissed = true;
          const gained = NEAR_MISS.points * state.chain;
          state.score += gained;
          addFloater(ship.x, ship.y - 30, `CLOSE +${gained}`);
          events |= EVENT_NEAR_MISS;
        }
      }
    }

    // --- wave clear ---
    if (state.waveState === 'active' && state.spawnQueue.length === 0) {
      let remaining = 0;
      for (const rock of rocks) if (rock.active) remaining += 1;
      for (const shard of shards) if (shard.active) remaining += 1;
      if (remaining === 0) {
        const bonus = WAVE.clearBonus(state.wave);
        state.score += bonus;
        addFloater(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR +${bonus}`);
        events |= EVENT_WAVE_CLEAR;
        state.waveState = 'breather';
        state.waveTimer = WAVE.breather;
      }
    }

    return events;
  }

  reset();
  return { state, reset, step, skipToWave };
}
