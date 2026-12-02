# SPEC.md — VOID HARVEST (make.fun best arcade game entry)

## Problem Statement

The bounty asks for the best original arcade game that plays offline in a
desktop browser from static files, judged pairwise by an AI judge on
screenshots + source outline. The entry must show, in its screenshots, a
complete arcade game: score at the top, lives/credits in a corner, a
round/wave number, and a game over with the final score. It must be fun and
deep (one rule in 10 seconds, escalating patterns, scoring that pays for
risk), polished (instant restarts, same-frame controls, clear reason for
every death), original and bold-looking, and well-structured code.

## Solution

**VOID HARVEST** — a top-down arena salvage shooter. You pilot the salvage
ship *Mote* through a debris field. Amber energy cores drift in; collect
them to build a chain multiplier. Red asteroids drift and tumble; shoot them
to break them into shards (big rocks split into two small ones). Waves arrive
in named patterns (ring, stream, cross, spiral) and escalate in speed and
count. Space dashes through danger (brief invulnerability, cooldown). A
near-miss on a rock pays bonus points. Three ships; a hit costs one and
explains itself on screen. Game over shows the final score, best score and
wave reached; R restarts instantly.

## User Stories

1. As a player, I want to understand the game in 10 seconds, so that I can
   start having fun immediately (title screen: one rule line + controls).
2. As a player, I want to move with WASD/arrows and aim with the mouse, so
   that controls answer in the same frame.
3. As a player, I want to shoot asteroids with click/hold, so that I can
   clear a path to the cores.
4. As a player, I want collecting cores to build a chain multiplier, so
   that chaining pickups feels rewarding.
5. As a player, I want a near-miss bonus, so that risky flying pays.
6. As a player, I want a dash on Space, so that I can escape a closing ring
   of rocks.
7. As a player, I want waves with visible numbers and named patterns, so
   that escalation is readable.
8. As a player, I want to see my score at the top, lives in a corner and the
   wave number, so that the game state is always clear.
