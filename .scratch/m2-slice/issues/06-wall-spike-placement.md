# 06: Place wall spikes in the generator

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Add ADR 0003's wall-spike post-pass to `generateLevel`, test-first. See the spec's _Simulation → Wall spike placement_ (eligibility, `Math.round(0.6 · count)` on `safeRoute`, the level seed, enumeration order, the fairness flag).

- Add `WallSpikeTrap { type: 'wallSpike'; col; row; axis }` to `Trap`, outside `StaticTrapType`.
- The post-pass runs on every returned level. It returns `wallSpikesDropped` when the pass made a fair level unfair, with the wall spikes removed. Core does no environment branching: the director (`src/game`) throws on the flag in dev and tests and warns in production, through an injected `dev` flag.
- Add the fixture `tests/fixtures/generator-wall-spikes.json` via `scripts/make-generator-fixtures.mjs`. The v2 baseline is compared with wall spikes filtered out.
- The decor v2-parity test compares against v2's output minus wall-spike tiles. Add checks that decor and vine spans keep off wall spikes, and that vines keep clear of the tile south of each.
- Regenerate the level 2–4 route `hazards` lists in `tests/e2e/fixtures/routes.ts` (from 03).

**Blocked by:** 03

**Status:** resolved

- [x] Unit tests over level 2–4 seeds: the count equals the floor spikes when enough tiles are eligible; no tile holds two hazards; none sits in the spawn safe zone; `Math.round(0.6 · count)` on the route when room allows; `REST_GAP` holds; `isFair` passes
- [x] Unit test: a synthetic map with fewer eligible tiles than the count places as many as fit
- [x] Unit tests: the director throws on `wallSpikesDropped` in dev and warns in production
- [x] The v2 generator and decor baselines pass with wall spikes filtered out, and the new fixture passes
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-06 (agent): done on `ticket/06-wall-spike-placement` (based on `ticket/03-open-levels`, main merged). `@core/generator` gains `WallSpikeTrap { type: 'wallSpike'; col; row; axis: 'ns' | 'ew' }` (in `Trap`, outside `StaticTrapType`), `GeneratedLevel` (`Level` + `wallSpikesDropped`), `WALL_SPIKE_SALT` (0x85ebca6b), `WALL_SPIKE_ROUTE_SHARE` and the exported post-pass `addWallSpikes(level, seed)`, which `generateLevel` runs on the chosen candidate (and on the fallback, which it leaves untouched if already unfair). Calls made: axis `'ns'` means walls north and south (as vine spans), north-south checked first; eligible means map value 0 (so start and chest are out by value); a tile may not sit orthogonally next to any non-mummy hazard; after the on-route share and the off-route remainder, a last fill tops up from the on-route candidates (with `REST_GAP`) so "as many as fit" holds when off-route room runs out. Over levels 2–4 × (baseline + 60 property seeds) every level gets exactly its floor spike count; about 92% get exactly `Math.round(0.6 · n)` on the route, the rest fewer where `REST_GAP` leaves no room (the test asserts >90% and ≥1). The director takes `dev` (default true, so tests throw; `main.ts` passes `import.meta.env.DEV`) and `warn` (default `console.warn`); in dev the throw happens inside `build`, so it surfaces as `failed` + `onError`. No exhaustive trap switches existed; `decorAvoid`/`spanAvoid` already cover wall spikes through their non-mummy branch. Fixture: `scripts/make-generator-fixtures.mjs` also writes `tests/fixtures/generator-wall-spikes.json` from our own generator (via vite's `runnerImport`), a regression pin, 24 entries. New tests: `tests/unit/wall-spikes.test.ts`, the fixture test in `generator.test.ts`, three director tests, three decor tests. Expectations changed on purpose: the v2 baseline test filters wall spikes; decor parity drops wall-spike tiles from v2's output; `routes.ts` hazards for levels 2–4 (level 2 chest leg +`wallSpike@35,6`; level 3 key +`wallSpike@4,5`, coin +`wallSpike@36,13`, chest +`wallSpike@35,5`; level 4 coin +`wallSpike@18,13`, key2 +`wallSpike@22,11`) and `e2e-routes.test.ts`'s `keyToFlame` key leg; the coin sweep in `generator.test.ts` got a 30 s timeout (it timed out at 5 s on the loaded machine). Not done here: wall spikes aren't loaded into the sim or drawn (tickets 07, 14). E2e: 58 passed, 5 skipped, 1 teardown timeout under machine load (`pickups-hud` reduced motion, level 0, which this ticket doesn't change); that spec passed 7/7 on rerun.
- 2026-12-06: Resolved. Merged into `main` (c63b747). On `main`: `pnpm check` (532 unit tests) and `pnpm test:e2e` (59/64, 5 skipped) pass.
