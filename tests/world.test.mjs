// VOID HARVEST world tests (node:test, stdlib only). The world is pure: no
// DOM, no drawing, so the rules can be driven here with synthetic input.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_HIT, EVENT_CORE, EVENT_NEAR_MISS, EVENT_OVER, EVENT_WAVE_CLEAR, EVENT_DASH } from '../game/src/world.js';
import { FIELD, STEP } from '../game/src/config.js';

const IDLE = { thrustX: 0, thrustY: 0, aimX: FIELD.width / 2, aimY: FIELD.height / 2, firing: false, dash: false };

function freshWorld() {
  return createWorld(createRandom(7));
}

function placeRock(world, x, y, radius = 40) {
  const rock = world.state.rocks.find((r) => !r.active);
  rock.active = true;
  rock.x = x;
  rock.y = y;
  rock.vx = 0;
  rock.vy = 0;
  rock.radius = radius;
  rock.hits = 3;
  rock.nearMissed = false;
  return rock;
}

function placeCore(world, x, y) {
  const core = world.state.cores.find((c) => !c.active);
  core.active = true;
  core.x = x;
  core.y = y;
  core.vx = 0;
  core.vy = 0;
  return core;
}

test('a rock hit costs a life and names the cause', () => {
  const world = freshWorld();
  const ship = world.state.ship;
  placeRock(world, ship.x, ship.y);
  const events = world.step(STEP, IDLE);
  assert.ok(events & EVENT_HIT);
  assert.equal(world.state.lives, 2);
  assert.equal(world.state.causeOfDeath, 'asteroid');
  // The ship respawns at the centre, briefly invulnerable.
  assert.equal(ship.x, FIELD.width / 2);
  assert.ok(ship.invulnerable > 0);
});

test('core pickup pays 50 times the chain and raises the chain', () => {
  const world = freshWorld();
  const ship = world.state.ship;
  placeCore(world, ship.x, ship.y);
  let events = world.step(STEP, IDLE);
  assert.ok(events & EVENT_CORE);
  assert.equal(world.state.score, 50);
  assert.equal(world.state.chain, 2);
  placeCore(world, ship.x, ship.y);
  events = world.step(STEP, IDLE);
  assert.equal(world.state.score, 150);
  assert.equal(world.state.chain, 3);
});

test('a hit resets the chain', () => {
  const world = freshWorld();
  const ship = world.state.ship;
  world.state.chain = 4;
  world.state.chainTimer = 2;
  placeRock(world, ship.x, ship.y);
  world.step(STEP, IDLE);
  assert.equal(world.state.chain, 1);
  assert.equal(world.state.chainTimer, 0);
});

test('a near miss pays once per rock', () => {
  const world = freshWorld();
  const ship = world.state.ship;
  const rock = placeRock(world, ship.x + 16 + 40 + 10, ship.y);
  let events = world.step(STEP, IDLE);
  assert.ok(events & EVENT_NEAR_MISS);
  assert.equal(world.state.score, 25);
  assert.equal(rock.nearMissed, true);
  events = world.step(STEP, IDLE);
  assert.equal(world.state.score, 25);
});

test('dash grants invulnerability and a cooldown', () => {
  const world = freshWorld();
  const ship = world.state.ship;
  const events = world.step(STEP, { ...IDLE, dash: true, thrustX: 1 });
  assert.ok(events & EVENT_DASH);
  assert.ok(ship.invulnerable >= 0.3);
  assert.ok(ship.dashCooldown > 2.0);
  // Dashing through a rock costs no life.
  placeRock(world, ship.x, ship.y);
  const after = world.step(STEP, IDLE);
  assert.equal(after & EVENT_HIT, 0);
  assert.equal(world.state.lives, 3);
});

test('a big rock splits into two shards when its hits run out', () => {
  const world = freshWorld();
  const ship = world.state.ship;
  const rock = placeRock(world, ship.x + 200, ship.y);
  rock.hits = 1;
  const bullet = world.state.bullets.find((b) => !b.active);
  bullet.active = true;
  bullet.x = rock.x;
  bullet.y = rock.y;
  bullet.vx = 0;
  bullet.vy = 0;
  bullet.life = 1;
  world.step(STEP, IDLE);
  assert.equal(rock.active, false);
  const shards = world.state.shards.filter((s) => s.active);
  assert.equal(shards.length, 2);
  assert.ok(world.state.score >= 100);
});

test('clearing a wave pays a bonus and starts the next wave', () => {
  const world = freshWorld();
  world.state.spawnQueue.length = 0;
  for (const rock of world.state.rocks) rock.active = false;
  for (const shard of world.state.shards) shard.active = false;
  const wave = world.state.wave;
  const events = world.step(STEP, IDLE);
  assert.ok(events & EVENT_WAVE_CLEAR);
  assert.ok(world.state.score >= 200 + 50 * wave);
  assert.equal(world.state.waveState, 'breather');
  for (let i = 0; i < Math.ceil(2.5 / STEP); i += 1) world.step(STEP, IDLE);
  assert.equal(world.state.wave, wave + 1);
  assert.equal(world.state.waveState, 'active');
});

test('the third hit ends the game', () => {
  const world = freshWorld();
  const ship = world.state.ship;
  world.state.lives = 1;
  placeRock(world, ship.x, ship.y);
  const events = world.step(STEP, IDLE);
  assert.ok(events & EVENT_OVER);
  assert.equal(world.state.lives, 0);
});

test('the ship cannot leave the field', () => {
  const world = freshWorld();
  const ship = world.state.ship;
  ship.x = 16;
  ship.y = 360;
  ship.vx = 0;
  ship.vy = 0;
  for (let i = 0; i < 60; i += 1) world.step(STEP, { ...IDLE, thrustX: -1 });
  assert.ok(ship.x >= 16);
  assert.ok(ship.x <= FIELD.width - 16);
});
