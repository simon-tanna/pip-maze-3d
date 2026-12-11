# 07: Wall spikes kill

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Wall spikes run on the shared whole-tile path with the floor spike's timing, and get a greybox view. See the spec's _Spikes_ and ADR 0003.

- `levelSpikes` includes wall spikes (kind `wallSpike`). The sim's checks are unchanged from 04.
- The greybox view draws wall spikes as two boxes facing each other along `axis`.
- Add the e2e: die on a known wall spike (on a level 2 or 3 seed).

**Blocked by:** 04, 06

**Status:** resolved

- [x] Unit test: a wall spike kills only while `up`, with the same gates and go-live re-check as a floor spike
- [x] The wall-spike e2e passes
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-06 (agent): done on `ticket/07-wall-spikes-kill` (reset onto `ticket/04-floor-spikes-kill`, merged `ticket/06-wall-spike-placement` cleanly, then `main`). **Core:** `Spike` in `@core/hazards` is now a union, `FloorSpike { kind: 'floorSpike' } | WallSpike { kind: 'wallSpike'; axis }` (both with `tile`, `phase`); `levelSpikes` returns both kinds in trap order, phases seeded alike (`flamePhase(seed, tile, SPIKE_CYCLE)`). **Sim:** `setTileHazards` keys each entry by `s.kind`, so the checks are 04's, unchanged; `SpikeNow` is now `Spike & { state; intoMs }` (a type, not an interface), so a wall spike reports its `axis`. `spikesNow` records are built once per `load` (copies of the spikes) and `spikes()` only refreshes state and `intoMs`. **View:** `@render/spikes` adds `spikes_wall`, a second `InstancedMesh` (same geometry and material, so no new program) with `2 × SPIKE_CAPACITY` instances, two per wall spike. Each box is flush with its wall, spans `wallLow`–`wallHigh`, is `plateSize` long and reaches `wallReach` when rise/up, `peek × wallReach` in telegraph/retract, `offProud` off, in the floor spike's state colours. Capacity is 17 per kind (wall spike count = floor spike count). Truth slabs are kept per spike in build order. **E2e** `wall-spikes-kill.spec.ts`: level 2, route to the key, then the chest leg's first 19 moves to (35,7), wait for `wallSpike@35,6` (axis `ew`) to go up, step north; checks `died.hazard = 'wallSpike'`, respawn, key restored, `G` overlay, rig/program counts, and that `spikes_wall` draws 2 boxes per wall spike. Expectations changed on purpose: `sim-spikes.test.ts` (spikes carry `kind`; the kill/gate/go-live describe now runs for both kinds via `describe.each`, plus a `sim.spikes()` axis test), `hazards.test.ts` (the v2 phase test filters `floorSpike`; a new trap-order test), `spikes-view.test.ts` (typed `Spike[]`, three wall tests, teardown checks the wall mesh). Ticket 09 replaces `died.hazard` with `died.cause` on top of this. After merging `main`: unit 577 passed; e2e 64 passed, 5 skipped.
- 2026-12-06: Resolved. Merged into `main` (29cd0bf), conflict-free. On `main`: `pnpm check` (584 unit tests) and `pnpm test:e2e` (64/69, 5 skipped) pass. Load flake: `pickups-hud.spec.ts` reduced-motion pop test (context-teardown timeout) failed in the full run and passed 7/7 on a 1-worker rerun.
