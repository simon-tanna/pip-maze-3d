# Spec: Milestone 2, spikes, dual keys and the first mummy

Status: ready to split
Map: [Doom Maze 3D, the way to milestone 2](../m2-map/map.md)
Builds on: [Milestone 1, the vertical slice](../m1-slice/spec.md). Everything M1 settled holds unless this spec says otherwise.

Validation, two rounds, both on 2026-12-06:

- **Round 1** (4 lenses): REVISE, with 4 blocks-start Majors.
- **Round 2** (2 instances over the 4 lenses): REVISE, with 1 blocks-start Major (ticket 03 had to own the route fixtures and a last-level override).
- This revision applies every round-2 finding. No round 3 was run: the remaining fixes were concrete and are tracked here.

## Goal

Levels 0–4, generated exactly as v2 generates them, plus wall spikes (ADR 0003), walked in third person on a desktop keyboard. Floor and wall spikes arrive at level 2. Dual keys are exercised from level 3. The **first mummy** patrols level 4. Opening level 4's chest irises into the end card, which restarts the run.

Rules are v2's except where an ADR says otherwise. M2 has three such exceptions:

- wall spikes (ADR 0003);
- mummies blind to blades (ADR 0004);
- the mummy killing on contact (ADR 0005).

Every value tagged "preset" comes from a human-tuned prototype and is a **starting value** for `src/render/look/`.

## Prerequisites (outside this spec)

None. The core ports the map left outside it are tickets here:

- the spike half of `HAZARD_TIMING` (04);
- `grid-path` (05);
- the wall spike post-pass (06);
- a tick-driven `mummy-ai` (08).

The M1 `ready-for-human` sign-offs (02, 09, 11–15, 17) run in parallel and don't block this spec. Two M2 tickets touch what those sign-offs judge:

- Ticket 01 must leave the image **pixel-identical** or it doesn't merge.
- Ticket 02 is an **intended** visual change. It recaptures M1 ticket 12's images and leaves a note on that ticket for its sign-off.

## Decisions this spec builds on

Read the ticket for detail. This spec doesn't restate them.

- **Spikes:** [How does the spike read and telegraph in 3D?](../m2-map/issues/01-spike-in-3d.md), ADR 0003. The look: [Spike look prototype](../m2-map/issues/07-spike-look-prototype.md) (preset JSON).
- **Mummy rules:** [How does a mummy avoid the contact blade?](../m2-map/issues/02-mummy-blade-avoidance.md) (ADR 0004) and [What kills: mummy meets hero by tile or by contact?](../m2-map/issues/03-mummy-kill-rule.md) (ADR 0005).
- **Mummy presentation:**
  - [What is the mummy in 3D?](../m2-map/issues/04-mummy-in-3d.md)
  - the [Mummy look prototype](../m2-map/issues/10-mummy-look-prototype.md) (preset JSON → `look/mummy.ts`)
  - readability: [Does the player see a mummy before it sees them?](../m2-map/issues/08-mummy-readability.md)
  - the kill beat: [Does a mummy kill get its own death beat?](../m2-map/issues/09-death-by-mummy.md)
