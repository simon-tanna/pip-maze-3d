# 01: Play levels 0–8

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Open the run to levels 0–8, so levels 5–8 bring two to five mummies at once, and make every URL parameter dev-only. See the spec's _Scope and run_, _Capacities_ and _Acceptance_ (ticket 01's changed tests).

- Retire `SLICE_LEVELS`: `LEVEL_COUNT = LEVEL_CONFIGS.length` in `@core/run-seed`, read in `run-seed.ts`, `state.ts`, `mummies.ts` and `spikes.ts`. Dev `?level=` and `?last=` accept `0 … LEVEL_COUNT − 1`; the director's default `lastLevel` is `LEVEL_COUNT − 1`.
- `MUMMY_CAPACITY` and `SPIKE_CAPACITY` are the max over every config (5 and 25 now).
- `main.ts` reads `location.search` only inside its DEV block; production passes an empty query. `build-output.test.ts` checks `location.search` is absent from the bundle. Add the CLAUDE.md Dev tooling line (dev-only `?seed`/`?level`).
- A comment where the boot `Promise.all` lives: the shell is not a loading screen and must never become one.
- Level 5–8 routes in `routes.ts` (seeds `levelSeed(42, i)`), proven by `e2e-routes.test.ts` over `[0..8]`. New `levels-5-8.spec.ts`: each level booted pinned; level 8 walked to the chest under `hazardsOff`, five mummy slots drawn, no rig-guard violation, programs at baseline.
- Expectations changed on purpose, each written against `LEVEL_COUNT`/`MUMMY_CAPACITY`/`SPIKE_CAPACITY` so ticket 02 changes none: `end-card.spec.ts:36-48` and `mummy.spec.ts:313-332` (`?last=4`); `chamber.spec.ts:73`; `run-seed.test.ts:37,47,59,79,84`; `director.test.ts:317`; `generator.test.ts:117-119`; `nfr.spec.ts:76-85` (`?last=4`); `mummies-view.test.ts:344`; `spikes-view.test.ts:150,155,340-342`.
- This edits `nfr.spec.ts`: run one short real-GPU pass under the lock and record it (spec, _Acceptance_).

**Blocked by:** –

**Status:** resolved

- [x] Levels 0–8 play; capacities derive from every config
- [x] No URL parameter is read in production (`build-output.test.ts`)
- [x] Level 5–8 routes are proven, and `levels-5-8.spec.ts` passes
- [x] Every changed test is listed in Comments and written against the constants
- [x] One short real-GPU pass recorded
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-19 (agent): done on `ticket/01-open-levels-5-8`. `SLICE_LEVELS` is gone: `LEVEL_COUNT = LEVEL_CONFIGS.length` in `@core/run-seed` bounds `?level`/`?last` and is the director's default end (`LEVEL_COUNT − 1`). `MUMMY_CAPACITY` (5) and `SPIKE_CAPACITY` (25) are `Math.max` over `LEVEL_CONFIGS` itself: call made, `mummies.ts`/`spikes.ts` don't import `LEVEL_COUNT`, since slicing the whole array by its own length would be noise; they read every config, which is what the spec asks. `main.ts` reads `location.search` only in its DEV block (production passes an empty `URLSearchParams`); `build-output.test.ts` now also forbids `location.search`. The boot `Promise.all` carries the "the shell is not a loading screen" comment. CLAUDE.md's Dev tooling gains the dev-only URL parameters line. Routes `LEVEL_5`..`LEVEL_8` (seeds 3022023119, 4147109576, 2389943594, 2865258943) were found by a throwaway search that steers off hazards and mummy patrols and splits a leg at any coin it can't avoid (levels 5 and 7 have coin legs); their `hazards` lists are long, so walk them under `hazardsOff(true)`. Level 8's key-2 leg crosses a mummy's spawn tile (13,3). `e2e-routes.test.ts` now requires a route for every level `0 … LEVEL_COUNT − 1`, so ticket 02 must add 9–10 routes to go green. New `levels-5-8.spec.ts`: levels 5–8 each boot pinned (level, start tile, HUD chamber, `sim.mummies().length` and drawn slots = `LEVEL_CONFIGS[i].mummies`, rig at baseline); level 8 walks to its chest under `hazardsOff` with 5 slots drawn and programs at baseline, no violation. **Expectations changed on purpose:** `run-seed.test.ts` (new `LEVEL_COUNT` = `LEVEL_CONFIGS.length` test; pins 2, 5 and `LEVEL_COUNT − 1`; bad level, bad `last` and the two-param case use `LEVEL_COUNT`; `last=LEVEL_COUNT − 1` valid); `director.test.ts` (default end walks `0 … LEVEL_COUNT − 1`); `generator.test.ts` (`generateLevel(LEVEL_COUNT, 1)` throws); `chamber.spec.ts` (`?level=${LEVEL_COUNT}` warns); `mummies-view.test.ts` (capacity is the max over every config, the view holds exactly `MUMMY_CAPACITY` named slots, one fewer character throws; the `eyeMaterial` helper now reads slot 0's eye, because with five slots the old whole-group traverse returned the last slot's); `spikes-view.test.ts` (plates, floor cones and wall frames against `SPIKE_CAPACITY`); `end-card.spec.ts`, `mummy.spec.ts`'s memory journey and `nfr.spec.ts`'s frame-time run boot with `?last=4` (`withLast`). Also a separate `style:` commit runs Prettier on four M3 docs that `feat/m3` left unformatted (`format:check` failed without it). **Results:** `pnpm check` 716 passed / 2 skipped; `pnpm test:e2e` (through the lock) 73 passed / 11 skipped. **Real-GPU pass** (Apple M3, uncapped, the machine NOT quiet: other implementers running; ticket 18 owns the quiet measurement): `BENCH=1 BENCH_PASSES=1`: mean 11.78 ms, p95 13.7, worst 597.3, over33 1, fencedMs 9.01, fencedL4Ms 9.51, mummyMs −0.02 (load average 13.74 before, 8.65 after). `NFR=1 … nfr -g "frame time"` (levels 0–4, `?last=4`): 5442 frames, mean 11.47 ms, p95 13.8, worst 172 (at level 4 tile 9,9), over33 17, programs 33 = baseline, 0 violations (load average 8.04 before, 4.47 after).
- 2026-12-19: Resolved. Merged into `feat/m3` (7f230af). On `feat/m3`: `pnpm check` (724 unit tests) and e2e (73/73, 11 skipped) pass; `pickups-hud.spec.ts` "under reduced motion › the pop scale stays 1" failed once in the full run and passed alone with `--workers=1` (load flake).
