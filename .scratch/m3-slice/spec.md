# Spec: Milestone 3, levels 5–10, the mummy pack and the run shell

Status: ready to split. Validated in two rounds ([report](spec-validation.md)): round 1 REVISE (4 lenses), round 2 GO with conditions (2 instances), the conditions applied.
Map: [Doom Maze 3D, the way to milestone 3](../m3-map/map.md)
Builds on: [Milestone 2, spikes, dual keys and the first mummy](../m2-slice/spec.md) and [Milestone 1, the vertical slice](../m1-slice/spec.md). Everything they settled holds unless this spec says otherwise.

## Goal

A whole run, eleven chambers long, walked in third person on a desktop keyboard:

- **Levels 0–8** generated exactly as v2 generates them, so levels 5–8 bring two to five mummies at once.
- **Levels 9 and 10**, two new configs past v2's last (ADR 0006), with six and then seven mummies.
- **The run shell** at v2 parity, in the look the shell prototype settled:
  - a **Player screen** (pick a name or make one; gold persists per player);
  - a Pip-only **Title**;
  - a **Win** after every level;
  - a **Final Win** after level 10 that returns to the Title.

  M2's end card is retired.

Rules are v2's except where an ADR says otherwise. M3 adds one exception to M2's three (ADR 0003, 0004, 0005): the level sequence extends past v2's (ADR 0006). Mummies still ignore each other in the sim. Their meeting is handled in render only (ADR 0005's consequence line).

Every value tagged "preset" comes from a human-tuned prototype and is a **starting value** for `src/render/look/`.

## Prerequisites (outside this spec)

None. M2 is signed off. The out-of-map work the map's Notes listed is ticketed here:

- the `player-db` port (06);
- `MUMMY_CAPACITY` derived from every config (01, 02);
- the e2e and route fixtures for levels 5–10 (01, 02);
- the levels 8 → 9 → 10 playtest (16), any retune it calls for and ADR 0006's pinned fixture (17);
- the NFR re-run at 7 mummies (18).

## Decisions this spec builds on

Read the ticket for detail. This spec doesn't restate them.

