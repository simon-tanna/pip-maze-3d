# Can a tutorial map run through the sim and the chamber build?

Research for the M4 ticket of the same name. Read-only: no source changed. Primary sources only: this repo at `e515ea7` (main), and v2 at `../pip-maze-v-2` (`src/game/scenes/Tutorial.js`, `lib/tutorial-config.js`, `scenes/Hud.js`, `lib/hazards.js`, `lib/hero.js`, `lib/fx.js`, `scenes/Title.js`). Line numbers are for those trees.

The claims marked **(ran)** were checked by running the real code: a throwaway Vitest file outside the repo built v2's three tutorial maps as `Level`s and fed them to `planChamber`, `planProps`, `isFair`, `createSim` and the blade's `bladeTouches`. Nothing from that run is committed.

## Answer in brief

- **The sim already takes a level, not an index.** `sim.load(SimLevel)` (`src/game/sim.ts:239`, `:742`) takes a map, a pickup layout and explicit flames, spikes, blades and mummies. Nothing in it reads 40 × 15, `LEVEL_CONFIGS`, seeds or coins. A tutorial map with one key, no coins and one hazard plays through it unchanged **(ran)**.
- **The chamber build passes through too.** Every per-level view is sized for the worst case of a 40 × 15 map (`MAP_COLS × MAP_ROWS`), and a 20 × 15 room fits inside every capacity with plenty to spare **(ran)**. The camera rig has no bounds clamp, the shadow fit reads the map's own size, and the padding ring doesn't depend on map size.
- **All the coupling sits in the director** (`src/game/state.ts:314-351`): `seedForLevel` → `generate(index, seed)` → `levelFlames/levelSpikes/levelBlades(traps, seed)`, `levelIndex` doubling as the HUD's "CHAMBER N", the Final Win test and the next build, and a machine with no edge from `title` into a non-run level, from `playing` out, or from `leaving` past the Win.
- **One real break: the blade map.** The generator only ever places a blade in a horizontal corridor, with walls north and south (`src/core/generator.ts:384-389`, `:761`, `:811`). v2's blade phase puts the blade at (5,1), with a wall to the north and open floor to the south. In 3D the spinning blade then kills on (5,2) too, 153 ms per turn, and the south lintel's 0.6 m wall-top bearing ends over open floor. This isn't a code failure. The rule is consistent, since contact means what you see kills. But a tile the generator never allows becomes lethal, and the later look-and-teach ticket has to decide what to do about it.
- **Recommended seam:** a `LevelSource` the director takes in place of `generate`. It returns `{ level, seed, sim: SimLevel, label }` and owns the hazard derivation. The run source wraps today's code byte for byte. A tutorial source returns the three fixed maps with explicit phases. Add a few machine edges (sketch A below). Levels 0–10 can't move, because the run source is the code that's already there.

---

## 1. What assumes a generated level

Verdicts are for a 20 × 15 hand-authored map shaped like v2's `TUTORIAL_CONFIGS`: a start at (1,1), one key, a chest (tile 3), one hazard, open floor, a one-tile wall rim, no coins and no mummies.

- **passes**: works untouched.
- **seam**: works, but the tutorial needs a different input or a switch there.
- **breaks**: wrong behaviour or a throw without a change.

### `src/core`

