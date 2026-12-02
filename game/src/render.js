// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Every sprite is drawn from vectors — no
// image assets — in one bold neon palette: cyan ship, amber cores, red rocks.
import { CHAIN, DASH, FIELD, FONT, LIVES, PALETTE, WAVE } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;
const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };

const CAUSES = {
  asteroid: 'Destroyed by an asteroid impact',
  shard: 'Destroyed by a rock shard',
};

function cachedLabel(prefix, pad) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = pad > 0 ? prefix + String(next).padStart(pad, '0') : prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, ratio: 1 };
  const scoreLabel = cachedLabel('SCORE ', 6);
  const bestLabel = cachedLabel('BEST ', 6);
  const finalLabel = cachedLabel('FINAL SCORE ', 6);
  const waveLabel = cachedLabel('WAVE ', 0);

  // The starfield never changes: 140 stars, seeded once.
  const starRandom = createRandom(1337);
  const stars = [];
  for (let i = 0; i < 140; i += 1) {
    stars.push({
      x: starRandom() * FIELD.width,
      y: starRandom() * FIELD.height,
      r: 0.6 + starRandom() * 1.8,
      twinkle: starRandom() * TAU,
    });
  }
  const nebulae = [
    { x: 260, y: 180, r: 300, color: PALETTE.nebulaA },
    { x: 1020, y: 520, r: 340, color: PALETTE.nebulaB },
    { x: 900, y: 120, r: 220, color: PALETTE.nebulaA },
  ];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.ratio = ratio;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || 400}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackground(elapsed) {
    context.fillStyle = PALETTE.field;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of nebulae) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(10, 14, 26, 0)');
      context.globalAlpha = 0.55;
      context.fillStyle = gradient;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    context.globalAlpha = 1;
    for (const star of stars) {
      const alpha = 0.45 + 0.35 * Math.sin(elapsed * 1.5 + star.twinkle);
      context.globalAlpha = Math.max(0.15, alpha);
      context.fillStyle = PALETTE.star;
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawShip(ship, elapsed) {
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return;
    const speed = Math.hypot(ship.vx, ship.vy);
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    // Engine flame, longer the faster the ship flies.
    if (speed > 60) {
      const flame = 10 + Math.min(26, speed * 0.05) * (0.85 + 0.15 * Math.sin(elapsed * 40));
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.moveTo(-ship.radius * 0.7, 5);
      context.lineTo(-ship.radius * 0.7 - flame, 0);
      context.lineTo(-ship.radius * 0.7, -5);
      context.closePath();
      context.fill();
    }
    // Dash streaks.
    if (ship.dashTime > 0) {
      context.globalAlpha = 0.35;
      context.fillStyle = PALETTE.ship;
      for (let i = 1; i <= 3; i += 1) {
        context.beginPath();
        context.arc(-ship.dashX * i * 14, -ship.dashY * i * 14, ship.radius * 0.6, 0, TAU);
        context.fill();
      }
      context.globalAlpha = 1;
    }
    // The dart.
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(ship.radius, 0);
    context.lineTo(-ship.radius * 0.8, ship.radius * 0.72);
    context.lineTo(-ship.radius * 0.42, 0);
    context.lineTo(-ship.radius * 0.8, -ship.radius * 0.72);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipCore;
    context.beginPath();
    context.arc(ship.radius * 0.25, 0, 4.5, 0, TAU);
    context.fill();
    context.restore();
  }

  function drawRockLike(entity, color, dark) {
    context.save();
    context.translate(entity.x, entity.y);
    context.rotate(entity.angle);
    context.beginPath();
    for (let i = 0; i < entity.verts.length; i += 1) {
      const angle = (i / entity.verts.length) * TAU;
      const r = entity.radius * entity.verts[i];
      if (i === 0) context.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else context.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    context.closePath();
    context.fillStyle = color;
    context.fill();
    context.strokeStyle = dark;
    context.lineWidth = 2;
    context.stroke();
    // Craters: three dark dots placed by the shape itself.
    context.fillStyle = dark;
    for (const index of [2, 5, 8]) {
      const angle = (index / entity.verts.length) * TAU;
      const r = entity.radius * entity.verts[index] * 0.45;
      context.beginPath();
      context.arc(Math.cos(angle) * r, Math.sin(angle) * r, entity.radius * 0.14, 0, TAU);
      context.fill();
    }
    context.restore();
  }

  function drawCore(core) {
    const scale = 1 + 0.14 * Math.sin(core.pulse);
    context.save();
    context.translate(core.x, core.y);
    context.rotate(core.pulse * 0.6);
    context.scale(scale, scale);
    context.shadowColor = PALETTE.coreGlow;
    context.shadowBlur = 16;
    context.fillStyle = PALETTE.core;
    context.beginPath();
    context.moveTo(0, -core.radius);
    context.lineTo(core.radius * 0.75, 0);
    context.lineTo(0, core.radius);
    context.lineTo(-core.radius * 0.75, 0);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = PALETTE.coreGlow;
    context.beginPath();
    context.moveTo(0, -core.radius * 0.45);
    context.lineTo(core.radius * 0.32, 0);
    context.lineTo(0, core.radius * 0.45);
    context.lineTo(-core.radius * 0.32, 0);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawBullet(bullet) {
    const angle = Math.atan2(bullet.vy, bullet.vx);
    context.save();
    context.translate(bullet.x, bullet.y);
    context.rotate(angle);
    context.strokeStyle = PALETTE.bullet;
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(-12, 0);
    context.lineTo(4, 0);
    context.stroke();
    context.restore();
  }

  function drawField(state, elapsed) {
    drawBackground(elapsed);
    for (const core of state.cores) if (core.active) drawCore(core);
    for (const rock of state.rocks) if (rock.active) drawRockLike(rock, PALETTE.rock, PALETTE.rockDark);
    for (const shard of state.shards) if (shard.active) drawRockLike(shard, PALETTE.rock, PALETTE.rockDark);
    for (const bullet of state.bullets) if (bullet.active) drawBullet(bullet);
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
    if (state.ship.alive) drawShip(state.ship, elapsed);
    for (const f of state.floaters) {
      if (!f.active) continue;
      context.globalAlpha = Math.max(0, f.life / f.maxLife);
      text(f.text, f.x, f.y, 20, PALETTE.coreGlow, 'center', 700);
    }
    context.globalAlpha = 1;
  }

  function drawMiniShip(x, y, scale, color) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(16, 0);
    context.lineTo(-13, 11);
    context.lineTo(-7, 0);
    context.lineTo(-13, -11);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    text(`${waveLabel(state.wave)} · ${state.wavePattern.toUpperCase()}`, 24, 20, 24, PALETTE.text, 'left', 600);
    text(scoreLabel(state.score), FIELD.width / 2, 16, 32, PALETTE.text, 'center', 700);
    if (state.chain > 1) {
      text(`CHAIN x${state.chain}`, FIELD.width / 2, 56, 20, PALETTE.core, 'center', 700);
      const barWidth = 120;
      const frac = Math.max(0, state.chainTimer / CHAIN.window);
      context.fillStyle = PALETTE.panelEdge;
      context.fillRect(FIELD.width / 2 - barWidth / 2, 82, barWidth, 5);
      context.fillStyle = PALETTE.core;
      context.fillRect(FIELD.width / 2 - barWidth / 2, 82, barWidth * frac, 5);
    }
    // Lives, top-right, as ship icons; lost ships show as dark outlines.
    const iconGap = 30;
    const firstIcon = FIELD.width - 24 - LIVES * iconGap + iconGap;
    for (let life = 0; life < LIVES; life += 1) {
      drawMiniShip(firstIcon + life * iconGap, 32, 0.9, life < state.lives ? PALETTE.ship : PALETTE.panelEdge);
    }
    text(bestLabel(best), FIELD.width - 24, 52, 16, PALETTE.muted, 'right');
    // Dash readiness, bottom-left.
    const dashReady = state.ship.dashCooldown <= 0;
    const dashFrac = dashReady ? 1 : 1 - state.ship.dashCooldown / DASH.cooldown;
    text('DASH', 24, FIELD.height - 34, 16, dashReady ? PALETTE.ship : PALETTE.muted, 'left', 600);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(76, FIELD.height - 30, 110, 7);
    context.fillStyle = dashReady ? PALETTE.ship : PALETTE.muted;
    context.fillRect(76, FIELD.height - 30, 110 * dashFrac, 7);
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 52, titleColor || PALETTE.text, 'center', 800);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.core, 'center', 600);
  }

  const TITLE_LINES = [
    'Salvage the amber cores. Dodge — or shoot — the red rocks.',
    'Move with WASD or arrows · aim with the mouse · hold click to fire',
    'Space dashes through danger · chains multiply your score · close calls pay',
    '',
  ];
  const PAUSED_LINES = ['The rocks will wait for you.'];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state, state.elapsed);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = bestLabel(best);
      drawPanel('VOID HARVEST', TITLE_LINES, 'Press Enter or click to start');
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = `REACHED WAVE ${state.wave}`;
      OVER_LINES[3] = CAUSES[state.causeOfDeath] || '';
      drawPanel('GAME OVER', OVER_LINES, 'Press R to play again', PALETTE.danger);
    } else if (state.waveState === 'breather') {
      const next = WAVE.patterns[state.wave % WAVE.patterns.length];
      context.textBaseline = 'alphabetic';
      text(`WAVE ${state.wave + 1} — ${next.toUpperCase()}`, FIELD.width / 2, 200, 40, PALETTE.text, 'center', 800);
      text('GET READY', FIELD.width / 2, 244, 22, PALETTE.muted, 'center');
    }
  }

  /** Convert a canvas CSS-pixel position to field coordinates. */
  function toField(clientX, clientY) {
    return {
      x: (clientX * view.ratio - view.x) / view.scale,
      y: (clientY * view.ratio - view.y) / view.scale,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
