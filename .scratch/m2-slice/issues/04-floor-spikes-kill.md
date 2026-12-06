# 04: Floor spikes kill

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Floor spikes cycle on v2's timing and kill the hero, through a whole-tile hazard path shared with flames. The view is greybox. See the spec's _Simulation → Spikes_ and map ticket 01.

- Port the spike half of `HAZARD_TIMING` test-first: `spikeRise` 150, `spikeUp` 2000, `spikeOff` 2000, `SPIKE_CYCLE` 4800, `spikeState`, `spikeClock`, `levelSpikes`, with phases from `flamePhase(seed, tile, SPIKE_CYCLE)`.
- Refactor the sim so flames and spikes share one whole-tile path: landing and go-live checks with the flame's gates. Widen `hazardLive.type` and `died.hazard` to include `floorSpike` (and `wallSpike`, for 07).
- Add a greybox view `@render/spikes`: a box per tile coloured by state, built with `warmOnce`, and registered with the per-level teardown. Capacity is the max `trapCount` over `LEVEL_CONFIGS[0..4]`. Add `look/spike.ts` with the preset's values, and a `spike` panel domain.
- Add `sim.spikes()` to `__game`. The `G` overlay shows spike tiles while they're `up`.
- Add the e2e on level 2: step onto a known floor spike while it's `up`, then check the hero is back at the start with the key restored.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Unit tests: the spike states over a full cycle; off while `t < phase`; phases match v2's `hazardPhase`; lethal only while `up`; a go-live re-check kills the occupant; grace and `dying` block it; grace ending in a live spike doesn't kill
- [ ] Unit test: the spike view warms at creation, and an empty view holds every program key
- [ ] The flame tests stay green through the shared-path refactor
- [ ] The level-2 floor-spike e2e passes
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
