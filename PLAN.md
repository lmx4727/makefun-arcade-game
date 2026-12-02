# VOID HARVEST Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build VOID HARVEST, an original top-down arena salvage shooter that plays offline in desktop Chrome, and hand it in as a make.fun entry (public GitHub repo + dossier + 4 real screenshots).

**Architecture:** No library: plain ES modules + Canvas 2D. Fixed 1/60 s simulation steps, seeded RNG, `?shot=` scenes for screenshots. Pure game rules in world.js (no DOM), drawing in render.js, synth audio in audio.js, boot/loop/screens in main.js.

**Tech Stack:** Vanilla JS (ES modules), Canvas 2D, WebAudio (synth only), Node 22 stdlib (main.ts, serve.ts), Playwright + Chromium for play-testing/screenshots.

**Spec:** SPEC.md in this directory.

## Global Constraints

- game/ is plain static files only; every reference is a `data:` URI or a file inside game/ — no http/https anywhere in game/.
- game/ ≤ 993 files/dirs, ≤ 48 MiB; index.html ≤ 1 MiB.
- screenshots/: 3-4 images, each ≤ 256 KiB, long side ≤ 1280, short side ≥ 480; first by name is the cover.
- main.ts at repo root (Node 22, stdlib only) copies game/ + screenshots/ to $MAKEFUN_OUTPUT_DIR (or /output) and writes dossier.json via buildDossier from vendor/makefun-game.ts.
- vendor/makefun-game.ts copied from the kit UNCHANGED.
- LICENSE (MIT) at repo root.
- The game is original: own name, art, sounds, names — never a copy of a commercial game.
- Screenshots must show: score at the top, lives/credits in a corner, a wave number, and a game over with the final score.
- All game code is written fresh in this session (no copying the starter's game code); the transcript gate counts authored lines.
- No secrets in the repo (no API key, no keypair).

## Review Focus

- A rock overlapping the ship on the exact frame a dash starts: dash invulnerability must win, or the death feels unfair — test: dash into a rock, no life lost.
- A core collected on the same frame as a hit: the chain must not advance after the hit resets it — test: hit and pickup in one step, chain is 0.
- The game-over screen when the last life is lost to a shard the player's bullet just split: the death cause must name the shard, not a stale rock — test: endGame records the killing entity's kind.
- Window resized mid-wave: the 1280x720 field must stay centred and the HUD must stay readable — test: resize to 900x600, screenshot, HUD intact.
- `?shot=end` with a seed that never dies: the scene must still end in game over within the step cap — test: stageShot('end') returns screen 'over' for seeds 1..5.

## File Structure

- Create: `game/index.html`, `game/src/config.js`, `game/src/random.js`, `game/src/input.js`, `game/src/world.js`, `game/src/audio.js`, `game/src/render.js`, `game/src/shots.js`, `game/src/main.js`, `main.ts`, `serve.ts`, `LICENSE`, `shots.json`, `tests/world.test.mjs`, `scripts/shoot.py` (Playwright screenshots), `screenshots/1-action.jpg`, `screenshots/2-title.jpg`, `screenshots/3-wave.jpg`, `screenshots/4-gameover.jpg`.
- Copy unchanged: `vendor/makefun-game.ts` (from the kit).
- Test: `tests/world.test.mjs` (node --test, stdlib only).

---

### Task 1: Scaffold the repo + config + RNG

**Files:**
- Create: `game/src/config.js`, `game/src/random.js`, `LICENSE`, `serve.ts`, `.gitignore`
- Test: none (config/RNG covered by Task 3 tests)

**Interfaces:**
- Consumes: nothing.
- Produces: `FIELD {width:1280,height:720}`, `STEP=1/60`, `PALETTE`, `SHIP/ROCK/CORE/BULLET/DASH/WAVE` tuning, `createRandom(seed)->()=>number` (mulberry32).

- [ ] **Step 1: Write config.js** — field 1280x720; ship radius/speed/dash; rock sizes/speeds; core size/value; bullet speed/rate; wave scaling; chain window; palette (navy field, cyan ship, amber cores, red-orange rocks, white text); BEST_KEY 'void-harvest.best'.
- [ ] **Step 2: Write random.js** — mulberry32 `createRandom(seed)`.
- [ ] **Step 3: Write LICENSE (MIT)** and copy `serve.ts` from the kit (dev server, unchanged in shape).
- [ ] **Step 4: git init + first commit** — `git init`, local user lmx4727, commit scaffold.

### Task 2: Input (keyboard + mouse)

**Files:**
- Create: `game/src/input.js`
- Test: manual via play-test (Task 8).

**Interfaces:**
- Consumes: nothing.
- Produces: `createInput(canvas)` -> `{ thrust() -> {x,y}, aim() -> {x,y}, firing() -> bool, takeActions() -> flags }`; `ACTION_CONFIRM`, `ACTION_PAUSE`, `ACTION_DASH`.

- [ ] **Step 1: Write input.js** — WASD/arrows held = thrust vector (normalised); mouse position tracked on the canvas (aim); mouse down / Space held = firing; Space keydown (non-repeat) = dash action; Enter/Space/click = confirm; P/Escape = pause; blur clears held keys; one-shot actions queued as flags, taken once.
- [ ] **Step 2: Verify by loading the page later (Task 8)** — no standalone test; input is exercised by the play-test.

### Task 3: World (rules/state) + unit tests

**Files:**
- Create: `game/src/world.js`, `tests/world.test.mjs`
- Test: `tests/world.test.mjs`

**Interfaces:**
- Consumes: `createRandom` (config), `FIELD`, `STEP`, tuning from config.js.
- Produces: `createWorld(random)` -> `{ state, reset, step }`; `state` holds ship, rocks[], shards[], cores[], bullets[], particles[], score, chain, chainTimer, lives, wave, waveState, kills, causeOfDeath; `step(dt, input)` returns event flags `EVENT_HIT, EVENT_CORE, EVENT_NEAR_MISS, EVENT_WAVE_CLEAR, EVENT_OVER`.

- [ ] **Step 1: Write the failing tests** — `tests/world.test.mjs` (node:test): rock hit costs a life and sets causeOfDeath 'asteroid'; core pickup adds 50 x chain and raises chain; chain resets on hit; near-miss pays +25 x chain once per rock; dash grants 0.35 s invulnerability and 2.5 s cooldown; big rock splits into 2 shards on bullet hit; wave increments after clearing, spawning the next pattern; 3rd hit ends the game (EVENT_OVER); ship cannot leave the field.
- [ ] **Step 2: Run tests to verify they fail** — `node --test tests/world.test.mjs`, expect fail (world.js missing).
- [ ] **Step 3: Implement world.js** — pooled entities (no allocation after boot); ship thrust + drag; bullets (rate-limited, aimed at mouse); rocks drift/rotate, spawn per wave pattern (ring/stream/cross/spiral); cores drift in on a timer; collisions circle-based; chain window 4 s; near-miss detection (passed within 26 px without touching); wave clear when rocks+shards are 0 → bonus + banner → next wave.
- [ ] **Step 4: Run tests, expect PASS** — `node --test tests/world.test.mjs`.
- [ ] **Step 5: Commit.**

### Task 4: Renderer (field, sprites, HUD, panels)

**Files:**
- Create: `game/src/render.js`
- Test: visual via screenshots (Task 8).

**Interfaces:**
- Consumes: `state` from world.js, `FIELD`, `PALETTE`.
- Produces: `createRenderer(canvas)` -> `{ draw(state, screen, best) }`; screens `SCREEN_TITLE/PLAY/PAUSED/OVER`.

- [ ] **Step 1: Write render.js** — scale 1280x720 field to window, centre; starfield (seeded, static) + nebula blobs; vector sprites: ship dart + flame, jagged rock polygon + craters, rotating diamond core + glow, bolt bullets, particles (sparks, shockwave ring); HUD: "WAVE n — PATTERN" top-left, "SCORE 000000" top-centre large, lives as ship icons top-right; chain meter under score when chain > 1; dash cooldown bar under ship; panels: title (name, one rule line, controls, best), paused, game over (final score, best, wave reached, cause, "Press R to play again").
- [ ] **Step 2: Verify visually in Task 8 screenshots.**

### Task 5: Audio (synth effects)

**Files:**
- Create: `game/src/audio.js`
- Test: manual (no audio in headless screenshots; check no console errors).

**Interfaces:**
- Consumes: nothing (WebAudio only).
- Produces: `createAudio()` -> `{ shoot(), pickup(chain), explosion(big), dash(), waveStart(), hit(), gameOver(), resume() }`; lazy AudioContext on first user gesture; muted when context unavailable.

- [ ] **Step 1: Write audio.js** — oscillator blips (shoot: square 880→440 Hz 0.06 s; pickup: sine arpeggio rising with chain; explosion: noise buffer + lowpass, 0.3 s; dash: filtered noise sweep; hit: harsh saw 110 Hz; waveStart: two-note chime; gameOver: descending line). Master gain 0.15.
- [ ] **Step 2: Wire into main.js events (Task 6).**

### Task 6: Main loop + screens + shot staging

**Files:**
- Create: `game/src/main.js`, `game/src/shots.js`, `game/index.html`, `shots.json`
- Test: Task 8 play-test.

**Interfaces:**
- Consumes: world, renderer, input, audio; `?seed=N`, `?shot=start|play|wave|end`.
- Produces: a playable page; `window.__shotReady` set after the staged scene paints twice.

- [ ] **Step 1: Write main.js** — boot; fixed-step accumulator loop (MAX_FRAME 0.25); screens title/play/paused/over; startGame/endGame/restart; visibilitychange pauses; best score in localStorage; announce via aria-live status; dash on Space action; R restarts from over/paused instantly.
- [ ] **Step 2: Write shots.js** — `stageShot(name, world)`: start = 5 s harmless backdrop + title; play = autopilot 26 s (dodge + chase cores + shoot nearest rock), screen play; wave = autopilot to wave 4 mid-fight (seeded, forced wave state); end = short-horizon autopilot until game over (cap 600 s), screen over. Return {screen, best}.
- [ ] **Step 3: Write index.html** — canvas + status line, loads `./src/main.js` as a module; no external references.
- [ ] **Step 4: Write shots.json** — the four shot queries.
- [ ] **Step 5: Commit.**

### Task 7: Entrypoint main.ts + dossier check

**Files:**
- Create: `main.ts`; copy unchanged: `vendor/makefun-game.ts`
- Test: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`

**Interfaces:**
- Consumes: `vendor/makefun-game.ts` (`buildDossier`, `DossierError`, caps).
- Produces: `/output` (or $MAKEFUN_OUTPUT_DIR) with game/, screenshots/, dossier.json.

- [ ] **Step 1: Write main.ts fresh** (own wording/structure, same job as the starter's): copy game/ + screenshots/ to out, build dossier with the scorer's caps, print every refusal on failure and exit 1.
- [ ] **Step 2: Copy vendor/makefun-game.ts unchanged** (verify sha256 matches the kit's).
- [ ] **Step 3: Run main.ts locally** — expect dossier.json written, no refusals; inspect dossier.json (Game block, source list).
- [ ] **Step 4: Commit.**

### Task 8: Play-test + screenshots (webapp-testing)

**Files:**
- Create: `scripts/shoot.py`, `screenshots/*.jpg`
- Test: the script itself.

**Interfaces:**
- Consumes: `serve.ts` (or python http.server) + Playwright Chromium.
- Produces: 4 JPEGs in screenshots/ (1280x720, ≤256 KiB each), console-error-free runs.

- [ ] **Step 1: Write scripts/shoot.py** — serve game/ on localhost; for each shot in shots.json: goto `?shot=...&seed=1`, wait for `window.__shotReady`, screenshot 1280x720 JPEG quality 85; also load the plain page, press Space, hold keys, click, assert no console errors and the game reaches play; resize to 900x600 and re-screenshot (HUD check).
- [ ] **Step 2: Run it, inspect all 4 screenshots** (read the images) — HUD complete in each (score top, lives corner, wave number; game over shows final score); fix render/world bugs found; re-shoot.
- [ ] **Step 3: Commit.**

### Task 9: Code review + verification-before-completion

**Files:**
- Modify: whatever the review finds.
- Test: re-run `node --test tests/world.test.mjs` + re-shoot if render changed.

- [ ] **Step 1: Self code-review** (requesting-code-review + code-review): read every game file; check originality (no copied names/art), no external references (grep http/https in game/), file sizes, screenshot caps.
- [ ] **Step 2: verification-before-completion checklist** — gate caps, dossier matches, screenshots real renders, repo public + LICENSE + created after opening, no secrets.
- [ ] **Step 3: Commit fixes.**

### Task 10: GitHub repo + push

**Files:** (none new; the repo itself)
- Test: repo visible at https://github.com/lmx4727/makefun-arcade-game, commit SHA recorded.

- [ ] **Step 1: Create public repo lmx4727/makefun-arcade-game** via the GitHub connector (create_repository).
- [ ] **Step 2: Push the full history** (push_files per snapshot-push.md, or git remote + push if a token route exists) — verify the pushed tree matches the work dir and the commit SHA.
- [ ] **Step 3: Record the full 40-char SHA in SESSION.md.**

### Task 11: Bundle (dry-run first) + check + submit

**Files:** `/tmp/arcade-bundle.tar.gz`
- Test: `node cli/makefun.mjs check --kit . --repo <work-dir> --transcripts /tmp/arcade-bundle.tar.gz` must pass.

- [ ] **Step 1: Bundle dry-run** — `bundle --dry-run` with the parent's flags; confirm SESSION.md is accepted as a session and the file list is right.
- [ ] **Step 2: Bundle for real** to /tmp/arcade-bundle.tar.gz (with the --redact flags).
- [ ] **Step 3: Run check** — fix any failed check, re-bundle if needed.
- [ ] **Step 4: Submit** with the parent's command (repo-url, commit SHA, title "VOID HARVEST", bundle, keypair). On failure read the error, fix, retry at most twice.
- [ ] **Step 5: Record submission id/status in SESSION.md and report.**

## Self-Review

- Spec coverage: every user story maps to a task (1→6, 2→2, 3→3, 4→3, 5→3, 6→3, 7→3, 8→4, 9→3+4, 10→6, 11→5, 12→6, 13→6, 14→8, 15→1-4 file split).
- Step scan: each step names one action + its check.
- Type consistency: event flags, screen names, and function names are fixed in Task 3/4/6 interfaces and reused verbatim.
- Review Focus: each of the five failure modes has a test in Task 3 or Task 8.
- Proportion: plan is shorter than the code it describes; code bodies are not in the plan.
