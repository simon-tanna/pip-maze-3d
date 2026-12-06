# 06: Place wall spikes in the generator

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Add ADR 0003's wall-spike post-pass to `generateLevel`, test-first. See the spec's _Simulation → Wall spike placement_ (eligibility, `Math.round(0.6 · count)` on `safeRoute`, the level seed, enumeration order, the fairness flag).

- Add `WallSpikeTrap { type: 'wallSpike'; col; row; axis }` to `Trap`, outside `StaticTrapType`.
- The post-pass runs on every returned level. It returns `wallSpikesDropped` when the pass made a fair level unfair, with the wall spikes removed. Core does no environment branching: the director (`src/game`) throws on the flag in dev and tests and warns in production, through an injected `dev` flag.
- Add the fixture `tests/fixtures/generator-wall-spikes.json` via `scripts/make-generator-fixtures.mjs`. The v2 baseline is compared with wall spikes filtered out.
- The decor v2-parity test compares against v2's output minus wall-spike tiles. Add checks that decor and vine spans keep off wall spikes, and that vines keep clear of the tile south of each.
- Regenerate the level 2–4 route `hazards` lists in `tests/e2e/fixtures/routes.ts` (from 03).

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Unit tests over level 2–4 seeds: the count equals the floor spikes when enough tiles are eligible; no tile holds two hazards; none sits in the spawn safe zone; `Math.round(0.6 · count)` on the route when room allows; `REST_GAP` holds; `isFair` passes
- [ ] Unit test: a synthetic map with fewer eligible tiles than the count places as many as fit
- [ ] Unit tests: the director throws on `wallSpikesDropped` in dev and warns in production
- [ ] The v2 generator and decor baselines pass with wall spikes filtered out, and the new fixture passes
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