| Assumption                                                                         | Where                                                                       | Verdict                     | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 40 × 15 (`MAP_COLS`, `MAP_ROWS`)                                                   | `generator.ts:283-285`; used by `chamber-plan.ts:109-112` (`PLAN_CAPACITY`) | passes                      | It's only a capacity: `planCapacity(40, 15)` is the ceiling. Everything that walks a map uses `map.length` and `map[0].length` (`chamber-plan.ts:164-165`, `decor.ts:84-86`, `grid-path`).                                                                                                                                                                                                                                                                  |
| `Level` shape: `map, key, key2, traps, coins, exitCol, exitRow`                    | `generator.ts:66-75`                                                        | passes                      | A tutorial config maps onto it directly: `key: {col: keyCol, row: keyRow}`, `key2: null`, `traps: [trap]`, `coins: []`, `exitCol/exitRow = chestCol/chestRow`. All three maps mark the chest with tile 3 at exactly (chestCol, chestRow), and the start with tile 2 at (1,1).                                                                                                                                                                               |
| Tile vocabulary 0–3                                                                | `grid.ts:3`, CLAUDE.md                                                      | passes (note)               | v2's flame map has a stray **`4`** on its key tile (`tutorial-config.js:51`, (4,10)). Nothing in v2 reads it. In 3D every reader is `=== 1` (wall), `!== 1` (open) or `=== 0` (plain floor: decor, spans, curtains skip it), so `4` acts as an open, undecorated tile, which is right for a key tile anyway. Keeping maps verbatim is safe. Normalising `4 → 0` at load would also be safe.                                                                 |
| `startTile` (exactly one 2)                                                        | `level.ts:4-10`                                                             | passes                      | Each map has one 2.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Spawn safe zone (`SPAWN_SAFE_RADIUS = 2`)                                          | `generator.ts:273`; `sim.ts:528`; `decor.ts:66`                             | passes                      | It's a placement rule inside the generator. The sim only builds it for mummies (none here), and decor only uses it to keep clear of the start. Every hazard is outside it anyway: blade at 4 tiles, flame at 8, spike at 10.                                                                                                                                                                                                                                |
| Blade placement invariant: blades only in a horizontal corridor (walls N and S)    | `generator.ts:384-389`, `:761`, `:811`                                      | **breaks** (blade map only) | See [The blade map](#the-blade-map-the-one-break) below.                                                                                                                                                                                                                                                                                                                                                                                                    |
| Hazard phases are seeded per tile (`levelFlames`, `levelSpikes`, `levelBlades`)    | `hazards.ts:69-87`, `:150-157`; `blade.ts:140-147`                          | seam                        | Given any seed, these give a deterministic phase, so they'd work. But v2's tutorial starts its flame and spike at phase 0 (`createFlameTrap`/`createSpikeTrap` with no `phase`, `hazards.js:106-107`, `:152`), and the demo's timing depends on the phase. The sim already takes explicit `Flame`, `Spike` and `Blade` records, so the tutorial source should build them with chosen phases rather than call the `level*` helpers.                          |
| Pickups: `requiredKeys` from `key2`, the chest by tile value 3                     | `pickups.ts:52-53`, `:83-89`                                                | passes                      | One key, `requiredKeys = 1`. Dual keys come from `key2 !== null`, not from the index, so `key2: null` is enough.                                                                                                                                                                                                                                                                                                                                            |
| Key drop on death (`loseKey`)                                                      | `pickups.ts:92-101`; `sim.ts:814-818`                                       | passes (differs from v2)    | Every chamber rule applies, so a death drops the key. v2's tutorial `resetPip` does **not** drop it (`Tutorial.js:303-319` never touches `keysCollected`). It rarely matters: in all three maps the key lies past the hazard, so you'd have to walk back over the hazard to die holding it.                                                                                                                                                                 |
| `isFair` (key reachable, chest reachable, hazards passable)                        | `generator.ts:522`                                                          | passes **(ran)**            | All three maps come back `fair: true`. A unit test for the tutorial source could assert this.                                                                                                                                                                                                                                                                                                                                                               |
| `LEVEL_CONFIGS` by index, `LEVEL_COUNT`, `levelSeed`, `seedForLevel`, `restartRun` | `generator.ts:146-155`, `:157`; `run-seed.ts:14`, `:113-122`                | seam                        | A tutorial never generates, so it must never reach `seedForLevel(run, index)` or `generate(index, …)`. Its index must not be a run index (see the director rows).                                                                                                                                                                                                                                                                                           |
| Chamber plan, prop plans (`planChamber`, `planProps`) and decor avoid sets         | `chamber-plan.ts:114-174`; `decor.ts:56-68`, `:144-158`, `:226-250`         | passes **(ran)**            | Seed 12345 (v2's `TUTORIAL_SEED`, `Tutorial.js:24`): caps 66 (+612 padding), faces 62, floors 234, contact 62, 3–5 decor props, 0 spans (no corridors), 3–4 curtains. The blade's `face_slot` and `cap_slot` land on (5,0) as they should. 3D's `decorAvoid` (critical path and spawn zone) is wider than v2's tutorial avoid set (start, key, chest and trap only, `Tutorial.js:75-80`), so the props won't match v2's. That's fine: decor is visual only. |

### `src/game`

| Assumption                                                                                                               | Where                                                     | Verdict          | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sim.load(SimLevel)`                                                                                                     | `sim.ts:239-245`, `:742-763`                              | passes **(ran)** | Loading the blade map with `blades: [{ tile: {col: 5, row: 1}, phase: 0 }]`, going `building → entering → playing` and walking the hero works with the real rules (steps, input, contact, death).                                                                                                                                                                                                                                                                                                                                         |
| Hazard clock starts at `entering`, and `load` stops it                                                                   | `sim.ts:387-391`, `:749`                                  | seam             | `load` sets `levelStartTick = null`, so `levelMs()` reads 0 until the next `entering`. A tutorial can't use `load` mid-play to put the hero back at the start (v2's demo ends that way, see §2). That needs either a new `sim` call that returns the hero to its start tile without a reload, or a real kill.                                                                                                                                                                                                                             |
| Kills and moves only while `playing`                                                                                     | `sim.ts:453` (`killable`), `:657`                         | seam (demo)      | The demo has to run in `playing`: the hero only moves there, and that's also where the demo's crossing is judged by the real rules. Player keys must be gated at the keyboard (`bindKeyboard` takes any object with `press`, `release` and `clear`, `keyboard.ts:80-83`, so a wrapper is enough), and the demo presses `sim.input` itself, as `dev-sim` does.                                                                                                                                                                             |
| Coins bank to the run tally and player gold                                                                              | `sim.ts:633`; `main.ts:326-329`                           | passes           | `coins: []` means no `coin` event, so nothing reaches `tally` or `player-db`. No gold, as decided.                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Mummy capacity, mummy safe zone, pathfinder                                                                              | `sim.ts:520-530`                                          | passes           | No mummies: `setMummies([])` returns early.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Director builds by `seedForLevel` → `generate(index, seed)` → `level*` helpers                                           | `state.ts:314-351` (`:319-333`)                           | **seam**         | The one place where the index and seed decide the level. The `generate?` option (`state.ts:190-191`, `:260`) can already be swapped, but it's keyed by `(index, seed)`, its hazards still go through the seeded `level*` helpers, and it would give the tutorial a run index.                                                                                                                                                                                                                                                             |
| `levelIndex`: the next build (`build(levelIndex + 1)`), `final = levelIndex >= lastLevel`, the HUD title, the Win's copy | `state.ts:297`, `:448-452`; `main.ts:401-403`, `:552-555` | **seam**         | A tutorial phase put into `levelIndex` would make `closing` build run level `phase + 1`, and could trip `final`. The tutorial needs its own build identity (`kind: 'tutorial', phase`).                                                                                                                                                                                                                                                                                                                                                   |
| Machine edges (`NEXT`)                                                                                                   | `state.ts:41-53`                                          | **seam**         | Missing for the tutorial: (a) a way in from the Title (`title` → only `descending`); (b) skipping the Win (`leaving` → only `win`); v2 goes chest → sparkle → iris → next phase; (c) X out of `playing` (`playing` → only `leaving`); (d) back to the Title over a live chamber, which today only happens after a Final Win (`newRun`, `state.ts:354-363`, `nextScreen = 'title'`). The Title lies over a built chamber (GLOSSARY "Shell"), so leaving the tutorial for the Title means building a run level behind it, as `newRun` does. |
| `chestOpened` → `leaving` → `win`                                                                                        | `state.ts:365-370`, `:445-446`                            | seam             | It works if the Win is kept, but v2 has no Win between phases (see §2).                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| HUD visibility and hero in play                                                                                          | `state.ts:106-118`                                        | passes           | The tutorial plays in `playing`, so the HUD shows and the hero counts as in play.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

### `src/render`

| Assumption                                                              | Where                                                                                                       | Verdict           | Notes                                                                                                                                                                                   |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chamber kit instance pools sized `PLAN_CAPACITY` (40 × 15 plus padding) | `chamber.ts:104-108`, `:131-135`; `chamber-plan.ts:96-112`                                                  | passes **(ran)**  | Capacities: cap 1392, face 1145, floor 600, contact 1255, per variant mesh. The tutorial's totals (66 + 612 caps, 62, 234, 62) fit easily. The throw at `chamber.ts:133` can't trigger. |
| Padding ring (`PADDING` 9/9/5/4 tiles)                                  | `chamber-plan.ts:50`, `:166-172`                                                                            | passes            | Sized from the camera frustum, not the map, so it rings a 20-wide room just as well.                                                                                                    |
| Decor and vines pools `MAP_COLS × MAP_ROWS`                             | `render/decor.ts:42`, `:131`; `render/vines.ts:50`, `:161`                                                  | passes            | 600 per kind or variant, against at most 5 props and 4 curtains.                                                                                                                        |
| Camera rig bounds                                                       | `camera-rig.ts:48-64`                                                                                       | passes            | There is no clamp: the focus follows the hero plus `lead`. `mazeBounds` is only used for the shadow fit.                                                                                |
| Shadow frustum fit                                                      | `main.ts:379-383`; `lights.ts:96-103`                                                                       | passes            | Fit from the map's own `cols × rows`. A smaller room gives a tighter frustum, so slightly crisper shadows. That's a look difference, not a fault.                                       |
| Flame-pool allocator                                                    | `flame-pools.ts:27-39`                                                                                      | passes            | Ranks by state, then distance. Works with one flame.                                                                                                                                    |
| Spike and mummy capacities from `LEVEL_CONFIGS` maxima                  | `spikes.ts:66`; `mummies.ts:80`                                                                             | passes            | Module constants. One spike and no mummies are well under them.                                                                                                                         |
| Pickups view: `coins, key, key2, exitCol, exitRow`, seeded coin phases  | `render/pickups.ts:60-66`, `:219-239`                                                                       | passes            | Takes the `Level` as is. The seed only phases coins, and there are none.                                                                                                                |
| FX reseeded per level                                                   | `main.ts:396`; `fx.ts:338-339`                                                                              | passes            | Needs some seed: pass the tutorial's constant.                                                                                                                                          |
| Blade view: lintels on both wall tops, haft through wall slots          | `blades.ts:1-4`, `:76-86`; `blender/scripts/build_blade.py:70` (`LINTEL_HALF_LENGTH = TILE_SIZE / 2 + 0.6`) | **breaks** (look) | See [The blade map](#the-blade-map-the-one-break).                                                                                                                                      |
| Programs and lights fixed after boot (`rig-guard`)                      | CLAUDE.md "Art direction"; `main.ts:584-587`                                                                | constraint        | Nothing to change for the maps. Any new 3D tutorial object (a guide arrow) must be warmed at boot like `win-rays` or the blade prototype (`blades.ts:98-102`), or the guard fires.      |

### `src/ui`

| Assumption                                  | Where                                 | Verdict          | Notes                                                                                                                                                                        |
| ------------------------------------------- | ------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HUD title `CHAMBER ${index + 1}`            | `hud.ts:199-200`; `main.ts:401-403`   | seam             | v2 shows `TUTORIAL · BLADE TRAP` and so on (`Tutorial.js:108`). `hud.level` needs a label, not an index.                                                                     |
| Key slots from `requiredKeys`               | `hud.ts:199-221`                      | passes           | One slot.                                                                                                                                                                    |
| Coin panel and name tag (the player's gold) | `hud.ts:6`, `:107-117`; `main.ts:256` | seam             | v2's tutorial HUD shows neither: the coin panel is built only in `chamber` mode, and no `player` is passed (`Hud.js:75-76`, `:89`). With no gold in the tutorial, hide them. |
| `chestLocked` → toast "Find the key first!" | `main.ts:331`                         | passes (differs) | v2's tutorial says nothing on a locked chest (`Tutorial.js:321-338`). It's harmless, arguably helpful.                                                                       |
| Shell keys route only shell and Win states  | `keyboard.ts:62-77`                   | seam             | X (exit), and 0/1 if phase skipping is kept, are keys pressed in `playing`. They need a router entry, kept off the grid input.                                               |

### The blade map: the one break

v2's blade phase (`tutorial-config.js:8-33`) places the blade at (5,1): wall at (5,0), **open floor at (5,2)**. The generator never does this: `isHorizontalCorridor` requires walls north and south (`generator.ts:384-389`), and a blade drawn elsewhere becomes a flame (`:761`).

The 3D blade (ADR 0002) spins a full turn north–south every 1.6 s (`hazards.ts:31`, `blade.ts:123-127`). It has a 2.0 m arm on a 2.45 m pivot and a head reaching 0.62 m past the arm (`blade-shape.json`). **(ran)** `bladeTouches` with the hero's 0.4 m capsule, phase 0, every ms of a turn, at distance `u` south of the blade's tile centre:

| u (m)          | lethal ms per 1600 ms turn | θ range |
| -------------- | -------------------------- | ------- |
| 0 (blade tile) | 249                        | −28…28° |
| 1              | 269                        | 2…62°   |
| 1.5            | 257                        | 18…76°  |
| 2 (tile south) | **153**                    | 39…73°  |
| ≥ 2.5          | 0                          | —       |

So the hero standing on (5,2) dies, and the sim confirms it: the hero walked south one tile and east four to (5,2), stood still for 200 ticks, and got `died` with cause `blade` at (5,2). In a generated level that tile is always a wall. Effects:

- **Rule:** a second lethal tile, under the head's downswing, that v2 never had. It's consistent with "what you see kills", but it's a new lesson nobody designed. Anyone who walks around the blade through row 2 learns it the hard way.
- **Look:** the lintels run 0.6 m onto each wall top (`build_blade.py:70`). The south ends hang over open floor with no wall under them. The north side is fine: `planChamber` slots the cap and the south face of (5,0) **(ran)**.
- **Options for the later ticket** (not decided here): keep the map verbatim and accept or dress the south side (a pillar or wall stub as decor); or change the map. That would break "maps verbatim". A wall at (5,2) would make (5,1) a corridor mouth, not a corridor. Fully matching the generator needs walls along the whole of row 2 under the blade, which changes the room.

The flame and spike maps put their hazard in open floor. Both kill the whole tile, whatever surrounds it, so they pass.

---

## 2. What v2's Tutorial does

### Structure

- Three phases, one `TutorialScene` started with `{ phase }` (`Tutorial.js:31-32`). From the Title: the `TUTORIAL` button or focus → Enter (`Title.js:70-72`, `:177-179`). Phase ≥ 3 shows the completion screen instead of a map (`Tutorial.js:47-55`).
- Maps: `TUTORIAL_CONFIGS` (`tutorial-config.js:4-100`), each 20 × 15, a walled open room with start (1,1):

| Phase | name         | trap        | key    | chest  | instruction                                             |
| ----- | ------------ | ----------- | ------ | ------ | ------------------------------------------------------- |
| 0     | `Blade Trap` | blade (5,1) | (14,1) | (18,1) | "Wait for the blade to reach the top, then move right!" |
| 1     | `Flame Trap` | flame (4,6) | (4,10) | (4,13) | "Wait for the flame to cool down, then move down!"      |
| 2     | `Spike Trap` | spike (4,8) | (4,12) | (4,13) | "Wait for the spikes to retract, then move down!"       |

- Every map is open floor, so the player can always walk around the hazard. Only the demo and the arrow teach the crossing.
- Chamber art: `drawChamber` with `TUTORIAL_SEED = 12345` and `planDecor` avoiding start, key, chest and trap (`Tutorial.js:24`, `:75-84`). The chest glows with a gold light (`:86-90`). The key bobs 3 px over 900 ms and has a light (`:152-163`). The hero has a torch. Vignette.
- `hideDpad()` on create (`Tutorial.js:114`): v2's tutorial is keyboard-only on touch devices.
- HUD: launched in `tutorial` mode (`Tutorial.js:105-112`). Title `TUTORIAL · <NAME>`, one key slot, no coin panel, no name tag (`Hud.js:71-90`). Plus the tutorial furniture (`Hud.js:163-193`):
  - instruction panel at (130, 650), 700 × 56, accent `P.FIRE`, `CREAM` 18 px body text, centred, wrapping at 680;
  - label `0 / 1  PHASE     X  EXIT` (11 px, `STONE_LIGHT`) bottom right;
  - hint at y 96 in `FIRE_HOT` on an `EMBER`-accented panel; it holds 1500 ms, then fades over 2500 ms; a new hint replaces the old;
  - `instruction-fade`: 400 ms alpha to 0, `Sine.easeOut`.

### Movement and hazard checks (its own, not `GameScene`'s)

- `tryMove` (`Tutorial.js:221-260`): a 120 ms linear tween per tile. It refuses moves while moving, won or dying. On landing it runs `checkHazards` (flames, mummies), `checkBladeHazards`, `checkSpikeHazards`, `checkWin`, then chains the next held input. Input comes from the shared `createGridInput` and is ignored while the demo runs (`:212-214`).
- Go-live re-checks: the flame's `onIgnite` → `checkHazards`; the spike's `onActive` → `checkSpikeHazards`; the blade's `onEnter` (|θ| crossing below 22°) → `checkBladeHazards` (`:134-150`).
- **Blade rule: tile and angle, not contact.** Deadly on the blade tile only, while |θ| < 22° (`checkBladeHazards`, `:281-290`; `bladeIn` in `hazards.js:182-190`). The pendulum swings ±40° with `Sine.easeInOut`, 1100 ms per half swing (`hazards.js:21-30`, `:168-176`). Each pass spends 408 ms inside |θ| < 22° (θ = −40·cos(πt/1100), |cos| < 0.55), two passes per 2200 ms, so **37 % of the time lethal, on that tile only, and only checked on landing or when the zone is entered**. A mid-step pass doesn't count. Compare 3D contact: 249 ms per 1600 ms (15.6 %) at the tile centre, checked every tick including mid-step, plus 153 ms on the tile south (§1). This is the ADR 0002 gap. The decision says not to port it.
- Flame and spike lethality is `rect.active` (`hazards.js:76-89`, `:116-133`): the same whole-tile rule as the chamber's. Phase 0 for both (no `phase` option): the flame starts its telegraph at t = 0 (`hazards.js:106-107`), the spike too (`delayedCall(0, cycle)`, `:152`). Timings `HAZARD_TIMING`: telegraph 500, flameOn 2000, flameOff 2000, spikeRise 150, spikeUp 2000, spikeOff 2000. These are the same numbers as 3D's `HAZARD_TIMING` (`hazards.ts:21-32`).

### Death and respawn

`resetPip` (`Tutorial.js:303-319`):

1. The hero's tile goes to start at once, and `_dying` is set.
2. `flash(P.BLOOD, 0.22, 300)`.
3. `hero.die(facing)`: hit flash for 80 ms, a 6 px knockback over 110 ms, then a squash-out over 160 ms, then a puff (`hero.js:87-103`).
4. Respawn, then `setInvulnerable(1000)`: 1 s of grace, flickering at 80 ms (`hero.js:127-145`).
5. `_dying` clears 260 ms after the respawn.

The key is **not** dropped. Hints by cause, shown before the reset:

| cause             | hint (`Tutorial.js`)                                          |
| ----------------- | ------------------------------------------------------------- |
| flame             | "The flame is active. Wait for it to cool down." (`:266`)     |
| blade             | "The blade was still swinging. Wait longer!" (`:285`)         |
| spike             | "The spikes are still up. Wait for them to retract." (`:296`) |
| mummy (dead path) | "Avoid the mummy!" (`:274`)                                   |

The 3D sim's death (`DEATH_TIMING` gone 270, unlock 530, grace 1000; `sim.ts:74-82`) is close to these timings. Its `died` event carries `cause.kind` (`flame`, `floorSpike`, `blade`), which is enough to choose the hint.

### The demo

`runAutoDemo` (`Tutorial.js:459-500`) and `generateDemoSequence` (`:502-535`):

- It starts **1000 ms** after create. The iris opens over 360 ms. It shows the instruction and sets `_demoRunning`, which blocks player input.
- `approachDirection(trap)` (`:414-418`): vertical if the trap's row differs from the start row (down or up toward it), else horizontal. Blade: east. Flame and spike: south.
- Sequence: walk columns to the approach column, then rows to the tile before the trap. Each step is `tryMove`, then a **250 ms** delay (a 120 ms step plus 130 ms idle). Then `waitUntilSafe` polls `isSafeToMove` every **100 ms**. Then **two fast moves** chained on landing (2 × 120 ms) across the trap. Then wait **2000 ms**. Then **`resetPip()`**: the demo ends with the full death beat (BLOOD flash, poof, grace) but no hint, and input is released.
- Demo paths:

| Phase | approach steps               | crossing        | ends at |
| ----- | ---------------------------- | --------------- | ------- |
| blade | 3 × east to (4,1)            | → (5,1) → (6,1) | (6,1)   |
| flame | 3 × east, 4 × south to (4,5) | → (4,6) → (4,7) | (4,7)   |
| spike | 3 × east, 6 × south to (4,7) | → (4,8) → (4,9) | (4,9)   |

The key is never reached, so the demo never holds a key.

- `isSafeToMove` (`:448-457`): blade, `!zone.active()` (|θ| ≥ 22°); flame and spike, `!active && !telegraph`. For the spike that means `retract` and `off` count as safe.
- 3D equivalent: "is a crossing safe now?" has to be asked of the 3D rules.
  - Flame: `flameState` is `off`.
  - Spike: `spikeState` is in {`off`, `retract`}.
  - Blade: there's no tile state, so it needs a pure core helper that sweeps the hero's `stepPosition` across the two steps against `bladeTouches(bladeAngle(t + dt, phase), …)`. **(ran)** At phase 0, a two-step east–west crossing from (4,1) to (6,1) is safe for 1337 of every 1600 ms of start times, so a polling demo finds a window quickly.

### The guide arrow

`showArrow`, `hideArrow` and `updateArrow` (`Tutorial.js:384-445`), run every frame, including during the demo:

- It shows only when the hero stands on the approach tile (the trap's neighbour on the approach side), `isSafeToMove(trap)` holds and the hero isn't moving.
- The arrow sprite (`HAZARD_KEYS.arrow`, `ui-arrow`, 13 × 11 px) sits on the next tile (the trap tile), rotated toward the move: 90° east, −90° west, 180° south, 0° north.
- Scale bobs 2 → 2.4 over 450 ms, yoyo, `Sine.easeInOut`. It fades in to alpha 1 over 150 ms and hides instantly.
- It is otherwise hidden. It never points back toward the start.

### Phase transition and completion

- Chest with the key (`checkWin`, `Tutorial.js:321-338`): the instruction fades, 24 sparkles burst at the hero, then **250 ms** later the iris closes over **360 ms** on the hero and the next phase starts. There is no Win screen.
- Key pickup: 16 sparkles, `hitStop(60)`, `flash(P.CREAM, 0.2, 200)`, then the HUD key slot fills (`:340-358`). 3D already does all of this (hit-stop 4 ticks, sparkles via `fx.listen`).
- Keys during a phase: **0** previous phase (from phase > 0), **1** next phase (from phase 2 it goes to completion), **X** to the Title (`:216-218`, `:537-549`). There's no lock and no transition: `scene.start` cuts.
- `TUTORIAL COMPLETE` (`showOptionsScreen`, `:551-574`):
  - `SHADOW` backdrop;
  - `GOLD` rays at alpha 0.3, additive, scale 4, turning once every 60 s;
  - "TUTORIAL COMPLETE" (logo, 54 px), and "You're ready to explore the temple." (body 22, `STONE_LIGHT`);
  - buttons `BACK TO MAIN` (Title) and `START GAME` (focused). Hover moves the focus, arrows don't;
  - footer `ENTER  START GAME     SPACE  MAIN MENU`;
  - **Enter** always starts `GameScene` level 0 with Pip, skipping the Title. **Space** goes to the Title. Enter ignores focus.

### Dead code in v2's Tutorial

- `createMummy` (`Tutorial.js:165-208`: a 600 ms step timer, a 400 ms linear tween and `patrolCols` bouncing) and the mummy loop in `checkHazards` (`:272-278`). No tutorial config has a mummy trap.
- `this._bladeTweens` is stored and never read (`:36`, `:143`).
- The stray map value `4` (`tutorial-config.js:51`) is read by nothing.

### Art-direction flags for the look-and-teach ticket

v2's tutorial UI uses reserved colours outside the current exceptions:

- the instruction panel's `FIRE` accent;
- the hint's `FIRE_HOT` text and `EMBER` panel;
- the completion screen's `GOLD` rays.

The M3 amendment (CLAUDE.md "Art direction") covers only the Player screen's `FIRE_HOT` error and the Win and Final Win rays. The tutorial needs its own amendment, or different colours.

---

## 3. The smallest seam

Constraint: levels 0–10 must stay seed-identical. That holds if the run path still calls exactly `seedForLevel` → `generate` → `levelFlames/levelSpikes/levelBlades` with the same arguments. Both sketches leave `generateLevel`, `levelSeed` and the `level*` helpers untouched. The existing generator fixtures and director tests guard them.

### Sketch A (recommended): a `LevelSource` the director builds from

```ts
// src/game/state.ts (sketch, not built)
export interface LevelBuild {
  kind: 'run' | 'tutorial';
  index: number; // run level, or tutorial phase
  seed: number; // what views seed from (chamber plan, props, FX)
  level: Level; // the views' level (map, pickups, traps)
  sim: SimLevel; // what sim.load takes: hazards with their phases
  label: string; // HUD title: 'CHAMBER 3' | 'TUTORIAL · BLADE TRAP'
}

// The run source: today's build body, verbatim.
function runSource(run: RunStart, generate = generateLevel) {
  return (index: number): LevelBuild => {
    const seed = seedForLevel(run, index);
    const level = generate(index, seed);
    return {
      kind: 'run',
      index,
      seed,
      level,
      label: `CHAMBER ${index + 1}`,
      sim: {
        ...level,
        flames: levelFlames(level.traps, seed),
        spikes: levelSpikes(level.traps, seed),
        blades: levelBlades(level.traps, seed),
        mummies: level.traps.filter((t): t is MummyTrap => t.type === 'mummy'),
      },
    };
  };
}

// src/core/tutorial-config.ts: v2's TUTORIAL_CONFIGS verbatim (the port map already plans it)
// + tutorialLevel(phase): LevelBuild with phase-0 hazards, seed 12345 (v2's TUTORIAL_SEED).
```

What it costs:

- `build(index)` becomes `build(source(index))`. The `wallSpikesDropped` check stays in the run source.
- The director keeps `levelIndex` for the run and adds `mode: 'run' | 'tutorial'` plus `phase`. `final` and `build(levelIndex + 1)` are only read in run mode.
- `ChamberView.build(LevelBuild)` gains `label`. `hud.level` takes `{ label, requiredKeys, showGold }`. The views already read only `level` and `seed`, so they pass untouched.
- Machine edges, the smallest set, with no new states:
  - `title → closing`: the iris over the Title, then build tutorial phase 0;
  - `leaving → closing`: tutorial only, skipping the Win. Run `chestDelayMs`, then the iris, then the next phase, or completion after phase 2;
  - `playing → closing`: X. It builds `run.level` with `nextScreen = 'title'`, as `newRun` does, but keeps the run.
- The completion screen can be a `win` variant (`final`-like, keyed). Enter builds `run.level` into `playing` or `descending`. Space builds it into `title`.
- Sim additions:
  - a `returnToStart()` (or a `kill({ kind: 'demo' })` path) for the demo's end. `load` won't do, because it stops the hazard clock (`sim.ts:749`);
  - nothing else. The demo drives `sim.input`, and a keyboard wrapper gates player keys while it runs.
- Core additions: `tutorial-config.ts` (data), and a pure `crossingSafe(…)` that judges the blade crossing for the demo and the arrow.
- Tests:
  - the run source returns byte-identical `SimLevel`s to today's for, say, 0–10 × a few seeds;
  - the tutorial levels pass `isFair`;
  - a director test for the new edges.

### Sketch B: a separate tutorial director over the same machine, sim and views

A `createTutorialDirector` would own the phases, the demo, the arrow and the exits, calling `sim.load` and `view.build` itself. The run director would be paused while it runs, and would hand back by building `run.level` for the Title.

- **For:** no change at all to `createDirector` or its tests, and the tutorial's flow (no Win, phase skips) lives in one place.
- **Against:** two writers to one machine and one sim. Both directors stamp `stateSinceMs` and both listen to `chestOpened` (`state.ts:365`), so one has to be muted. The iris, `precompile` and `ready` handling (`state.ts:340-350`) would be duplicated. And the Title-over-a-live-chamber handoff still needs the run director's `build(run.level)` with `nextScreen = 'title'` exposed. It looks smaller than A, but it spreads state across two owners.

### Recommendation

**Sketch A.** The sim and every view already take a level rather than an index. The only generated-level coupling is the six lines in `state.ts:319-333`, plus `levelIndex`'s three readers. Pulling those behind a `LevelSource` with an explicit `SimLevel` and label is a pure refactor for the run (provable with a byte-identity test). It gives the tutorial phase-0 hazards without going through seeded phases, and it keeps one owner for the machine.

The real open question isn't code. It's the blade map's south side (§1): keep v2's map and accept, or dress, a lethal, lintel-overhung tile south of the blade; or change the map against "maps verbatim". That belongs to the look-and-teach ticket.