- **Frame budget:** [What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](../m2-map/issues/05-frame-budget.md). Read its correction comment first: it recorded the wrong composer target.
- **Pool slots:** [Do levels 2–4's flames make the pool slots pop?](../m2-map/issues/11-flame-pool-load.md)
- **Human calls made while writing this spec (2026-12-06):**
  - The key-2 reveal stays at v2 parity.
  - Mummies freeze in `leaving`.
  - Wall spikes on the route round to nearest, matching v2's own route split.

## Design

### Scope and run

- **Levels.** Index 0–4 (`LEVEL_CONFIGS[0..4]`).
  - Levels 2–4 add `spike`. Levels 3–4 have two keys. Level 4 has one mummy.
  - `SLICE_LEVELS` becomes 5, and `?level=` accepts 0–4.
  - The director's `lastLevel` follows `SLICE_LEVELS`, so the end card comes after level 4. The card keeps "END OF SLICE" and its restart rule.
  - **Dev-only `?last=N`** (0–4) overrides `lastLevel` through `createGameState({ lastLevel })`. M1's end-card, unpinned-restart and memory e2e keep their short 0 → 1 journeys with `?last=1`. It is stripped from production with the rest of the dev tooling.
- **Dual keys (now exercised).** M1's code is unchanged. The 3D reveal stays at v2 parity:
  - When key 1 is collected, key 2 appears on its tile with the existing `keyAppeared` fade-in and sparkle.
  - The HUD shows two slots from level 3.
  - There is no toast and no edge marker.
- **Out:**
  - levels 5–8, and more than one mummy at a time;
  - the shell (Title / Player / Win scenes, `player-db`, character select);
  - touch and the d-pad;
  - Tutorial, and Arena / boss;
  - audio;
  - per-hazard mummy deaths.
- **Rejected by the map. Don't build:**
  - vine culling;
  - camera threat lead, or a south bias toward mummies;
  - in-view-first pool ranking;
  - a mummy intro beat;
  - a grab clip, lunge or camera beat on a mummy kill;
  - edge markers for patrolling mummies;
  - a floor decal or a light for spikes;
  - half-resolution bloom;
  - a static shadow map.
- **Deploys.** Production (`pnpm run deploy`) holds until the acceptance ticket. Every ticket before it goes to `pnpm run deploy:preview` only.

### Simulation (`src/core`, `src/game`)

- **Time.** Everything runs on simulation milliseconds in M1's fixed ticks.
  - The level clock (`levelMs`) starts at 0 when `entering` begins and stops in `leaving`.
  - Hazards and mummies run on it, so mummies freeze when the chest opens. That's a presentation-only difference from v2, which let them walk on with no target.
  - Hit-stop skips whole ticks, so mummies freeze with everything else. That's v2 parity: `fx.hitStop` zeroes Phaser's timer scale.

#### Spikes (`@core/hazards`)

- **Timing.** Port v2's spike half of `HAZARD_TIMING` unchanged: `spikeRise: 150`, `spikeUp: 2000`, `spikeOff: 2000`, sharing `telegraph: 500`.
  - `SPIKE_CYCLE` = 4800.
  - `spikeState(t, phase)` returns `'off' | 'telegraph' | 'rise' | 'up' | 'retract'`, with the phase as a start delay. `spikeClock(t, phase)` gives in-state progress.
  - Phases come from `flamePhase(seed, tile, SPIKE_CYCLE)`.
- **Floor spike rule (v2 parity).** Lethal over its whole tile only while `up`.
  - It's checked against the hero's logical tile on landing and at go-live (entering `up`).
  - The gates are the flame's: grace, `dying`, `ignoreHazards`, and only while `playing`.
  - Grace ending re-checks nothing.
- **Wall spike rule (ADR 0003).** Identical to the floor spike.
- **One path.** Flames, floor spikes and wall spikes share one whole-tile hazard path. Each kind supplies its state function and lethal state.
- **Events.** `hazardLive.type` widens to `'flame' | 'floorSpike' | 'wallSpike'`.
- **The death payload.** `died.hazard` widens to include `floorSpike` and `wallSpike` in ticket 04. Ticket 09 replaces it with `died.cause`.

#### Wall spike placement (`@core/generator`, ADR 0003)

- **Type.** A new `Trap` member, `WallSpikeTrap { type: 'wallSpike'; col; row; axis: 'ns' | 'ew' }`.
  - It sits outside `StaticTrapType`, so `LevelConfig.trapTypes` can never name it.
  - Exhaustive switches handle it.
- **When it runs.** A post-pass in `generateLevel`, on every level it returns, after the best candidate is chosen.
  - It draws from `mulberry32(seed ^ WALL_SPIKE_SALT)`, where `seed` is the **level seed** (`generateLevel`'s argument), not `seed + attempt`.
  - The wall spikes are appended to `traps`.
- **Count.** Equal to the level's floor spike count (zero on levels 0–1). If fewer tiles are eligible, place as many as fit, never zero when one fits.
- **Eligible tile.** Floor with walls on both sides of one axis. It:
  - holds no trap, start, chest, key or coin;
  - isn't within `SPAWN_SAFE_RADIUS` (BFS) of the start;
  - isn't a patrol tile or inside a patrol margin, recomputed from each mummy's `patrolCols` exactly as `generateOnce` builds it;
  - isn't orthogonally next to another hazard, the pass's own earlier placements included.
- **Spread.**
  - **The route** is `safeRoute(map, levelStops, patrolTiles)`.
  - `Math.round(0.6 · count)` go on the route (human, matching v2's own split), keeping `REST_GAP` against every hazard, measured through route-visit indices as `hasRest` does.
  - The rest go off it. If on-route tiles run out, the remainder goes off-route.
  - On-route candidates are enumerated in route-visit order, off-route candidates in row-major order, before the salted shuffle.
- **Fairness, without environment branching in core.**
  - `generateLevel` stays environment-free. It returns the level with a `wallSpikesDropped` flag: set when the pass turned a level that was fair before it into an unfair one, in which case the level comes back without its wall spikes.
  - An already-unfair fallback (generator.ts's last resort, which no seed has reached) is left as v2 returns it.
  - The director, in `src/game`, throws on the flag in dev and tests, and logs a warning in production, through an injected `dev` flag.
  - Unit-test both paths.
- **Fixtures and tests.**
  - v2's baseline passes with wall spikes filtered out.
  - A new `tests/fixtures/generator-wall-spikes.json` (from `scripts/make-generator-fixtures.mjs`) pins them, `axis` included, for levels 2–4 over the baseline's seeds.
  - Unit tests over level 2–4 seeds: no tile holds two hazards, and none is inside the spawn safe zone.
  - A synthetic map with fewer eligible tiles than the count places as many as fit.
- **Downstream.**
  - The v2 decor parity test compares with v2's output minus wall-spike tiles.
  - New checks assert that decor and vine spans keep off wall spikes, and that vines keep clear of the tile south of each one.
  - Ticket 06 regenerates the level 2–4 route `hazards` lists that ticket 03 wrote.

#### Kill order and death cause (`src/game/sim.ts`)

- **Death cause.** One type, `DeathCause = { kind: 'flame' | 'floorSpike' | 'wallSpike' | 'blade' | 'mummy'; from?: WorldXZ }`.
  - It's carried by `died.cause` (replacing `died.hazard`) and by `sim.heroDeathCause()`.
  - Only a mummy kill sets `from`: the killing mummy's mid-step position on the kill tick.
  - The consumers to update: `tests/e2e/blades-kill.spec.ts`, `tests/e2e/acceptance.spec.ts`, `tests/unit/sim-blades.test.ts`, and `src/render/fx.ts`.
- **Tick order (fixed, unit-tested).** M1's precedence (kills before pickups) holds. In each `update`:
  1. Advance `levelMs` and the hero's death timers.
  2. Advance hazard states and fire this tick's go-lives. Each kills the hero (gated) and every mummy on its tile.
  3. Tick each live mummy in trap order: periods, step starts and landings, `onStep` deaths, and the landing's hero re-check.
  4. Contact pass at this tick's positions: blades against the hero, blades against each mummy, then each mummy against the hero.
  5. The hero's step and landing (hazards, then pickups), then input. Skipped while dying.
  - Steps 1–4 run every tick whatever the hero's state: M1's early returns while dying and after a kill are removed. Only the hero's own kill checks are gated.
  - The first hero kill in a tick wins and sets the cause. Mummy deaths that tick still happen.

- **Tests:**
  - A chest landing on the same tick as a go-live, blade contact or (once mummies exist) mummy contact resolves as death.
  - A key landing and a contact kill on the same tick: the key isn't collected.
  - M1's chest/death and blade-before-landing tests stay green.
  - Ticket 10 adds: a mummy dies on a go-live during the hero's dying window.

#### Mummies (`@core/grid-path`, `@core/mummy-ai`, `src/game/sim.ts`)

- **`grid-path`.** Port v2's `lib/grid-path.js` test-first, with typed arrays:
  - BFS step, with the goal tile exempt from the blocked test;
  - the distance field;
  - Bresenham line of sight.

  The generator keeps its own `bfsPath` and `tilesWithin`.

- **`mummy-ai`, tick-driven.** `createMummy(trap, ctx)` → `tick(levelMs)`. A pure state machine: no tweens, and no timers outside the tick.
  - **Values.** v2's, unchanged: `MUMMY_TIMING` (patrolTick 600, patrolStep 400, alert 350, chaseTick 450, chaseStep 300, searchTick 150, search 1200), `MUMMY_SIGHT` 5 (Bresenham LOS) and `MUMMY_LEASH` 10. Each is a whole number of 1/60 s ticks.
  - **Periods (Phaser timer semantics).**
    - Entering a state restarts its period at that tick, and the first boundary fires one full period later. Loops carry overshoot.
    - The first patrol tick comes 600 ms after level start, or after the return tick that finds the mummy home. A bounce tick reverses direction and takes no step, so a mummy spawned at the east end of its patrol takes its first step at 1200 ms.
    - The first chase step comes 800 ms after the spot (alert 350, then one chase tick).
    - The first return step comes 600 ms after search ends.
  - **Steps.**
    - A step takes its destination tile at step start.
    - It exposes `{ from, to, startMs, durationMs }` and `facing`. Contact uses tick-time progress.
    - `sim.mummyPosition(index, alpha)` mirrors `heroPosition` for the view.
    - `index` is the trap-order index and stays stable after deaths.
  - **`ctx`:**
    - `map`, `pathfinder`
    - `hero()`: `{ col, row }`, or null while the hero is dying
    - `isLiveForMummy(col, row)`: a flame `on` or a spike `up`; never a blade
    - `safeZone`: `tilesWithin(map, start, SPAWN_SAFE_RADIUS)`
  - **`avoid` is v2's minus the blade clause (ADR 0004).**
    - It vetoes intermediate path tiles that are in the safe zone or live now. The goal tile is exempt. Patrol steps don't consult it.
    - A cached next step that turns live triggers a repath, unless it's the route's last step.
    - Blade tiles are ordinary floor.
  - It emits state changes for the view.
- **The parity oracle.**
  - Ticket 08 first tries to run v2's controller under a stub scene and clock and record `tests/fixtures/mummy-baseline.json`: traces for a few seeds and scripted hero paths.
  - If that's impractical, it records the gap as accepted risk on the ticket and falls back to scripted scenarios read from v2's source.
  - Either way, these scenarios are tested:
    - the patrol bounce, including an east-end spawn;
    - alert on LOS within 5;
    - the first chase step at 800 ms;
    - chase to the last-seen tile;
    - search 1200 ms, then return home;
    - the first patrol tick after arriving home;
    - the leash break;
    - no-path → search → return;
    - the safe zone holding a mummy off;
    - a live intermediate tile refused;
    - a live goal tile walked onto;
    - targeting through grace;
    - searching at the kill spot.
- **Rule-change tests:**
  - ADR 0004: a mummy paths onto a blade tile with no veto and no repath.
  - ADR 0005: contact catches a head-on swap and never fires between orthogonal or diagonal neighbours.
- **Mummy deaths.** A mummy dies when:
  - it lands on a live whole-tile hazard (`onStep`, its logical tile);
  - a whole-tile hazard goes live on its logical tile (the step destination, taken at step start);
  - blade contact touches its `BODY_CAPSULE` mid-step, with no grace.

  A dead mummy stops ticking. `mummyDied` carries its last position for the crumble.

- **Mummy landings re-check the hero (strict v2 parity).** When a mummy lands and survives, the hero is re-checked against **flames only** (v2's `checkHazards`), with the usual gates. v2 never re-checked spikes there, and neither does this.
  - Unit tests: a surviving landing kills a hero standing in a live flame after grace; a dying landing doesn't re-check; a hero on a live spike isn't re-checked.
- **Hero–mummy contact (ADR 0005).**
  - Every tick, the hero dies when their XZ centre and a live mummy's, both mid-step, are under 0.8 m apart.
  - The gates are v2 parity: grace, `dying`, `playing`.
  - The mummy keeps targeting through grace and keeps its state after a kill.
- **Events.**
  - `mummyState { index, state, atMs }`
  - `mummyDied { index, atMs, position: WorldXZ, cause: Exclude<DeathCause['kind'], 'mummy'> }`
- **Dev sim (`__game.sim`).**
  - Read-only `mummies()` (index, state, from/to, progress, facing, alive) and `spikes()`.
  - `hazardsOff(true)` also stops mummies killing the hero.
  - `mummiesOff(bool)` removes level mummies.
- **Tests:**
  - Two sims on the same level and input produce identical mummy traces.
  - Hit-stop freezes mummies.
  - A headless blade lure: a hero standing beyond a blade draws a chasing mummy across it until it dies, on a seed found by search and pinned in the test.

### State machine

Unchanged except `lastLevel` (4, or dev `?last`). Per-level spike and mummy views register with the per-level teardown. Mummy controllers belong to the sim's level and are rebuilt on `building`.

- **Programs at boot.** Every spike and mummy view, greybox ones included, builds its prototype at creation and passes it to `warmOnce`, as the blade and flame views do.
  - Unit test (Node): each view warms at creation, and an empty view holds every material and program key a full one holds (the `flames-view.test.ts` proxy).
  - E2e (SwiftShader, `?level=4`): no rig-guard violation, and programs at the post-boot baseline after the build, a hero death and a mummy crumble.
  - Ticket 11 writes this e2e with the capsule. Ticket 17 re-runs it with the real model.

### Render (`src/render`)

- **Post chain (frame budget, corrected).**
  - **Why.** In three r187, `EffectComposer` starts with `readBuffer = renderTarget2`, and `RenderPass` draws into `readBuffer`. The shipped chain swaps twice a frame, so the scene and bloom's composite land in `renderTarget2` every frame. Map ticket 05's `renderTarget2.samples = 0` would strip the scene's MSAA instead.
  - **The intent stands:** MSAA on the scene only, with identical output.
  - **Mechanism:**
    - Construct the composer with the single-sample post target.
    - Dispose its clone, and assign a 4-sample scene target to `composer.renderTarget2` and `composer.readBuffer`.
    - Never call `reset()`.
    - The precompile keeps binding `readBuffer`, which is still the scene target.
    - Keep the swap count even: the vignette toggle keeps the pass enabled and forces its `offset` uniform to 0. At offset 0, `uv` is 0 and the shader returns the texel exactly. Darkness 0 would brighten the edges.
    - A test asserts that `composer.readBuffer` is the multisampled target before each render.
  - **Gate:**
    - `readPixels` comparisons of fixed frames, old chain against new, covering a flame, a pickup, a blade and a kit frame. Run them with the default chain and with the vignette off, on SwiftShader and on the `gpu` project (the comparison spec is added to its `testMatch`).
    - The real M1 capture specs (`tests/e2e/flame-captures.spec.ts`, `tests/e2e/vines-captures.spec.ts`, with `CAPTURE=1`) regenerated and byte-compared.
    - Zero tolerance.
  - **If identity can't be reached,** ticket 01 closes `wontfix`, records why in `docs/perf/frame-budget.md` and on map ticket 05, and that unblocks 02. M2 fits without it: level 4 is about 11.2 ms fenced.
  - **Otherwise,** re-run the ABBA bench, record the real figure (correcting the doc's `renderTarget2` wording), and update CLAUDE.md's renderer line: "the composer renders the scene into a 4-sample `HalfFloatType` target, and its post buffer is single-sample".
  - Bloom stays full resolution with 5 mips. The shadow map still refreshes every frame.
- **Lights (ticket 02, after 01).** It runs after 01 so that 01's pixel baseline predates this intended change.
  - `look.lights.poolSlots` goes from 4 to 6. The allocator is unchanged.
  - `poolsAtPeak` gains the two diagonals.
  - Update the "confirmed at 4" comment (`src/render/flame-pools.ts:3`), `tests/unit/look.test.ts` (`poolSlots`), the e2e light count (`render-foundation.spec.ts`: 7 → 9), CLAUDE.md's light-rig line, the M1 spec's light-rig wording, and `docs/perf/frame-budget.md` (+0.24 ms).
  - Recapture `docs/art/m1/12-*` and note it on M1 ticket 12.
  - Delete the `prototype/flame-pools` branch.
- **Spikes** (preset: the spike look prototype's JSON → `look/spike.ts`).
  - **Greybox (04, 07):** a box per tile coloured by state, with `warmOnce`.
  - **Real look (13, 14):** bpy `blender/scripts/build_spikes.py` → `public/models/hazards/spikes.glb`. Palette-keyed: cones `STEEL_LIGHT` (metalness 0.35, roughness 0.35), plate and frames `STEEL_DARK`. The nodes are:
    - `floor_plate`: 1.76 m, with a 0.07 × 0.07 raised frame;
    - `floor_cone`: r 0.115, 1.25 m, 4×4;
    - `wall_frame`: on a wall face, 1 cm proud, below `LIP_BOTTOM`, so the kit contract is unchanged;
    - `wall_cone`: r 0.08, 6 per side across 0.35–1.0 m, 0.16 m stagger, 0.95 m reach.
  - **`@render/spikes`.**
    - It draws both kinds from `sim.spikes()` and `spikeClock`.
    - One `InstancedMesh` per node, with capacity fixed at the max `trapCount` over `LEVEL_CONFIGS[0..4]` (17) per kind, times the cones per spike.
    - A wall spike's two sets face each other along its `axis`.
  - **Four states**, as map ticket 01 settled, with the preset's numbers:
    - **Off:** tips at `offProud` 0.015, with a cold glint.
    - **Telegraph:**
      - a 10% peek over 120 ms;
      - the frame heats `EMBER` → `FIRE_HOT` as emissive under bloom (`frameHeat` 0.55, `slotHeat` 1.6);
      - a 5 cm rumble at 22 Hz;
      - dust: 19 motes, 0.25 m, 1010 ms.
    - **Rise:** a 120 ms back-out pop (overshoot 1.4), holding until 150 ms.
    - **Retract:** back to peek, then a 120 ms sink, and a 470 ms cool (`heatWhileUp` 0.3).
  - No light and no decal. Dust goes through `fx.ts` in `SAND` / `STONE_LIGHT`.
  - Delete `prototype/spike-in-3d` after ticket 14.
- **Mummy** (preset: the mummy look prototype's JSON → `look/mummy.ts`).
  - **Greybox (11):** a 0.8 m × 2.1 m capsule coloured by state, moving through `mummyPosition`, with `warmOnce`.
  - **Shared character library (15):**
    - Pip's helpers move to `lib/character.py`.
    - `render_pip.py` becomes `render_character.py <name>`, with a pair shot.
    - `test_render_pip.py` (its file name and its import), `package.json`'s `assets:test` and `assets:render`, and CLAUDE.md's lines follow.
    - Pip's contract is unchanged, and `pip-glb.test.ts` stays green.
  - **The model (16):** bpy `build_mummy.py` → `public/models/characters/mummy.glb`, `profile="skinned"`, clips `idle, walk, chase, alert, search`. The 17 bones and the body, bandage, strip and palette-slot detail are as map tickets 04 (amended) and 10 settled. A `mummy-glb.test.ts` mirrors `pip-glb.test.ts`.
  - **In game (17):** `loadCharacter('characters/mummy')`, with one mixer per instance.
    - **Gait.** `walk`/`chase` clip time comes from step progress, with the feet planted through the stand and no crossfade to idle there. `alert` plays once over 350 ms, `search` loops 1.2 s, and `idle` covers other standing beats.
    - **Facing** is render-only, shortest arc, `turnMs` 150. On alert it turns to the hero over `alertTurnMs` 200.
    - **Eyes.** `CURSE` is the only emissive: patrol and return 1.85; alert ramping to 4.3 at 44% of 350 ms; chase 5.35; search fading to patrol over 1.2 s.
    - **Shading.** A `CURSE_DARK` rim (0.6, power 2.5), roughness 0.9, an `INK` blob, and it casts shadows.
    - **Crumble.** 300 ms from the kill time: it squashes to 40%, sinks 0.25 m and its eyes go out. 14 `LINEN`/`BONE` motes (0.15 m, 700 ms) go up. Then it hides. It pauses and replays with sim time.
    - **Unit tests:**
      - clip time against step progress;
      - shortest-arc facing and the alert turn;
      - the eye intensity per state over time;
      - crumble timing, and that it pauses with sim time.
    - Ticket 17 re-supplies the head and eye accessors that ticket 12's pops use.
  - Delete `prototype/mummy-in-3d` after ticket 18.
- **Death by mummy (ticket 19, map ticket 09).**
  - The hero rig reads the `DeathCause`. A mummy kill flashes `CURSE` at `look.hero.curseFlash` (1.6, range 0–1.99) over 80 ms, through a new `flashColor` uniform in the `hero-rim` patch. It's a uniform, so it adds no program.
  - The knockback runs 0.25 m along `hero − from`, falling back to opposite-facing within 0.05 m.
  - The `CURSE` flash goes through the same reduced-motion gate as the `CREAM` flash. M1 ticket 15's open decision covers both.
  - Expose the flash colour and strength through `__game`.
  - **Unit tests:**
    - a mummy approaching from behind knocks Pip away from it;
    - coincident centres fall back to opposite-facing;
    - the program key is unchanged.
  - **E2e on level 4:** a contact kill shows the `CURSE` flash.
  - Amend `palette.json`'s `$comment` reservation and the M1 art-direction issue. CLAUDE.md already carries the amendment.

### HUD and overlays (`src/ui`)

- **Projection contract.**
  - The existing `project(world: WorldXZ): ScreenPoint | null` is unchanged for its callers.
  - `main.ts` injects `projectPoint(p: { x; y; z }): { ndcX; ndcY; behind }` and a `canvasRect()` accessor.
  - A pure `src/ui` function, `edgePlacement(ndc, behind, rect, inset)`, flips behind-camera points and returns on-screen viewport CSS px or an edge position and angle. It's unit-tested.
  - The mummy view supplies head and eye world positions through an accessor `main.ts` passes in.
  - `src/ui` stays free of three.js and `@render`.
- **Tunables and colours.** `main.ts` injects `popSize`, `popRise`, `popMs`, `popLift`, `edgeInset` and `edgeSize`, as it does `look.hud`. Colours come from the CSS custom properties `--curse` and `--ink`.
- **Mummy pops.**
  - "!" on alert and "?" on search, at the head plus `popLift` (0.25 m).
  - The display font, a `CURSE` fill and a 5 px `INK` stroke, at 34 px.
  - They rise 28 px over 600 ms, Cubic-out, and fade.
  - They aren't depth-tested, so they show through walls.
- **Edge markers.**
  - An aware mummy (alert, chase or search) whose eyes are off-screen gets a marker on the canvas edge, on the ray from the centre. It shows the pop's mark plus a chevron (`edgeInset` 34, `edgeSize` 34).
  - It hands over to the in-world pop once the mummy is in frame. A patrolling mummy gets none.
- **Reduced motion.** Pops fade without rising. Markers don't animate.
- **Unit tests:**
  - the marker rule (aware and off-screen → marker; patrol → none; hand-over in frame);
  - pop placement and timing, including reduced motion.

### Dev tooling

- The ground-truth overlay (`G`) adds live spike tiles and each live mummy's contact circle (r 0.8 m).
- The `look` panel gains `spike` (ticket 04) and `mummy` (ticket 11) domains.
- `__game` adds `sim.mummies()`, `sim.spikes()`, `sim.mummiesOff()`, `sim.heroDeathCause()` and the hero's flash observable.
- Dev `?last=N` (ticket 03).
- All of it is stripped from production.

### Acceptance

- **Per-ticket green:** `pnpm check` and `pnpm test:e2e`, plus `pnpm assets:test` for any ticket that touches `blender/scripts` (13–16, 18). Each ticket lists the existing tests whose expectations it changes on purpose.
- **Scripted e2e, owned by the ticket that ships each capability, on pinned seeds:**
  - **03:**
    - the fixture gains a `key2` leg type and level 2–4 routes with their `hazards` lists, proven by `e2e-routes.test.ts`;
    - M1's end-card, restart and memory specs move to `?last=1`;
    - a new spec pins `?level=4` for the real end card and its restart;
    - level 3: two key slots; key 2 revealed after key 1; die holding key 1, then key 1 is back and key 2 is hidden; collect both keys; chest.
  - **04:** level 2, die on a known floor spike while `up`, and respawn.
  - **07:** die on a known wall spike.
  - **11:** level 4:
    - a contact kill (cause `mummy`);
    - a mummy lured onto a flame dies (`mummyDied.cause` = flame);
    - the programs e2e.
  - **19:** the `CURSE` flash on a contact kill.
- **Ticket 20, acceptance:** the full suite, the NFR measurements, the playtest and collecting the sign-offs.
- **The human plays levels 0–4** on the MacBook (M3) at 1080p, DPR 1, bloom on, in Chromium, plus one full run in Safari.
  - They sign off `look/spike.ts`, `look/mummy.ts`, the mummy's v1 model (a pair-shot review, before ticket 18 starts), its fidelity pass, and `curseFlash`.
- **Playtest checks.** Each is recorded on ticket 20 with its measure and a verdict. The threshold is the human's call, and a fail gets a follow-up ticket.
  - **Wall-spike difficulty:** deaths per level over a full levels 2–4 run, and hazards on the route per level, against v2's.
  - **Self-thinning (ADR 0004):** a headless sim harness (ticket 10) walks the hero along the fair route (start → keys → chest), with `hazardsOff` for the hero and no deliberate lure, on 100 level-4 seeds. It reports:
    - the share of seeds where the mummy ever leaves patrol;
    - the share where it dies on a blade within 60 s, split by state (chase or return).
  - **Key 2:** time from the key-1 pickup to the key-2 pickup on levels 3 and 4, against that leg's route length.
  - **Edge markers:** off-screen alerts seen, and whether the player reacted before contact.
- **First-coin hitch.** Recheck once with a fresh browser per pass. If it shows on a first boot, it gets a follow-up ticket outside M2.

### Non-functional requirements

- **Frame time.** p95 ≤ 16.7 ms over a full run of levels 0–4, transitions included. This is a soft gate, as in M1.
  - Ticket 18 adds a level-4 bench pass and measures the mummy's fidelity mesh against its 0.5 ms budget, ABBA.
  - An overrun is recorded on ticket 20 with a follow-up, and doesn't block sign-off.
- **Programs.** At the post-boot baseline through all five levels, deaths and crumbles included (the e2e above).
- **Load.** `loading` to first `playing` under 3 s on the MacBook (M3), both new GLBs included. Measured through `__game`, as the median of three warm reloads.
- **Memory.** `renderer.info.memory` returns to its level-0 baseline after a pinned level 3 → 4 → restart cycle (ticket 11's e2e).
- **Determinism.** A pinned `(seed, level)` replays identically, mummy paths included, whatever the length of `building` (ticket 10's test).
- **Browsers.** Chromium and Safari on macOS. E2e runs on Chromium only.

## Issues

Tickets live in [`issues/`](issues/), in three phases:

- **Greybox spine (01–12).** Plays all five levels with greybox spikes and a capsule mummy.
- **Art and feel (13–19).**
- **Acceptance (20).**

**Unblocking rule (from M1).** A ticket with a human sign-off checkbox is _agent-complete_ when every other box is ticked, and that unblocks its dependents. The sign-off is a dated line under `## Comments`, and it gates only ticket 20, with one exception: ticket 18 waits for ticket 16's pair-shot sign-off. Batch the sign-offs for 13, 14, 18 and 19.

**Critical path:** 05 → 08 → 10 → 11 → 17 → 18 → 20, joined at 10 by 03 → 04 → 07 → 09. Start with 01, 03, 05 and 15.

**Merge hotspots.** Tickets touching the same one need a rebase plan:

- `src/game/sim.ts`;
- `src/main.ts`;
- `src/render/look/index.ts`;
- `tests/e2e/fixtures/routes.ts`;
- `src/render/spikes.ts`;
- the `Trap` union in `generator.ts`.

**Sizes** are against one ~100K-token agent session: S is well under, M fills most of it, and L is the most one session should take.

| #   | Ticket                                                                     | Blocked by        | Size | HITL     |
| --- | -------------------------------------------------------------------------- | ----------------- | ---- | -------- |
| 01  | [Single-sample post buffer, pixel-identical](issues/01-post-buffer.md)     | –                 | M    | –        |
| 02  | [Six flame-pool slots](issues/02-six-pool-slots.md)                        | 01                | S    | –        |
| 03  | [Play levels 0–4 to the end card](issues/03-open-levels.md)                | –                 | M    | –        |
| 04  | [Floor spikes kill](issues/04-floor-spikes-kill.md)                        | 03                | M    | –        |
| 05  | [Port grid-path](issues/05-port-grid-path.md)                              | –                 | S    | –        |
| 06  | [Place wall spikes in the generator](issues/06-wall-spike-placement.md)    | 03                | M    | –        |
| 07  | [Wall spikes kill](issues/07-wall-spikes-kill.md)                          | 04, 06            | S    | –        |
| 08  | [Port mummy-ai as a tick-driven state machine](issues/08-port-mummy-ai.md) | 05                | L    | –        |
| 09  | [Kill order and death cause](issues/09-kill-order.md)                      | 07                | M    | –        |
| 10  | [Mummies in the simulation](issues/10-mummies-in-the-sim.md)               | 08, 09            | L    | –        |
| 11  | [The capsule mummy on level 4](issues/11-capsule-mummy.md)                 | 10                | M    | –        |
| 12  | [Mummy pops and edge markers](issues/12-pops-and-markers.md)               | 11                | M    | –        |
| 13  | [Floor spike look](issues/13-floor-spike-look.md)                          | 07                | M    | sign-off |
| 14  | [Wall spike look](issues/14-wall-spike-look.md)                            | 13                | M    | sign-off |
| 15  | [Shared character lib and render_character](issues/15-character-lib.md)    | –                 | S    | –        |
| 16  | [Mummy v1 model](issues/16-mummy-model.md)                                 | 15                | L    | sign-off |
| 17  | [The mummy model in game](issues/17-mummy-in-game.md)                      | 11, 16            | L    | –        |
| 18  | [Mummy fidelity pass and level-4 bench](issues/18-mummy-fidelity.md)       | 16 (sign-off), 17 | M    | sign-off |
| 19  | [Death by mummy](issues/19-death-by-mummy.md)                              | 11                | S    | sign-off |
| 20  | [Acceptance](issues/20-acceptance.md)                                      | all               | S    | yes      |

### Requirement owners

The spec text names most owners inline. These are the ones a split could drop:

| Requirement                                                                                                                                                   | Ticket |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `?last=N`, route fixture `key2` legs and level 2–4 routes, dual-key e2e, M1 e2e moved to `?last=1`                                                            | 03     |
| `spikeState`/`spikeClock`, the shared whole-tile path, `hazardLive`/`died.hazard` widened, `look/spike.ts`, greybox floor view, overlay spikes                | 04     |
| Wall-spike route `hazards` regenerated, decor parity minus wall spikes                                                                                        | 06     |
| `DeathCause`, `died.cause`, the tick-order rewrite and its tests, `heroDeathCause()`                                                                          | 09     |
| Mummy deaths, contact, landing re-check, events, `mummies()`/`mummiesOff`, `mummyPosition`, determinism, hit-stop and blade-lure tests, self-thinning harness | 10     |
| Capsule view, `look/mummy.ts`, overlay contact circles, the programs and memory e2e, level-4 kill and lure e2e                                                | 11     |
| `projectPoint`, `canvasRect`, `edgePlacement`, pops, markers                                                                                                  | 12     |
| Level-4 bench pass, fidelity-mesh budget, `prototype/mummy-in-3d` deletion                                                                                    | 18     |
| Load measurement, the Safari run, the playtest checks, the first-coin recheck                                                                                 | 20     |
