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

**Status:** ready-for-agent

- [ ] Levels 0–8 play; capacities derive from every config
- [ ] No URL parameter is read in production (`build-output.test.ts`)
- [ ] Level 5–8 routes are proven, and `levels-5-8.spec.ts` passes
- [ ] Every changed test is listed in Comments and written against the constants
- [ ] One short real-GPU pass recorded
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
