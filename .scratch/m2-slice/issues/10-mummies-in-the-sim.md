# 10: Mummies in the simulation

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Level 4's mummy lives in the sim: it ticks, dies on hazards, and kills the hero on contact. See the spec's _Mummies_ (deaths, landing re-check, contact, events, dev sim) and ADRs 0004–0005.

- Build mummy controllers from `MummyTrap`s on load, ticked in step 3 in trap order, with `ctx` from the sim (`isLiveForMummy` excludes blades).
- Mummy deaths: on landing, on a go-live on its logical tile, and from blade contact mid-step (step 4).
- A surviving mummy landing re-checks the hero against **flames only** (strict v2 parity).
- Hero–mummy contact in step 4 (centres under 0.8 m, gated). A mummy kill sets `DeathCause.from`.
- Events `mummyState`/`mummyDied` (`atMs`). `sim.mummyPosition(index, alpha)`, with `index` stable after deaths. `__game.sim.mummies()` and `mummiesOff`. `hazardsOff` also stops mummy kills.
- Add a headless self-thinning harness (a script plus a unit-test smoke run): 100 level-4 seeds, the hero walking the fair route with hazards off for them. It reports the share of seeds where the mummy leaves patrol, and the share where it dies on a blade within 60 s, split into chase and return.

**Blocked by:** 08, 09

**Status:** resolved

- [x] Unit tests: each death path; a mummy dies on a go-live during the hero's dying window; a chest landing on the same tick as mummy contact resolves as death
- [x] Unit tests: the ADR 0005 head-on swap is caught; neighbours never touch; grace blocks contact; a mummy kill records the mummy's mid-step `from`
- [x] Unit tests: the landing re-check kills a hero standing in a live flame; it skips spikes; a dying landing doesn't re-check
- [x] Unit tests: determinism (two sims give identical traces); hit-stop freezes mummies; a pinned headless blade lure kills a mummy
- [x] The harness runs, and its first numbers are in the comments
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-12 (agent): done on `ticket/10-mummies-in-the-sim` (reset onto `ticket/09-kill-order` because 09 wasn't merged yet, then merged `main` twice). **Sim** (`src/game/sim.ts`): `SimLevel`/`SimOptions` take `mummies?: readonly MummyTrap[]`, and the director (`state.ts`) passes `level.traps` filtered to mummies. Controllers are rebuilt on every `load` with one shared pathfinder and this `ctx`: `safeZone = tilesWithin(map, start, SPAWN_SAFE_RADIUS)`; `hero()` = the hero's tile, or null while dying; `isLiveForMummy` = any lethal whole-tile hazard (flame `on`, spike `up`; never a blade).
  - Step 2: a go-live kills every live mummy whose logical tile it is.
  - Step 3 ticks the live mummies in trap order on `levelMs`, so hit-stop and `leaving` freeze them. `onLand` kills a mummy that lands on a lethal tile, or else re-checks the hero against flames only (gated by `killable()`).
  - Step 4 runs blades vs the hero, then blades vs each mummy (`bladeTouches` at `mummy.position`, no grace), then each mummy vs the hero. The last uses the new `bodiesTouch(a, b)` in `@core/blade` (centres < 2 × `BODY_CAPSULE.radius`), is gated by `killable()`, and sets cause `{ kind: 'mummy', from: <the mummy's position that tick> }`.
  - Events: `mummyState { index, state, atMs }` and `mummyDied { index, atMs, position, cause }`.
  - `sim.mummies()` returns `MummyNow { index, state, from, to, progress (1 between steps), facing, alive }` in trap order, dead ones included. `sim.mummyPosition(index, alpha)` reads `levelAt(alpha)`; for a dead mummy it's where it died.
  - `sim.mummiesOff` is a live flag that persists across loads, like `ignoreHazards`. While it's set, every pass skips the mummies and `mummies()` is empty; turning it back off resumes them where they were. `ignoreHazards` stops mummy kills through `killable()`.
  - Dev sim: `__game.sim.mummies()` and `mummiesOff(bool)` (`spikes()` already existed). I didn't add them to the e2e `game` fixture; ticket 11 can add what it needs.

  **Tests:** `tests/unit/sim-mummies.test.ts` (18 tests) runs on a hand-made corridor map with the start hidden behind a wall. Mutation-checked: each of these fails 1–4 tests: dropping the contact gate, using v2's tile-occupancy contact, re-checking spikes, dropping the go-live or blade mummy kills, re-checking before a dying landing, or moving the contacts after the landing. Not covered: `hero()` returning the tile while dying. It makes no observable difference here, because a dying hero sits on the start, inside the safe zone. Notes on the less direct tests:
  - The neighbours test checks every body configuration on a 4×4 grid against `bodiesTouch` (the sim's contact predicate), not through the sim.
  - The swap and chest-landing tests search the hero's wait time for the runs that qualify.
  - The blade lure is pinned to **seed 4** (`levelBlades([{blade (9,1)}], 4)`), found by search.
  - The grace test can't keep a mummy on the hero's tile until grace ends: the patrolling mummy walks through the hero under grace and moves on. So after grace the hero steps back into the mummy, to show contact kills again.

  **Harness:** `tests/unit/support/mummy-thinning.ts`, with `support/level-sim.ts` (it loads a generated level the way the director does and gives its fair-route moves). `pnpm sim:thinning` runs the full report (added to `CLAUDE.md`). `mummy-thinning.test.ts` smoke-runs 3 seeds, checking that the hero reaches the chest and that the run is deterministic. **First numbers** (level 4, seeds 1–100 used directly as level seeds, 60 s each; the hero walks start → key(s) → chest with hazards off, then stands on the chest):
  - the mummy leaves patrol on **20%** of seeds;
  - it dies on a blade within 60 s on **0%** (chase 0%, return 0%);
  - it dies on a flame or spike on 6%.

  So with this hero, blades barely thin level 4's mummy. Mummies die more often on whole-tile hazards: one goes live under them, or they walk onto a live goal tile.

  No existing test expectations changed. `pnpm check`: 641 unit tests pass after the last merge. `test:e2e` through the lock, run after the first merge of `main`: 64 passed, 6 skipped. The second merge brought only ticket 14's wall spike look (render, GLB, captures), nothing the sim depends on, so I didn't rerun e2e after it. The existing level-4 e2e walks run under `hazardsOff`, so the mummy, now live but not yet drawn, doesn't affect them.

- 2026-12-12: Resolved. Merged into `main` (28d006a). On `main`: `pnpm check` (641 unit tests, 1 skipped) and `pnpm test:e2e` (64/72 passed, 8 skipped) pass.
