# 04: Floor spikes kill

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Floor spikes cycle on v2's timing and kill the hero, through a whole-tile hazard path shared with flames. The view is greybox. See the spec's _Simulation → Spikes_ and map ticket 01.

- Port the spike half of `HAZARD_TIMING` test-first: `spikeRise` 150, `spikeUp` 2000, `spikeOff` 2000, `SPIKE_CYCLE` 4800, `spikeState`, `spikeClock`, `levelSpikes`, with phases from `flamePhase(seed, tile, SPIKE_CYCLE)`.
- Refactor the sim so flames and spikes share one whole-tile path: landing and go-live checks with the flame's gates. Widen `hazardLive.type` and `died.hazard` to include `floorSpike` (and `wallSpike`, for 07).
- Add a greybox view `@render/spikes`: a box per tile coloured by state, built with `warmOnce`, and registered with the per-level teardown. Capacity is the max `trapCount` over `LEVEL_CONFIGS[0..4]`. Add `look/spike.ts` with the preset's values, and a `spike` panel domain.
- Add `sim.spikes()` to `__game`. The `G` overlay shows spike tiles while they're `up`.
- Add the e2e on level 2: step onto a known floor spike while it's `up`, then check the hero is back at the start with the key restored.

**Blocked by:** 03

**Status:** resolved

- [x] Unit tests: the spike states over a full cycle; off while `t < phase`; phases match v2's `hazardPhase`; lethal only while `up`; a go-live re-check kills the occupant; grace and `dying` block it; grace ending in a live spike doesn't kill
- [x] Unit test: the spike view warms at creation, and an empty view holds every program key
- [x] The flame tests stay green through the shared-path refactor
- [x] The level-2 floor-spike e2e passes
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-06 (agent): done on `ticket/04-floor-spikes-kill` (based on `ticket/03-open-levels`, then merged with `main`). `@core/hazards` gains `spikeRise/spikeUp/spikeOff`, `SPIKE_CYCLE` (4800), `spikeState`, `spikeClock` (`{ state, intoMs }`, mirroring `flameClock`), `Spike` and `levelSpikes` (phases `flamePhase(seed, tile, SPIKE_CYCLE)`). **One path** (`src/game/sim.ts`): `TILE_HAZARD_KINDS: Record<TileHazardType, { clock, lethal }>` (flame → `on`, floorSpike/wallSpike → `up`) drives landing checks, go-lives, `hazardLive.type` and `died.hazard` from one `tileHazards` list (flames first, then spikes). For ticket 07: `wallSpike` is already in the table and the types; add wall spikes to `setTileHazards` (e.g. a `wallSpikes` field on `SimLevel`, entries typed `'wallSpike'`) and they flow through `sim.spikes()` with `kind: 'wallSpike'` (add `axis` to `SpikeNow` then). `sim.flames()` now derives state from `flameClock` at `levelMs` (same value as the last tick's), so no casts. The director loads `levelSpikes`; `__game.sim.spikes()` and `__game.spikes` exist. **View** `@render/spikes`: one `InstancedMesh` (`spikes_floor`, per-instance colour, `SPIKE_CAPACITY` = 17 from `LEVEL_CONFIGS[0..SLICE_LEVELS)`), heights `offProud` / `peek × floorHeight` / `floorHeight`, colours off `STEEL_DARK`, telegraph `EMBER`, rise `FIRE_HOT`, up `STEEL_LIGHT`, retract `STEEL`; warm prototype includes the truth slab in dev. The truth slab moved from `flames.ts` to `truth-slab.ts` (shared, one program); `G` shows up spikes. `look/spike.ts` holds the map-07 preset minus `floorDecal`/`decalSize`/`decalIntensity` (the decal is rejected by the map). E2e `spikes-kill.spec.ts`: level 2, walks to the key, follows the chest leg to (23,7), detours to (25,8) and steps south onto spike@25,9 while up. Expectations changed on purpose: `hazards.test.ts` (`HAZARD_TIMING` now includes the spike fields), `director.test.ts` (new spikes-loaded test). Unit tests under machine load need `--maxWorkers=2` to avoid 5 s timeouts from parallel agents (not a code issue).
- 2026-12-06: Resolved. Merged into `main` (491c0f4), conflict-free; `levelSpikes` takes only `spike` traps, so ticket 06's appended wall spikes leave floor-spike phases alone. On `main`: `pnpm check` (568 unit tests) and `pnpm test:e2e` (63/68, 5 skipped) pass. Load flake: `pickups-hud.spec.ts` reduced-motion pop test (context-teardown timeout) failed in the full run and passed 7/7 on a 1-worker rerun.