9. As a player, I want a clear reason for every death ("HULL BREACH —
   asteroid impact"), so that losing feels fair.
10. As a player, I want an instant restart (R / Space / click), so that
    retrying costs nothing.
11. As a player, I want synthesized sound effects (shoot, pickup, explosion,
    dash, wave start), so that the game feels alive without audio files.
12. As a player, I want my best score kept between visits, so that I can
    chase it.
13. As a player, I want the game to pause when the tab hides, so that I am
    never killed while looking away.
14. As a judge viewing screenshots, I want the cover to show the game at its
    busiest and most readable, so that the game reads as complete at a
    glance.
15. As a judge reading the source outline, I want files split by one clear
    job each with well-named functions, so that the structure scores.

## Implementation Decisions

- Stack: no library, plain ES modules + Canvas 2D (same approach as the
  kit starter; nothing to install, nothing over the network).
- Logical field 1280x720, renderer scales to the window (starter pattern).
- Fixed 1/60 s simulation steps, accumulator loop (starter pattern).
- Seeded RNG (mulberry32) so `?seed=N` reproduces a run; `?shot=start|play
  |end&seed=N` stages screenshot scenes with `window.__shotReady`, plus a
  fourth `?shot=wave` scene for a high-wave action shot.
- Files (one clear job each):
  - `game/index.html` — page, canvas, HUD shell, loads `src/main.js`.
  - `game/src/config.js` — every tuning number, palette, field size.
  - `game/src/random.js` — seeded RNG.
  - `game/src/input.js` — keyboard + mouse, held keys + one-shot actions.
  - `game/src/world.js` — rules/state only: ship, asteroids, shards,
    cores, bullets, waves, collisions, score, chain, lives. No drawing,
    no browser.
  - `game/src/audio.js` — WebAudio synth effects (no audio files).
  - `game/src/render.js` — drawing only: field, sprites, HUD, panels.
  - `game/src/shots.js` — screenshot scenes (autopilot plays the real
    rules forward from a fresh world).
  - `game/src/main.js` — boot + loop + screens (title/play/paused/over).
- `main.ts` (repo root, Node 22 stdlib only): copies game/ and
  screenshots/ to $MAKEFUN_OUTPUT_DIR (or /output) and writes
  dossier.json via buildDossier from vendor/makefun-game.ts. Written fresh
  in this session (own structure/wording) so the entrypoint carries
  authored lines; same job as the starter's.
- `vendor/makefun-game.ts`: copied from the kit UNCHANGED.
- `serve.ts`: copied from the kit (dev server, stdlib only).
- `LICENSE`: MIT.
- Screenshots (4, 1280x720, JPEG quality ~0.85, each ≤256 KiB):
  1-`1-title.jpg` (?shot=start), 2-`2-action.jpg` (?shot=play),
  3-`3-wave.jpg` (?shot=wave), 4-`4-gameover.jpg` (?shot=end). First by
  name is the cover — the cover must be the busiest readable action shot,
  so name the action shot `1-action.jpg`... (see decision below).
  Actually: cover = first by name. The judge's first criterion counts what
  the cover shows of a complete game. The action shot shows score, lives,
  wave AND gameplay; the title shot shows the game name and rules. Cover
  decision: `1-action.jpg` is the cover (mid-wave action, HUD complete),
  then `2-title.jpg`, `3-wave.jpg`, `4-gameover.jpg`.
- HUD: score top-centre (large), wave top-left ("WAVE 3 — RING"), lives
  top-right (3 ship icons). Game-over panel: "GAME OVER", final score,
  best, wave reached, cause of death, "Press R to play again".
- Palette (frontend-design: one bold look, high contrast, not a default):
  deep-space navy `#0a0e1a` field, starfield + violet nebula blobs, cyan
  `#37e0ff` ship, amber `#ffb020` cores, red-orange `#ff4d3d` rocks,
  white `#f2f6ff` text, muted `#8b93a3`. Vector-drawn sprites (no image
  assets): ship = dart with engine flame, rock = jagged polygon with
  crater dots, core = rotating diamond with glow, bullet = bright bolt.
- Sounds: WebAudio oscillators + noise buffer, all synthesized at runtime.
- Difficulty: wave N spawns a pattern; rock speed +6%/wave, count +2/wave
  (cap), core interval shrinks slightly; chain window 4 s; dash cooldown
  2.5 s; ship has 3 lives, 2 s invulnerability after a hit.
- Scoring: core 50 x chain multiplier (chain +1 per core, max x8);
  small shard 25, big rock 100 (x chain? no — rocks pay flat, cores pay
  the multiplier, so the risk is in chasing cores through rocks);
  near-miss +25 x multiplier; wave clear bonus 200 + 50 x wave.

## Testing Decisions

- Game logic is pure (world.js has no DOM): unit-test it in Node with a
  small test script (test-driven-development): collisions, chain rules,
  wave spawning, dash cooldown, lives/game-over transitions.
- Play-test in a real browser (Playwright + Chromium): load the page,
  collect console errors, simulate keys/mouse, screenshot each ?shot
  scene, verify window.__shotReady, verify HUD pixels (score/lives/wave
  visible).
- Verify the gate locally: run main.ts with MAKEFUN_OUTPUT_DIR=out, check
  dossier.json is written, game/ + screenshots/ within caps, no external
  references (grep for http/https in game/).
- Run the kit's `check` command before submitting.

## Out of Scope

- Mobile/touch controls (desktop keyboard+mouse only, per the bounty).
- Network features, accounts, leaderboards.
- Music tracks (effects only).
- Vendored engine/library (none needed).

## Further Notes

- The starter's Block Dodger is a reference for layout/architecture only:
  no starter game code is copied into this game; every game file is written
  fresh in this session. main.ts/serve.ts/vendor follow the kit's required
  shapes.
- The transcript gate counts only agent-written lines; the kit starter's
  lines are excluded. main.ts must carry at least one authored line: it is
  written fresh here.