- **Levels 5–10, measured:** [Measure levels 5–10 headlessly](../m3-map/issues/01-measure-levels-5-to-10.md) and [its report](../../docs/sim/levels-5-10.md).
- **Mummies meeting:** [What happens when two mummies meet?](../m3-map/issues/02-mummies-meet.md) (the render sidestep; ADR 0005's consequence line).
- **Several mummies reading at once:** [Do several mummies read at once?](../m3-map/issues/03-several-mummies-read.md) (eyes normalised by count; preset JSON).
- **Levels 9 and 10:** [What are levels 9 and 10?](../m3-map/issues/04-levels-9-and-10.md) and [ADR 0006](../../docs/adr/0006-level-sequence-extends-past-v2.md).
- **The shell's look:** [How do the Player, Title and Win screens look in 3D?](../m3-map/issues/05-shell-look.md) (variant C, the live chamber; preset JSON → `look/shell.ts`).
- **Load:** [When do seven mummy clones load?](../m3-map/issues/07-mummy-load.md) ([measurements](../../docs/perf/mummy-load-m3.md)).
- **The run's end:** [How does the run end?](../m3-map/issues/08-run-ending.md) (the Final Win's copy, tally and lock).
- **Human calls made while writing this spec (2026-12-19):**
  - **The level's hazard clock keeps running behind the shell.** The run's first level is live from its iris, through the Player and Title screens and the crane, into play. No clock restarts and no hazard snaps. The cost is that the first level's hazard phase depends on time spent in the shell, which weakens determinism only there (see _Non-functional requirements_).
  - **Every Win but the Final Win is ordinary.** v2's index-8 warning ("THE FINAL CHAMBER AWAITS", which led into the boss) is dropped with the boss. Index 9's Win reads "CHAMBER 10 CLEARED" like the rest.
  - **`?seed=` and `?level=` become dev-only**, like `?last=` and `?shell=`. A production run always starts at level 0 on a fresh seed (the map's rule), so a URL can't start a run part-way through or replay one level to farm gold. A logged base seed still replays in a dev build.
- **v2 parity sources for the shell:** `../pip-maze-v-2/src/game/lib/player-db.js` and `scenes/Player.js`, `Title.js`, `Win.js`, and `Boss.js:_showVictoryScreen`. The [shell prototype](../m3-map/issues/05-shell-look.md) departs from v2 in places, by human decision. The spec follows the prototype (branch `prototype/shell-look`, local only, `src/prototype-shell/`) and lists every departure under _Departures from v2_.

## Design

### Scope and run

- **Levels.** Index 0–10 (`LEVEL_CONFIGS[0..10]`). Index 9–10 are appended in ticket 02. Until then the run is 0–8 (ticket 01).
  - `SLICE_LEVELS` is retired. `LEVEL_COUNT = LEVEL_CONFIGS.length` (`@core/run-seed`) takes its place everywhere it's read (`run-seed.ts`, `state.ts`, `mummies.ts`, `spikes.ts`).
  - Dev `?level=` and `?last=N` accept `0 … LEVEL_COUNT − 1`.
  - The director's default `lastLevel` is `LEVEL_COUNT − 1`.
  - **Tests are written against `LEVEL_COUNT`, `MUMMY_CAPACITY` and `SPIKE_CAPACITY`**, never a literal, so appending 9–10 (ticket 02) or a retune (17) changes none of them.
- **URL parameters (ticket 01).** `main.ts` reads `location.search` only inside its `import.meta.env.DEV` block (where `?last` is read today) and passes `resolveRun` that query. Production passes an empty `URLSearchParams`, so it always draws a fresh base and starts at level 0. `build-output.test.ts` checks that `location.search` is absent from the bundle (every URL parameter is dev-only from here on).
- **A run** is the glossary's: from the Title through the last level's Win, back to the Title. There is no quitting in the middle of a run. A reload mid-run loses the run (v2 parity): boot goes to the Player screen and a fresh run. Gold already banked stays.
- **Out:**
  - John and Ellen, and the character select;
  - touch, the d-pad and pointer input on the shell screens (v2 had hover and click; play stays keyboard-only);
  - the Tutorial and the Boss arena;
  - audio;
  - a new mechanic, mummy variant or bigger map for levels 9–10;
  - quitting in the middle of a run;
  - mobile GPU budgets (desktop only, as in M2).
- **Rejected by the map. Don't build:**
  - mummies blocking or yielding to each other in the sim;
  - fading or dithering overlapping mummies, or staggering their timing;
  - merged, spread or distance-scaled edge markers;
  - capped or prioritised pops (the several-mummies ticket's pop variant C), a "nearest mummy hot" eye rule, or a dimmer patrol glow in a crowd;
  - pinning pops to the frame edge, or moving markers off the HUD;
  - lazy or background mummy loading, or a loading indicator on the shell screens;
  - a separate stage or a DOM-card shell (the prototype's variants A and B);
  - a one-arm-up or idle-only Win pose, a deeper push-in, a second pose or a sparkle burst on the Final Win;
  - rays always gold, cream rays, or no rays;
  - candidates b and c for levels 9–10 as shipped configs (they stay as sweep entries only);
  - any dressing special to level 10;
  - anything about the finished run on the Title beyond `Name · N GOLD`.
- **Deploys.** Production (`pnpm run deploy`) holds until the acceptance ticket. Every ticket before it goes to `pnpm run deploy:preview` only.

### Levels 9 and 10 (`@core/generator`, ADR 0006)

- **Configs (ticket 02).** Append ADR 0006's table to `LEVEL_CONFIGS`, as `provisional` in a comment that names the playtest ticket:
  - index 9: mummies 6, traps 27, rooms 4, `loopFactor` 0.09, `patrolRange` [5, 6], `targetCrit` 89, `targetDensity` 1.98;
  - index 10: mummies 7, traps 29, rooms 5, `loopFactor` 0.08, `patrolRange` [6, 7], `targetCrit` 94, `targetDensity` 2.05;
  - `trapTypes` is the full set.
- **Proof, permanent (ticket 02):**
  1. **Append identity.** A test in `tests/unit/generator.test.ts` checks that v2's 72 baseline (index, seed) pairs deep-equal `tests/fixtures/generator-baseline.json` with indices 9–10 in `LEVEL_CONFIGS`. The existing baseline test already does this once the configs are appended; this ticket names it as ADR 0006's proof in its description, so a later edit doesn't weaken it.
  2. **A health invariant.** For every config (0–10) and a fixed list of 50 run seeds (`levelSeed(b, i)`, b = 1…50), `generateLevelTraced` keeps a fair candidate (no fallback path) and places all `config.mummies` mummies.
- **Proof, pinned after the playtest (ticket 17):** `tests/fixtures/generator-levels-9-10.json`, in the shape of v2's baseline, for indices 9–10 over the baseline's own seeds, written by `scripts/make-generator-fixtures.mjs`. A test deep-equals it. The script finds v2 at `../pip-maze-v-2` from the working directory, so run it from the main checkout (or give it the v2 path); every other fixture it writes must come out byte-identical (`git diff --exit-code` on them).
- **The levels harness (ticket 02).** `tests/unit/level-stats.test.ts` reads indices 9–10 from `LEVEL_CONFIGS` in place of candidate a. Candidates b and c stay as sweep entries, built from `LEVEL_CONFIGS.slice(0, 9)` so their variants keep indices 9–10 (spreading the whole array would put them at 11–12, `level-stats.test.ts:62-64`). `docs/sim/levels-5-10.md` gets a line saying candidate a is now the shipped config (the numbers don't change).
- **Capacities.** `MUMMY_CAPACITY` and `SPIKE_CAPACITY` are the max over **every** config: 5 and 25 after ticket 01, 7 and 29 after ticket 02. The view tests that count slots are written against the constants (see ticket 01's changed tests).

#### Playtest and retune (tickets 16 and 17)

The configs for 9–10 are provisional until a human plays them (ADR 0006).

- **Protocol (16, HITL).** On the dev server with `?shell=off`, the human plays level 8 then 9 then 10 (`?level=8`), at least two unpinned runs and the pinned `levelSeed(42, i)` seeds. Per level they note deaths, time to the chest, and whether the step up from the level before feels like a step and not a wall. The ticket records the measures and a verdict: **keep**, or **retune** with the new values.
- **The retune (17).** If 16 says retune, 17 changes, together:
  - `LEVEL_CONFIGS[9..10]` and ADR 0006's table;
  - the level 9–10 routes in `routes.ts` and `e2e-routes.test.ts`;
  - the capacities, if a mummy or trap count moved (their tests follow the constants);
  - the health invariant's run (it must still pass), and `levels-5-8.spec.ts`'s level-10 slot count;
  - `docs/sim/levels-5-10.md`, re-run for 9–10 with `pnpm sim:levels`;
  - this spec's configs list.

  Then, retuned or not, 17 removes the `provisional` comment and pins the fixture. It's S on keep and M on retune. The NFR ticket (18) waits for 17, so it measures the shipped configs.

### Simulation (`src/game`)

- **The sim is unchanged for mummies meeting.** Mummies ignore each other, as in v2.
- **The hero is out of play in the shell (ticket 09).** Today mummies target the hero unless they're dying (`sim.ts:489`). Widen it: `hero()` returns null while the machine is in `player`, `title` or `descending`, and in an `entering` that leads to `player` or `title`. The sim can't hold the director (the director is created with the sim, `state.ts:142-143`), so it reads this through a new `SimOptions.heroInPlay?: () => boolean` (default: always true), which `main.ts` wires to the director once both exist. The director sets `entersTo` before `machine.go('entering')`, so every listener sees it. Kills and input already need `playing` (`sim.ts:435`, `:639`), so nothing else changes. It matters on any first level with mummies, which in a dev build means `?level=4+`, pinned or not.
  - **Unit test:** on a pinned level-4 boot, the mummy never enters `alert` while the machine is in the shell, and does once `playing` starts with Pip in view.
- **The level's hazard clock (`levelMs`) is unchanged.** It still starts at 0 when `entering` begins and stops when `leaving` begins (`sim.ts:371-377`). It stays stopped until the next `entering`, so it's frozen through `win` and `closing` without any change. It runs through `player`, `title` and `descending` (human call). Sim time keeps running throughout, so Pip's clips play.
  - **Don't add `win` or `closing` to the stop test.** That would re-stamp the stop time at each, so the frozen clock would jump forward by the time spent reading the Win. Flames and spikes would snap, and mummy-ai would be ticked across skipped periods (`mummy-ai.ts:20`).
  - **Unit test (ticket 08):** `levelMs`, sampled in the machine's `onChange` listener, is equal at the entry of `leaving`, `win`, `closing` and the next `building` (before `sim.load` resets it), with 5 s spent in `win`; a flame's state and a mummy's position don't change over that time.
- **Run gold.** `Session` is renamed `RunTally` (`createRunTally`) in ticket 07, as the glossary's _Run_ says to avoid "session". In ticket 08 its `coins` becomes the **run's** coin count: it resets to 0 when a run starts (`onRunStart`, below), and `snapshot().coins` is per run. The sim's `coin` event keeps `total`, which is now the run's count. The HUD gains `setCoins(n)`, called from `onRunStart`, so its figure resets with the run. From ticket 09 the HUD's figure is the active player's balance, not this count.

### State machine and director (`src/game/state.ts`, tickets 07, 08 and 09)

The prototype bent M2's machine with director holds. Production models the shell as states. Ticket 07 lays plumbing that changes no behaviour; ticket 08 brings in the Win; ticket 09 brings in the screens before play. Each leaves the full suite green.

- **States:** `loading`, `building`, `entering`, `player`, `title`, `descending`, `playing`, `leaving`, `win`, `closing`, `failed`. `ended` is removed.
- **Transitions:**
  - `loading → building`
  - `building → entering`
  - `entering → player | title | playing`
  - `player → title`
  - `title → descending`
  - `descending → playing`
  - `playing → leaving`
  - `leaving → win`
  - `win → closing`
  - `closing → building`
  - every state except `failed` → `failed`

  `go()` still throws on anything else. Ticket 08 adds `win` and `closing` and removes `ended` (so `leaving → building` becomes illegal); ticket 09 adds `player`, `title` and `descending`.

- **Where `entering` leads (ticket 09):**
  - the first level built after boot → `player`;
  - the first level of a new run after a Final Win → `title` (the same player stays selected);
  - any other level → `playing`;
  - **dev `?shell=off`** → always `playing` (below).

  The director decides this at `building → entering` and exposes it as `entersTo: 'player' | 'title' | 'playing' | null` (null outside `entering`). The shell camera, the HUD's visibility and `heroInPlay` read it. Until ticket 09, `entering` always leads to `playing`.

- **`entering`** opens the iris on the hero over `irisMs`, as today, including behind the Player screen at boot. Reduced motion makes it 0 ms, as today.
- **`descending`** is the crane into play. It lasts `craneMs` (0 under reduced motion), then the input is cleared and the machine goes to `playing`.
- **`leaving`** waits M2's `chestDelayMs` (350), then goes to `win`. The iris doesn't close yet.
- **`win`** waits for a key, after an input lock measured from entering `win`: `winLockMs` (200, v2) or, on the Final Win, `finalLockMs` (1000, from the run-ending ticket).
  - A key inside the lock is refused and doesn't use anything up. v2's quirk, where a key inside the lock disabled the keyboard for good, isn't ported.
  - A key after the lock goes to `closing`.
- **`closing`** closes the iris on the chest (`chestAt`) over `irisMs`, then:
  - **after an ordinary Win**, builds `levelIndex + 1`;
  - **after the Final Win**, calls `restartRun(run, drawSeed)` (a fresh base for an unpinned run; the same seed for a pinned one), calls `onRun` if the run changed, and builds `run.level`. `entering` then leads to `title` (from ticket 09; `playing` before it).
- **The Final Win** is the Win of `levelIndex >= lastLevel`. The director exposes `final: boolean` while in `win` and `closing`.
- **`onRunStart()`**, a new `DirectorOptions` callback (ticket 08), fires once when a run begins: on entering `descending`, or, when `entering` leads straight to `playing` on the run's first level (before ticket 09, and under `?shell=off`), on entering `playing`. `main.ts` resets the run tally and the HUD's figure there.
- **Commands** the shell calls. Each refuses (a no-op returning `false`) in any other state and inside its state's lock, and returns `true` when it moves the machine. All are unit-tested both ways.
  - `confirmPlayer(commit: () => void)` (`player → title`, ticket 09): when accepted, it runs `commit()` **before** `go('title')`, so the Player screen writes the new player to `player-db` and makes it active before any `title` listener (the Title's `Name · N GOLD`, the HUD) runs. A refused call never runs `commit`.
  - `descend()` (`title → descending`, ticket 09).
  - `continue()` (`win → closing`, ticket 08).
- **Locks live in the director**, measured in sim time from `stateSinceMs`: `playerLockMs` and `titleLockMs` (200 each, v2) from entering `player` and `title`, and `winLockMs`/`finalLockMs` from entering `win`. The screens never keep their own lock clock.
- **Timing** comes in through `DirectorOptions.shellTiming(): { craneMs, playerLockMs, titleLockMs, winLockMs, finalLockMs }` from `look.shell`, as `reducedMotion()` does (added in ticket 07, read from ticket 08). `src/game` still doesn't import `@render`.
- **Phase time (ticket 07).** The director records the sim time at each transition (`stateSinceMs`), generalising its `phaseAt` (`state.ts:154-161`), so every lock and shell move is measured from the start of its state in sim ms, and `pause()`/`advance()` drive them deterministically.
- **`restart()`** and `bindRestart` are removed with `ended` (ticket 08).
- **Tests (`tests/unit/director.test.ts`, `state.test.ts`).** Sim time moves in 16.67 ms ticks, so lock tests are stated in ticks.
  - (07) `stateSinceMs` at each transition of today's machine.
  - (08) `leaving → win → closing → building → entering → playing` mid-run; the end-card, pinned-restart and unpinned-restart tests become Final Win tests; the default end is index `LEVEL_COUNT − 1`; `state.test.ts`'s `ended` transitions (`:26-43`) become `win`/`closing` ones.
  - (08) The Win lock: `continue()` at tick 11 (183.3 ms) refused, at tick 12 (200 ms) accepted; the Final Win refuses at tick 59 and accepts at tick 60 (1000 ms).
  - (08) A pinned run's Final Win rebuilds the same seed. An unpinned one draws a new base. `onRunStart` fires once per run.
  - (09) Boot → `player`. Final Win → `closing` → `building` → `entering` → `title`. A mid-run level → `playing`. `entersTo` at each.
  - (09) The Player and Title locks, in ticks as above. `confirmPlayer` runs `commit` before any `title` listener, and never when refused.
  - (09) `?shell=off`: `entering → playing` on every level. The Final Win leads straight into the new run's first level. `onRunStart` fires once per run in both shell modes.
  - (09) **Shell-on determinism:** two shell-on runs with different times spent in the shell give identical level-1 traces (machine states, hero tiles, `levelMs`, mummy states) from level 1's `entering`.

### Dev bypass and e2e boot (tickets 07, 08 and 09)

About 25 e2e specs boot straight into play. The shell must not break them.

- **Dev-only `?shell=off`.** Ticket 07 makes the fixture pass it (inert until 09, since `resolveRun` and `resolveLastLevel` read only `seed`, `level` and `last`, `run-seed.ts:50-90`). Ticket 09 makes it mean something:
  - It skips the Player and Title screens: `entering` leads to `playing`.
  - It selects the in-memory **dev guest**, `DEV`, with 0 gold (below). Nothing is written to `localStorage`. The HUD shows the guest's balance, which starts at 0, so M2's coin figures hold within a run. Across a Final Win the guest's balance keeps counting while the run's count resets; a spec that reads the HUD across a new run expects the balance.
  - **The Win still plays.** It's part of the run, and every spec that crosses a chest calls `continueWin()`.
- **`body[data-ready="true"]` (ticket 09)** now means "the game first takes input":
  - with the shell, when the machine first reaches `player`;
  - with `?shell=off`, at the first `playing`, as in M2.

  The load NFR (below) is measured to it.

- **The e2e fixtures:**
  - (07) `boot(route, { shell })` appends `shell=off` unless `shell: true`. A new exported `withShellOff(query)` does the same for specs that call `page.goto` themselves, and ticket 07 applies it to all of them now: `chamber.spec.ts:28-33,82-100`, `render-foundation.spec.ts:45`, `chest-transition.spec.ts:353,367`, `nfr.spec.ts:78,113,147` and `bench.spec.ts:117`. `smoke.spec.ts:7` stays shell-on **on purpose**: from ticket 09 it proves the shell boots (`data-ready` with the Player screen up).
  - (07) The dev snapshot gains `stateSinceMs`; (08) it gains `final` and `winLocked`; (09) `entersTo`. `SimSnapshot` already has `machine` and is unchanged; these come from the director in `createDevSim`.
  - (08) A new `game.continueWin()`: while the sim is paused (the fixture's default) it advances tick by tick until `winLocked` is false, then presses Enter; `realtime.ts` waits on animation frames instead.
  - `walk` is unchanged. Walks start on the route's start tile after the iris has opened (the iris head start: the hazard clock has run `irisMs`, as in M2). Every walking spec runs under `hazardsOff(true)` unless it's testing a hazard.
- **Expectations changed on purpose, ticket 08** (the Win replaces the end card; boot is unchanged):
  - Unit tests that make a direct `leaving → building` transition go through `win` and `closing`: `sim.test.ts:188-189,210-211`, `sim-death.test.ts:292-293`, `sim-blades.test.ts:133-134`, `sim-spikes.test.ts:195-196`.
  - `director.test.ts:262-283` (the iris closing after the delay with no key) and `:293-315` (the exact state list) gain the Win.
  - `chest-transition.spec.ts`: `:131-161` (the state log and iris timing), `:165-189` (the log), `:288-312` (`advance(CHEST_DELAY_MS)` no longer starts the iris) and `:335-347` (reduced motion's `building − leaving` bound) gain the Win; its end-card, unpinned-restart and memory journeys become Final Win journeys under `?last=1`.
  - `acceptance.spec.ts` calls `continueWin()` after each chest, and its coins-carry-over assertion (`:175-183`) becomes "the run's count resets after the Final Win"; so does `chest-transition.spec.ts:214`.
  - `end-card.spec.ts` becomes `final-win.spec.ts`: a pinned `?level=4&last=4`, the walk to the chest, the Final Win, a key, and the pinned rebuild.
  - `dual-keys.spec.ts:139-141` and `vines.spec.ts:157-159` call `continueWin()` before waiting for the next level's `playing`.
  - `mummy.spec.ts:313-334`, the memory journey: a pinned `?level=3&last=4` Final Win cycle (3 → 4 → Final Win → 3), so the cycle includes a mummy level. Its other chest crossing (`:325`) calls `continueWin()`.
  - `tests/e2e/fixtures/realtime.ts` (the bench's and NFR's real-time walk) presses through each Win, and waits on the Final Win, not `ended` (`:141`).
  - `tests/unit/keyboard.test.ts:64-139` (the `bindRestart` harness) becomes the `bindShellKeys` tests.
  - `src/ui/screens.ts` loses `ended(coins)`; `src/main.ts:405-416` loses the end card's listeners and `bindRestart`.
  - Anything else found by grepping for "END OF SLICE", `screens.ended`, `'ended'`, `go('leaving')`, and `'leaving'` in a state log or timing assertion; the ticket lists what it found.
- **Expectations changed on purpose, ticket 09** (boot lands on the Player screen): every spec already passes `shell=off` (ticket 07), so only `smoke.spec.ts` and the HUD's coin figure (the guest's balance) change. The ticket lists any other spec it had to touch.

### The shell (`src/ui`, `src/render`, `main.ts`)

The shell is variant C: the live chamber is the stage. The Player and Title screens are DOM over the run's first level as it plays, and the Win plays out where Pip stands.

- **Keys.** A new `bindShellKeys(target, router)` (`src/game/keyboard.ts`) listens on keydown in the capture phase. Ticket 08 binds it for `win` and `closing`; ticket 09 adds `player`, `title` and `descending`.
  - In those states it consumes the key (`preventDefault`, `stopImmediatePropagation`) and routes it to the current screen. Grid input stays bound as today, and moves the hero only while `playing`.
  - **It never consumes a key aimed at an editable element** (`input`, `textarea`, `select`, contenteditable): it returns untouched, so the name field and the dev panel's fields get their own keys. The name field's own handler owns Enter and Esc, and stops propagation so the grid never sees a typed key.
  - Modifiers (with Meta, Ctrl or Alt), F-keys and key repeats are ignored, as `bindRestart` ignores them today.
  - `descending` and `closing` take no keys (they're consumed and dropped).
  - **Unit tests:** routing per state; nothing consumed in `playing`; a keydown aimed at an input in `player` is neither prevented nor routed; modifiers, F-keys and repeats ignored.
- **The HUD (ticket 09)** shows in `entering` when `entersTo` is `playing`, and in `playing` and `leaving`. It hides in every other state: `loading`, `building`, `failed`, `player`, `title`, `descending`, `win`, `closing`, and an `entering` that leads to the shell. A pure `hudVisible(state, entersTo)` is unit-tested over all eleven states.
- **Stand-in screens and the shell frame.** Ticket 08 ships a minimal Win screen, and ticket 09 minimal Player and Title screens plus the shell frame they share: `src/ui/shell.css` with the logo ("DOOM MAZE" / "PIP'S TEMPLE ADVENTURE"), the left-column scrim, the lower-third scrim and the prompt pulse (opacity to `pulseMin` over `pulseMs`, off under reduced motion). Each screen is a `<section data-screen="win|player|title">` in `#hud`; a stand-in holds the state name and its prompt, and the Player stand-in confirms the dev guest on Enter. E2e selects screens by `data-screen`, and the real screens keep the attribute. Tickets 10, 11 and 12 each replace one stand-in, and removing it is in their exit criteria.
- **Layering.** `src/ui` holds the screens' DOM and their pure logic. `src/game` holds `player-db`. `main.ts` wires the two together and calls the director's commands. `src/ui` stays free of three.js and `@render`.
- **The look.** Fonts are Black Ops One (display) and Pixelify Sans (body). Colours come from palette custom properties only. Scrims use `color-mix(in srgb, var(--ink) N%, transparent)`:
  - Player and Title: a left-hand column on a horizontal gradient (88% → 60% at 38% → transparent at 62%), text at 6% from the left;
  - the panel: 78%;
  - Win: a lower third (85% → transparent at 34%).

  **Colours follow the prototype's `src/prototype-shell/shell.css`**, which is also the reference for sizes. This spec names only the colours that matter to the reservations or that the prototype doesn't cover (the tally).

#### The active player (ticket 09)

- `main.ts` holds the active player: a `player-db` instance (`players`) and a name. Under `?shell=off`, and behind the stand-in Player screen until ticket 10, it's the dev guest: `createPlayerDb(memoryStorage(), { startingGold: 0 })` with `add('DEV')`.
- The HUD's coin figure is the active player's balance. On every `coin` event, `main.ts` calls `players.addCoins(name, 1)` and the HUD shows the new balance when the coin lands, as M2 does with `total`. Gold banks on pickup, survives death, and is never spent.
- A `balance()` read is what the Final Win's tally uses (ticket 12).
- **Storage access is guarded.** The `window.localStorage` getter itself throws when site storage is blocked, so ticket 10's `main.ts` reads it in `try`/`catch` and falls back to `memoryStorage()` with one warning; boot never fails over storage. An e2e case with a throwing getter (`addInitScript`) covers it.

#### Player screen (ticket 10)

- **Layout** (as prototyped): the shell frame's logo above a panel.
- **The list.** "SELECT PLAYER", then a row per player, `NAME   N GOLD` (the name upper-cased, three spaces, as v2), in `player-db`'s `all()` order, then "+ NEW PLAYER". The hint line "↑ ↓ choose · Enter confirm".
  - ↑/↓ and W/S move, wrapping around. Enter or Space confirms.
  - The focus starts on the first row (v2 never reads back the last player).
- **Name entry.** "ENTER YOUR NAME", a 16-character input (`maxlength` 16, placeholder "Your name…"), "PRESS ENTER TO BEGIN", and the hint "Esc: back to the list".
  - On Enter the name goes through `validateName`. An empty name shows "Enter a name". A name matching an existing one **case-insensitively** shows "Name already taken". Both show in `FIRE_HOT` for 1500 ms (v2).
  - Otherwise the screen calls `confirmPlayer(commit)`, whose `commit` adds the player with 10 gold and makes it active. A refused call (inside the lock, or outside `player`) writes nothing.
  - Esc goes back to the list. With no saved players there's no list: the screen opens straight on name entry, and Esc does nothing.
- **Inert until `player`.** The screen shows during the boot `entering` (the iris opens behind it), but its input is disabled and unfocused there. When the machine reaches `player`, the input (if shown) is focused. A unit test covers Enter during `entering` and inside the lock: nothing is written and the machine doesn't move.
- **Confirming** gives the HUD the name and balance (inside `commit`).
- **The HUD** gains v2's name tag on the right (body font, `CREAM`). The player's gold now persists across reloads.
- **Glossary (sole owner of M3's glossary entries).** Through `/domain-modeling`, `GLOSSARY.md` gains the saved record (a name with a gold balance, chosen on the Player screen; `player-db` in code), **Gold** (the record's balance; the run's gold is the coins picked up this run), **Title** and **Shell** (the screens around play: Player, Title, Win, Final Win). The record's term must not collide with "the player" meaning the person (the _Alert_ entry, the levels report): `/domain-modeling` picks it (for example **Profile**, with _Avoid: player_ for the record), and this spec's "active player" reads as that term.

#### `player-db` (`src/game/player-db.ts`, ticket 06)

A typed port of v2's `lib/player-db.js`, without Phaser's registry.

- **Storage is injected:** `createPlayerDb(storage: Pick<Storage, 'getItem' | 'setItem'>, { startingGold = 10 } = {})`. `main.ts` passes `localStorage` (guarded, above), and tests pass a map. A `memoryStorage()` helper is exported for tests and the dev guest.
- **Keys and shape are v2's:** `doom-maze-players` holds `{ [name]: { coin_balance } }`. `doom-maze-active-player` holds the active name.
- **Reads go to storage on every call**, as v2's do, so two tabs don't overwrite each other's players or gold. Parsing goes into a null-prototype object, and membership uses `Object.hasOwn`, so names like `constructor`, `toString` or `__proto__` are ordinary names.
- **API:**
  - `all(): { name, coins }[]` in `Object.entries` order: insertion order, except that integer-like names ("7") come first, as in v2. A test pins this;
  - `get(name)`;
  - `add(name)`: `startingGold`, and a no-op if the name exists;
  - `addCoins(name, delta): number`: clamped at 0, a no-op for an unknown name, and returns the balance;
  - `setActive(name)` and `active()`. `active()` is ported but unused (v2 parity).
- **Validation** is a pure `validateName(raw, existing)`, returning `{ ok: true, name }` or `{ ok: false, error: 'empty' | 'taken' }`. The name is trimmed, cut to 16 **code points** (`Array.from(s).slice(0, 16).join('')`, so an emoji is never split), and trimmed again; duplicates compare with `toLowerCase()`.
- **Failure:**
  - Corrupt JSON, a stored `null` or a non-object reads as no players. v2 crashed on `null`.
  - An entry whose `coin_balance` is missing or not a finite number reads as 0 gold.
  - If storage throws on read or write (for example a full `localStorage`), the db switches to memory for the rest of the session, seeded with what it last read, and logs one console warning. No UI.
- **Tests:** every API path, the clamp, case-insensitive duplicates, trim and the code-point cut (an emoji at position 16), `startingGold`, prototype-named and integer-like names, corrupt, `null` and malformed data, two dbs over one storage (the two-tab case), and a throwing storage.
- `docs/v2-port-map.md`'s `player-db` row is marked done.

#### Title (ticket 11)

- **Copy:**
  - the shell frame's logo;
  - "PIP";
  - v2's bio on three lines: "Adventurer." / "Driven by the potential" / "to get rich.";
  - `Name · N GOLD` in `GOLD_LIGHT` (the shell prototype's addition to v2), read from the active player when `title` is entered (after `confirmPlayer`'s `commit`);
  - "ENTER TO DESCEND" with the shell frame's prompt pulse (v2's 0.35 over 700 ms).
- **Keys:** Enter or Space calls `descend()`, refused inside the director's 200 ms lock (v2). Nothing goes back to the Player screen (v2 parity).
- **On Enter** the text fades over `textFadeMs` (260; instant under reduced motion), and the crane starts.

#### Camera (`src/render/shell-camera.ts`, tickets 07, 11 and 12)

The chase rig (`camera-rig.ts`) is unchanged and still updates every frame. A shell camera writes over its pose.

- **Ticket 07 creates the module and its call site.** In `sync` it runs **immediately after `cameraRig.update`**; after writing a pose it calls `camera.updateMatrixWorld()` (the HUD's and iris's projector doesn't refresh matrices itself, `main.ts:66-73`). Then the win rays face the camera, then everything else runs as today (`hud.update`, `marks.update`, `iris.update`), so every projector sees the final pose. It dispatches on the machine state; each move returns "no override" until its ticket fills it.
- **Time is sim time.** The shell camera takes `t = sim.timeAt(alpha)` and the director's `stateSinceMs`, never `performance.now`, so `pause()`/`advance()` drive it and a move ends exactly when its state does.
- **The pose maths is pure** (hero position, the rig's pose and focus, `t`, the phase start, `look.shell`), so it's unit-tested in Node.
- **Title shot (ticket 11)** (`player`, `title`, and `entering` when `entersTo` is either):
  - `x = hero.x − titleSide + drift`, where `drift = titleDrift · sin(2π · t / titleDriftS)` (`t` in seconds), and 0 under reduced motion;
  - the position is `(x, titleUp, hero.z + titleBack)`;
  - the look target is `(hero.x − titleSide + drift / 2, 0, hero.z − 1)`;
  - Pip sits right of the text column.
- **Crane (ticket 11)** (`descending`). When `descending` begins, the shell camera captures its current position and look target once. It then interpolates **both** to the rig's pose: the rig's camera position, and its focus as the look target. It uses an ease-out cubic over `craneMs`, from `stateSinceMs`. The prototype snapped the look target to the hero; that's fixed here. It cuts under reduced motion.
- **Push-in (ticket 12)** (`win` and `closing`, ordinary and Final). When `win` begins, the shell camera captures the rig's pose **once** (the prototype recomputed it every frame). It interpolates to the position `(hero.x, pushUp, hero.z + pushBack)` and the look target `(hero.x, pushLookY, hero.z)`, with an ease-out cubic over `pushMs`. The FOV stays the rig's. It cuts under reduced motion. The push is steep, near overhead, because a lower one is blocked by the 2.2 m corridor walls at a dead-end chest. The chest shake (160 ms) has ended before `win` (350 ms), so the captured pose is still.
- **Otherwise** the shell camera does nothing, and the rig's pose stands.
- **Tests:**
  - (11) the title shot at t = 0 and at a quarter drift; the crane at 0, half and full; its look target ending on the rig's focus;
  - (12) the push at 0 and full;
  - (11, 12) every move cut under reduced motion.

#### Win and Final Win (tickets 08, 12 and 13)

- **When:** `win`, after `chestDelayMs` and before the iris closes. The world is frozen, Pip poses (ticket 15), the camera pushes in, and the rays fade in behind Pip.
- **Ordinary Win copy (ticket 12)**, in the shell frame's lower third:
  - headline `CHAMBER ${index + 1} CLEARED`, Black Ops One, `GOLD_LIGHT` (v2);
  - subline "You found the treasure!";
  - prompt "PRESS ANY KEY TO CONTINUE", with the shell frame's prompt pulse.
- **Final Win copy (ticket 12):**
  - headline "THE TEMPLE IS YOURS", Black Ops One, `SAND`, smaller than an ordinary headline (as prototyped);
  - subline "Every chamber cleared.";
  - the tally "N GOLD THIS RUN · M GOLD TOTAL" in `GOLD_LIGHT`, where N is the run tally's `coins` and M is `balance()`;
  - prompt "PRESS ANY KEY TO PLAY AGAIN". It shows only once the director's `winLocked` is false.
- **Rays (`src/render/win-rays.ts`, ticket 13).** Two camera-facing billboards behind Pip, at `(hero.x, centreLift, hero.z − behindPip)`:
  - **rays**: a 512² texture of 14 wedges (each an arc of `2π / 14 / 2.6`), with a radial falloff from full to none (radius 20 → 256);
  - **glow**: a 256² radial falloff, full → `SHADOW`'s luminance at 0.35 → none.

  Both are `DataTexture`s filled in JS (as `hero.ts:272-293` and `pickups.ts:124-140` fill theirs), white-to-black, so the view builds in Node. Colour comes from the material's `color`: `color('GOLD')` on an ordinary Win and `color('FIRE')` on the Final Win, times `rayGain` (0.55) for the rays and `glowGain` (2.4) for the glow, so the glow core blooms. They use `MeshBasicMaterial` with additive blending, `depthWrite: false` and `renderOrder` 2. A tint change compiles nothing.
  - **Size:** `raySize` (5.5) for the rays, and `glowScale` (0.45) × that for the glow.
  - **Motion:** a fade-in over `rayFadeMs` (400), and one spin every `raySpinS` (40 s). Neither runs under reduced motion.
  - **Programs:** a separate zero-scale prototype that shares the rays' materials is warmed at boot with `warmOnce`, as the blade and flame views do. The real meshes are hidden until a Win and never pass through `warmOnce`. **Unit tests:** the prototype is warmed at creation; after a simulated warm draw, the real meshes show on `show()` at full scale.

- **The colour-reservation amendment (ticket 07, docs only, so it's in force before any screen ships).** Record it in `palette.json`'s `$comment`, CLAUDE.md's Art direction and `GLOSSARY.md`'s gold line ("Only pickups are gold"):
  - the Win's gold (the rays, the glow, and an ordinary Win's headline) and the shell's gold figures shown in gold (the Title's `Name · N GOLD` and the Final Win's tally) count as pickup gold: the treasure;
  - the Final Win's `FIRE` rays and glow are a named exception to "fire for hazards and telegraphs only";
  - the Player screen's `FIRE_HOT` error text (v2's and the prototype's) is a named exception too.
- **The input lock** is the director's (`winLockMs` 200, `finalLockMs` 1000).
- **Continue:** a key calls `continue()`. The iris closes on the chest over `irisMs`, and the copy and rays hide as the iris closes.

#### Pip's `win` clip (tickets 14 and 15)

- **The clip (14, HITL art):** a new `win` action in `build_pip.py`.
  - The pose: both arms up in a V, raised about 1.9 rad from the A-pose, splayed forward about 0.2 rad, with the head up about 0.25 rad, and a hop of about 0.12 m.
  - It loops in about 900 ms (a whole number of frames at the character `FPS`).
  - **Frame 0 is the arms-up pose with the feet down**, because reduced motion holds that frame.
  - The prototype's bone offsets are reference values, not code to port.
  - Pip's export becomes `export_glb(..., clips=("idle", "walk", "win"))`. Update `tests/unit/pip-glb.test.ts` (the clip list), and keep the rest of Pip's frozen contract (bones, parents, slots) unchanged.
  - `pnpm assets:test` and `pnpm assets:render pip` (a new `win` strip) must pass.
  - The human signs off the look-dev renders. **Request this sign-off as soon as 14 is agent-complete, not batched**: ticket 15 waits on it, and the NFR ticket waits on 15.
- **In game (15):**
  - `HeroClip` gains `'win'`.
  - In `win` and `closing`, the hero view faces south (render only) and crossfades from `idle` to `win` over `winCrossfadeMs` (250).
  - Under reduced motion it snaps to `win` at frame 0 and holds it.
  - Outside those states the hero is as today.
  - **Unit tests:** the clip choice per state, the facing, and the reduced-motion hold.

#### Reduced motion (the shell's rules, all from the prototype)

- the crane and push-in cut;
- the iris is 0 ms (as M2);
- the title drift, the ray spin and fade, and the prompt pulse stop;
- the text fades are instant;
- Pip's pose snaps (frame 0 of `win`).

`prefers-reduced-motion` is read as today (`main.ts:94`).

#### Departures from v2

Each was decided by a ticket or prototype on the map, or by the human calls above. Everything else in the shell is v2's.

- **Player screen:** W/S as well as ↑/↓; case-insensitive "Name already taken"; Esc back to the list; the hint lines; the screen inert until `player`; the db written only once the machine accepts.
- **Title:** `Name · N GOLD`; the prompt doesn't pulse under reduced motion.
- **Win:** "PRESS ANY KEY TO CONTINUE" (v2: "TAP TO CONTINUE"); no sparkles; v2's lock quirk not ported; no index-8 warning.
- **Final Win:** the copy and tally (the run-ending ticket); the headline in `SAND`; the 1 s lock; the prompt hidden until the lock ends; it returns to the Title with the same player (v2's boss victory went to the Title too, but had no Win before it).
- **Colours follow the prototype, not v2:** the subtitle in `STONE_LIGHT` (v2: `SAND`); prompts in `CREAM` (v2: `FIRE_HOT`); the Win glow tinted `GOLD`, or `FIRE` on the Final Win (v2: `GOLD_LIGHT` always); the name input's ring `SAND` and caret `CREAM` (v2: `FIRE`).
- **Everywhere:** the live-chamber stage, the crane and the push-in in place of v2's separate scenes; keyboard only.

### The mummy pack (`src/render`, `src/assets`)

- **Shared skeleton (ticket 03, `src/assets/models.ts`).** `SkeletonUtils.clone` gives each cloned `SkinnedMesh` its own skeleton, so a mummy carries 6 and seven mummies carry 42 bone textures.
  - `instantiateCharacter` rebinds every skinned mesh of a clone to one shared `Skeleton` (the first mesh's), with each mesh keeping its own `bindMatrix`.
  - Pip gets it too.
  - `build_mummy.py` and the export contract are unchanged.
  - **Unit test (Node):** one `Skeleton` per instance; for every mesh, the shared skeleton's `boneInverses` deep-equal that mesh's original ones and its `bindMatrix` is unchanged; `skeleton.update()` gives the same `boneMatrices` as the unshared clone, in the bind pose and after a mixer step; two instances are independent.
- **Sidestep (ticket 04).** Settled by the mummies-meet ticket.
  - **The maths is a pure module**, `src/render/mummy-sidestep.ts` (no three.js import). It takes each live, non-crumbling mummy's interpolated XZ position, state and direction of travel (its facing when standing), plus its tunables as parameters (from `look.mummy`), and returns an XZ offset and a yaw per mummy.
    - **Distance:** each pair whose centres are under `sidestepReach` (2 m) apart is weighted `smoothstep` from 0 at `sidestepReach` to 1 at `sidestepTouch` (0.8 m, `bodiesTouch`).
    - **Who yields:** rank chase > alert > search > return > patrol. The lower rank takes `sidestepMax · w`, and equal ranks take half that each.
    - **Side:** across the yielder's direction of travel, away from the other centre. When the two are exactly in line, it goes to the yielder's right.
    - **Several pairs:** offsets sum, and are clamped to `sidestepMax` (0.6 m), or `sidestepChaseMax` (0.3 m) for a chasing mummy.
    - **Yaw:** a shoulder turn of up to `sidestepYaw` (starting value 0.2 rad, an agent's value for the human to sign off), scaled the same way.
  - **The view** adds the offset and yaw to each slot's drawn transform. The sim, the contact kill and the ground-truth overlay keep the sim position. The head and eye anchors (`anchors(i)`) follow the drawn body, so a pop or marker rides what the player sees.
  - **Unit tests:**
    - rank (each pair of states);
    - the equal split;
    - the side, including head-on → right;
    - the weight at 2 m, 1.4 m and 0.8 m;
    - the clamps;
    - crumbling mummies and lone mummies untouched;
    - deterministic output for the same input.
  - **View test (Node, `mummies-view.test.ts`):** feed the view two overlapping `MummyNow` entries (a chaser and a returner) and assert the drawn centres are farther apart than the sim's, with the chaser within 0.3 m of its sim position and the anchors on the drawn body.
- **Eyes normalised by count (ticket 05).** Settled by the several-mummies ticket.
  - After each slot's `eyeGlow` is computed (before the crumble factor), count `n`, the live mummies whose glow is above `look.mummy.bloomLine` (2).
  - When `n > 1`, each of those is drawn at `bloomLine + (glow − bloomLine) / n^normPower` (`normPower` 0.5).
  - Eyes at or under the line are untouched, so patrol stays 1.85.
  - `n` counts every live mummy on the level, on screen or not.
  - **Unit tests:** n = 1 is M2's exact output; n = 2 and n = 4 at chase; mixed patrol and chase; a crumbling mummy is excluded.
  - Delete `prototype/several-mummies` and its worktree once this merges.
- **Markers and pops** are unchanged from M2. Several at once is accepted, including a north-west marker over the chamber label and a far-north pop leaving the top of the frame.
- **Load (ticket 01, 02).** All `MUMMY_CAPACITY` clones load at boot, as M2 does. Everything is loaded and compiled before the Player screen shows. The shell is not a loading screen and must never become one (a comment where the boot `Promise.all` lives says so).

### Look (`src/render/look/`)

Every feel value lives here; the code reads it, never a literal.

- **`look/shell.ts` (ticket 07, whole)** (new section `shell`; preset from the shell-look ticket, prototype-only values dropped). Ticket 07 registers every value, so later tickets only read them:
  - `titleUp` 16, `titleBack` 10, `titleSide` 5, `titleDrift` 3, `titleDriftS` 24, `craneMs` 900;
  - `pushBack` 2.4, `pushUp` 7.5, `pushLookY` 0.8, `pushMs` 700;
  - `raySize` 5.5, `glowScale` 0.45, `rayGain` 0.55, `raySpinS` 40, `rayFadeMs` 400, `glowGain` 2.4, `centreLift` 0.9, `behindPip` 0.6;
  - `playerLockMs` 200, `titleLockMs` 200, `winLockMs` 200, `finalLockMs` 1000 (v2's and the run-ending ticket's values: change them only with a decision);
  - `textFadeMs` 260, `pulseMs` 700, `pulseMin` 0.35, `winCrossfadeMs` 250.

  The pose values aren't look values: they're in the `win` clip.

- **`look/mummy.ts`** gains `bloomLine` 2 and `normPower` 0.5 (ticket 05), and `sidestepReach` 2, `sidestepTouch` 0.8, `sidestepMax` 0.6, `sidestepChaseMax` 0.3 and `sidestepYaw` 0.2 (ticket 04). The reach, touch and limits are the mummies-meet ticket's decision: change them only with a decision. `tests/unit/look.test.ts:73-110` (a literal over `look.mummy`) follows in both tickets.

### Dev tooling

- `?shell=off` (fixture from 07, meaning from 09); `?seed=`, `?level=` (dev-only from ticket 01) and `?last=`.
- `__game` adds:
  - `players`, the active `player-db` instance (09);
  - `shell`, the screen state: the current screen, focus and error (09, filled out by 10–12);
  - `shellCamera` (07);
  - `winRays` (13).
- The dev snapshot adds `stateSinceMs` (07), `final` and `winLocked` (08), and `entersTo` (09).
- The ground-truth overlay is unchanged. It draws sim positions, so the sidestep is visible against it.
- All of it is stripped from production. `build-output.test.ts` checks that `location.search` is absent from the bundle (01), so `?shell=off` can't be read there either.
- **CLAUDE.md's Dev tooling section** gains a line for each handle, flag and fixture helper, written by the ticket that adds it (`withShellOff` and `stateSinceMs` in 07, `continueWin` in 08, `?shell=off` and `players`/`shell` in 09, `winRays` in 13, dev-only `?seed`/`?level` in 01).

### Acceptance

- **Per-ticket green:** `pnpm check` and `pnpm test:e2e` (through `.scratch/m2-slice/run/e2e-locked.sh`, as in M2), plus `pnpm assets:test` for any ticket that touches `blender/scripts` (14). Each ticket lists the existing tests whose expectations it changes on purpose. No ticket leaves a spec red for a later ticket to fix, including the `gpu` project's.
- **The `gpu` specs.** `nfr.spec.ts` and `bench.spec.ts` skip unless `NFR=1`/`BENCH=1`, so `pnpm test:e2e` never runs them. A ticket that edits them or `fixtures/realtime.ts` (01, 07, 08) also runs one short real-GPU pass under the lock (`BENCH=1 BENCH_PASSES=1 DEV_PORT=5199 pnpm exec playwright test --project=gpu bench` and `NFR=1 FIRST_COIN_PASSES=1 … nfr -g "frame time"`) and records the result in its Comments.
- **Ticket 01's changed tests** (the run grows from 0–4 to 0–8):
  - `end-card.spec.ts:36-48` and `mummy.spec.ts:313-332` boot level 4 with no `?last` and wait for the end: pin them with `?last=4`.
  - `chamber.spec.ts:73`, `run-seed.test.ts:37,47,59,79,84` (`:59`'s `level=7` becomes valid): the invalid level and `last` become `LEVEL_COUNT`.
  - `director.test.ts:317`: the default end is `LEVEL_COUNT − 1`.
  - `generator.test.ts:117-119` (`generateLevel(9, 1)` throws): `generateLevel(LEVEL_COUNT, 1)`.
  - `nfr.spec.ts:76-85` (`untilEnded` after 0–4): `?last=4` until ticket 18.
  - `mummies-view.test.ts:344`, `spikes-view.test.ts:150`, `:155` and `:340-342`: written against `MUMMY_CAPACITY` and `SPIKE_CAPACITY`.
- **Scripted e2e, owned by the ticket that ships each capability, on pinned seeds:**
  - **01:** level 5–8 routes in `routes.ts` (seeds `levelSeed(42, i)`), proven by `e2e-routes.test.ts` (levels `[0..8]`). `levels-5-8.spec.ts`: each level boots pinned (no chaining across chests); pinned level 8, walk to the chest under `hazardsOff`, five mummy slots drawn, no rig-guard violation, programs at the post-boot baseline.
  - **02:** level 9–10 routes, `e2e-routes.test.ts` over `[0..10]`, and the same spec extended to levels 9 and 10, each booted pinned (seven slots at 10).
  - **08:** `final-win.spec.ts` and the rewritten journeys above: a key inside the lock does nothing; a key after it continues; the Final Win needs 1 s and rebuilds; programs at baseline throughout.
  - **09:** `shell.spec.ts`, with the shell on, `?last=1`, a pinned seed and `hazardsOff(true)`:
    - boot → `player` (stand-in) → `title` (stand-in) → `descending` → `playing`;
    - arrow keys don't move Pip in `player`, `title` or `descending`; the HUD hidden there;
    - walk level 0 to the chest → Win → level 1 → Final Win → a key → `title` over the rebuilt pinned level;
    - programs at baseline throughout.
  - **10:** `player-screen.spec.ts`:
    - empty storage → name entry;
    - "Enter a name" and "Name already taken" (with a different case);
    - create a player → Title shows `NAME · 10 GOLD`;
    - pick up a coin in play; the HUD's name tag and balance;
    - reload → the list shows 11 GOLD;
    - Esc back to the list;
    - ↑/↓ and W/S wrap around;
    - typing a name with letters that are also movement keys (`W`, `A`, `S`, `D`) fills the field;
    - a throwing `localStorage` getter still boots to a playable Player screen.
  - **11:** the camera at the title shot, then at the rig's pose once `descending` ends (driven by `advance()`); reduced motion cuts the crane.
  - **12:**
    - the push-in's end pose;
    - the Win's copy and the Final Win's tally;
    - the Final Win's prompt hidden until 1 s.
  - **13:** the rays visible and gold on an ordinary Win and fire on the Final Win; programs at baseline and no rig-guard violation after a Final Win and a new run.
  - **15:** Pip plays `win` during the Win, facing south.
- **Memory.** `renderer.info.memory` returns to its baseline after a pinned Final Win cycle that includes a mummy level (`mummy.spec.ts`, ticket 08), and after a level-10 Final Win → Title → new run cycle (ticket 18). This replaces M2's end-card restart cycle.
- **Ticket 19, acceptance:** the full suite, the NFR results from 18, the playtest result from 16, and the sign-offs. After the human's sign-off of the shell, it deletes `prototype/shell-look` and its worktree (the screens use it as their reference until then).
- **The human plays a whole run, levels 0–10**, on the MacBook (M3) at 1080p, DPR 1, bloom on, in Chromium, plus one run in Safari. They sign off:
  - the `win` clip (14, already signed before 15);
  - the shell as built (10–13, 15) against the prototype;
  - the sidestep (04, `sidestepYaw` included);
  - the eye normalisation (05) on a real crowd.

  The other sign-offs are batched where they can be.

- **Playtest checks**, each recorded on ticket 19 with its measure and a verdict. The threshold is the human's call, and a fail gets a follow-up ticket.
  - **The pack:** deaths per level at 5–10, and whether several aware mummies read (markers, pops, eyes).
  - **Mummies meeting:** overlaps seen, and whether the sidestep reads.
  - **The shell:** a first run from empty storage (name entry → Title → level 0), and a second player.

### Non-functional requirements

- **Frame time.** p95 ≤ 16.7 ms over a full run of levels 0–10, the shell and the Wins included. It's a soft gate, as in M1 and M2. Ticket 18 measures it on real Metal (`nfr.spec.ts`, rewritten to run with the shell on and press through each Win), uncapped and capped.
- **The appearance burst (ticket 18).** Real play, not still mummies:
  - level 10's start under the iris (seven mummies appearing at once);
  - a pinned walk past several mummies on level 8 or 10.

  It passes if no window longer than 0.25 s runs over 33 ms per frame. A failure opens a diagnosis ticket outside M3. A pass closes the question.

- **The bench at 7 mummies (ticket 18).** `bench.spec.ts` gains a level-10 pass with the pack in view (`fencedL10Ms` and the pack's share), recorded next to M2's `fencedL4Ms` in `docs/perf/frame-budget.md`. One ABBA run records what the shared skeleton saved: the baseline is a worktree of the same `main` with ticket 03's merge reverted (`git revert -m 1 <merge>`), so both sides have levels 9–10 and the Win; `pnpm check` passes on the baseline before it's benched.
- **A quiet machine (ticket 18).** Each `BENCH=1` or `NFR=1` run holds the e2e lock, starts only when no other implementer or e2e run is active, and records the load average (`uptime`) with its results. If a quiet machine can't be had, the capped run goes to the human in ticket 19.
- **Programs.** At the post-boot baseline through all 11 levels, the shell, every Win, the Final Win and a new run (`nfr.spec.ts` and the e2e above).
- **Load.** Navigation → the Player screen interactive (`data-ready`), under 3 s on the MacBook (M3), as the median of three warm reloads. This replaces M2's "first `playing`" figure. Everything is loaded and compiled before that point.
- **Memory.** As _Acceptance_ says.
- **Determinism.**
  - A pinned `(seed, level)` replays identically, mummies included, whatever the length of `building`, under `?shell=off` (M2's test, unchanged).
  - With the shell on, every level after a run's first replays identically from its `entering` (ticket 09's unit test).
  - The run's first level's hazards depend on the time spent in the shell (human call). Its layout, pickups, decor and mummies' targeting don't (`hero()` is null until play).
- **Persistence.** Gold survives reload and death, never goes below 0, and storage failure never blocks play or boot (tickets 06 and 10).
- **Browsers.** Chromium and Safari on macOS. E2e runs on Chromium only.

## Issues

Tickets live in [`issues/`](issues/), in three phases:

- **The pack (01–05).** Levels 0–10 walk to their chests (`levels-5-8.spec.ts` extended to 10), with `routes` and `e2e-routes` green over `[0..10]`.
- **The shell (06–15).** A run from the Player screen to the Final Win and back to the Title.
- **Measurement and acceptance (16–19).**

**Unblocking rule (from M1 and M2).** A ticket with a human sign-off checkbox is _agent-complete_ when every other box is ticked, and that unblocks its dependents. The sign-off is a dated line under `## Comments`. It gates only ticket 19, with one exception: ticket 15 waits for ticket 14's sign-off, which is requested at once.

**Critical path:** 01 → 08 → 09 → 12 → 15 → 18 → 19. It's joined at 18 by 01 → 02 → 16 (HITL) → 17, by 09 → 10 → 11 (the load NFR needs the Player screen and Title), by 09 → 13, and at 15 by 14's sign-off. Start with 01, 03, 06, 07 and 14.

**Sizes** are against one ~100K-token agent session: S is well under, M fills most of it, and L is the most one session should take. M2's L tickets touched 10–11 files. **08 and 09 are L at the upper edge** (about 20 and 15 files), most of them mechanical test edits. If either runs out of session, the agent stops at a green unit suite, records where it stopped in the ticket's Comments, and a second session finishes the e2e edits on the same branch before it merges. Nothing merges red.

**Merge hotspots and their order:**

- `src/render/mummies.ts`: 01 (capacity) → 03 → 05 → 04. 04 and 05 touch different code (the drawn transform; the eye glow), so whichever is second rebases. Both edit `look/mummy.ts` and `look.test.ts`.
- `src/main.ts`: 01 (the DEV block) and 07 (the shell-camera call site) in either order, then 08 → 09; after 09, tickets 10–13 and 15 add wiring only, in any order.
- `src/game/state.ts`, `keyboard.ts`, `sim.ts`, `dev-sim.ts`: 07 → 08 → 09.
- `src/render/shell-camera.ts`: created by 07; 11 fills the title shot and crane, 12 the push-in, in separate functions.
- `src/render/look/index.ts`: 07 registers `shell`; nothing else adds a domain.
- `tests/e2e/fixtures/routes.ts`: 01 → 02. `game.ts`: 07 → 08 → 09.
- `src/ui/` shell screens: 08 and 09 create the stand-ins and the shell frame; 10, 11 and 12 each replace one.

| #   | Ticket                                                                                  | Blocked by             | Size                 | HITL     |
| --- | --------------------------------------------------------------------------------------- | ---------------------- | -------------------- | -------- |
| 01  | [Play levels 0–8](issues/01-open-levels-5-8.md)                                         | –                      | M                    | –        |
| 02  | [Levels 9 and 10 (ADR 0006)](issues/02-levels-9-and-10.md)                              | 01                     | M                    | –        |
| 03  | [One skeleton per character instance](issues/03-shared-skeleton.md)                     | –                      | S                    | –        |
| 04  | [The mummy sidestep](issues/04-mummy-sidestep.md)                                       | 01, 03                 | M                    | sign-off |
| 05  | [Eyes normalised by count](issues/05-eye-crowd.md)                                      | 01, 03                 | S                    | sign-off |
| 06  | [Port player-db](issues/06-player-db.md)                                                | –                      | S                    | –        |
| 07  | [Shell plumbing](issues/07-shell-plumbing.md)                                           | –                      | S                    | –        |
| 08  | [The Win replaces the end card](issues/08-win-replaces-end-card.md)                     | 01, 07                 | L                    | –        |
| 09  | [The shell states and the dev bypass](issues/09-shell-states.md)                        | 06, 08                 | L                    | –        |
| 10  | [The Player screen and persistent gold](issues/10-player-screen.md)                     | 09                     | M                    | sign-off |
| 11  | [The Title and the crane](issues/11-title-and-crane.md)                                 | 09                     | M                    | sign-off |
| 12  | [The Win's copy, tally and push-in](issues/12-win-copy-and-push.md)                     | 09                     | M                    | sign-off |
| 13  | [Win rays](issues/13-win-rays.md)                                                       | 09                     | M                    | sign-off |
| 14  | [Pip's win clip](issues/14-pip-win-clip.md)                                             | –                      | M                    | sign-off |
| 15  | [Pip wins in game](issues/15-pip-wins-in-game.md)                                       | 12, 14 (sign-off)      | S                    | sign-off |
| 16  | [Playtest levels 8 → 9 → 10](issues/16-playtest-9-10.md)                                | 02, 04, 05             | S                    | yes      |
| 17  | [Apply the playtest verdict and pin the 9–10 fixture](issues/17-retune-and-pin-9-10.md) | 16                     | S (keep), M (retune) | –        |
| 18  | [NFR re-run at seven mummies](issues/18-nfr-seven-mummies.md)                           | 03, 10, 11, 13, 15, 17 | M                    | –        |
| 19  | [Acceptance](issues/19-acceptance.md)                                                   | all                    | S                    | yes      |

### Requirement owners

The spec text names most owners inline. These are the ones a split could drop:

| Requirement                                                                                                                                                                                                                                                                                                                                                                | Ticket |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `LEVEL_COUNT` replacing `SLICE_LEVELS`, dev `?level`/`?last` ranges, `?seed`/`?level` dev-only and the `location.search` bundle check, capacities from every config, level 5–8 routes, the boot-load comment, the changed tests listed under _Acceptance_                                                                                                                  | 01     |
| Configs 9–10 (provisional), append identity named as ADR 0006's proof, the health invariant, the harness reading 9–10 from `LEVEL_CONFIGS` (b and c from `slice(0, 9)`), level 9–10 routes                                                                                                                                                                                 | 02     |
| `look/shell.ts` (whole), `shellTiming`, `stateSinceMs` and its snapshot field, the `shell-camera.ts` module and call site (with `updateMatrixWorld`), `Session` → `RunTally`, `boot({ shell })` and `withShellOff()` on every direct-`goto` spec, the colour amendment (palette, CLAUDE.md, glossary gold line)                                                            | 07     |
| `win`/`closing`, `ended` and `restart` removed, `continue()`, `final` and `winLocked`, the Win locks, `onRunStart`, the run-tally reset and `hud.setCoins`, the clock test, `bindShellKeys` for the Win, the stand-in Win screen, `continueWin()`, the rewritten journeys                                                                                                  | 08     |
| `player`/`title`/`descending`, `entersTo`, `confirmPlayer(commit)`/`descend()` and their locks, `heroInPlay`, `?shell=off`, the dev guest and the active player, `data-ready`, `bindShellKeys` for the screens, `hudVisible`, the shell frame (logo, scrims, prompt pulse), the stand-in Player and Title, `shell.spec.ts`, shell-on determinism, `__game.players`/`shell` | 09     |
| The Player screen, the guarded `localStorage`, the HUD name tag, persistent gold, the glossary entries                                                                                                                                                                                                                                                                     | 10     |
| The Title, the title shot and crane                                                                                                                                                                                                                                                                                                                                        | 11     |
| The Win and Final Win copy, the tally, the push-in                                                                                                                                                                                                                                                                                                                         | 12     |
| `win-rays.ts`                                                                                                                                                                                                                                                                                                                                                              | 13     |
| The playtest protocol and verdict                                                                                                                                                                                                                                                                                                                                          | 16     |
| Any retune and everything it touches, `provisional` removed, the pinned fixture                                                                                                                                                                                                                                                                                            | 17     |
| Load to the Player screen, the appearance burst, the level-10 bench pass and ABBA, the level-10 memory cycle, the NFR run with the shell, `docs/perf/frame-budget.md`                                                                                                                                                                                                      | 18     |
| CLAUDE.md's status line, the port map's scene rows, the Safari run, the playtest checks, `prototype/shell-look` deleted                                                                                                                                                                                                                                                    | 19     |
