# 11: The capsule mummy on level 4

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Show the mummy as a greybox capsule and prove the level-4 mummy journeys in e2e. See the spec's _Render → Mummy (Greybox)_, _State machine → Programs at boot_ and _Acceptance_.

- Add a capsule view (0.8 × 2.1 m, coloured by state) through `mummyPosition`, built with `warmOnce` and registered with the per-level teardown. Add `look/mummy.ts` with the preset, and a `mummy` panel domain.
- Add the `G` overlay's contact circles.
- E2e on level 4: a contact kill (`died.cause.kind === 'mummy'`); a mummy lured onto a flame dies (`mummyDied.cause === 'flame'`).
- E2e on `?level=4`: no rig-guard violation, and programs at the post-boot baseline after the build, a death and a crumble.
- E2e: memory returns to its baseline after a pinned level 3 → 4 → restart cycle.

**Blocked by:** 10

**Status:** resolved

- [x] Unit test: the capsule view warms at creation, and an empty view holds every program key
- [x] The level-4 contact-kill, flame-lure, programs and memory e2e pass
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-12 (agent): done on `ticket/11-capsule-mummy` (reset onto `ticket/10-mummies-in-the-sim` because 10 was being merged, then merged `main`). **View** (`src/render/mummies.ts`): `createMummiesView({ truth })` → `build(sim.mummies())` / `update(sim.mummies(), { levelMs, position })` / `died(index, atMs)` / `teardown()`. One `InstancedMesh` of a 0.8 × 2.1 m capsule (radius `BODY_CAPSULE.radius`, height `look.mummy.height`, base on y = 0) with instance colour, capacity `MUMMY_CAPACITY` = the most mummies a slice level places (1). Instance `i` is mummy `i`, drawn at `sim.mummyPosition(i, alpha)`. State colours: patrol `LINEN`, return `LINEN_DARK`, search `BONE`, alert `CURSE_DARK`, chase `CURSE`. A dead mummy crumbles from its `mummyDied.atMs` on the level clock (squash to `crumbleSquash`, sink `crumbleSink` over `crumbleMs`), then hides, so it pauses with the sim. `mummiesOff` (an empty `mummies()`) draws nothing. A `warmOnce` prototype holds both programs; geometry and material are module-scoped and never disposed. It registers with the per-level teardown in `main.ts`, and `__game.mummies` exposes it. **G:** each live mummy gets a flat 0.8 m contact circle. `truth-slab.ts` now exports `TRUTH_MATERIAL`, which the circles share, so the overlay adds no program. **Look:** `look/mummy.ts` holds map ticket 10's preset JSON verbatim, with panel ranges (the panel builds the `mummy` domain from the registry). `look.test.ts` pins the preset and checks every value sits inside its range. The greybox reads only `height`, `roughness` and the crumble.
  - **Tests:** `tests/unit/mummies-view.test.ts` (13 tests): capacity, capsule size and placement, colour per state, `mummiesOff`, crumble timing and sim-time pause, a new level forgetting kills, the warm prototype, an empty view holding every program key a full one draws (the `flames-view` proxy), shared and undisposed resources, and the contact circle. **E2e** `tests/e2e/mummy.spec.ts` on `LEVEL_4` (the mummy patrols row 1, cols 14–17):
    - **Contact:** the hero walks (hazards off) to (13,1), then hazards come back on. Death with `cause.kind` mummy, a `from` within 0.8 m, and G showing the circle.
    - **Lure:** the hero is bait with hazards off throughout. It shows itself at (13,1), waits for the chase, backs down to (13,5), waits for the mummy to step into column 13, then steps onto the flame at (15,5). Result: `mummyDied.cause` flame near (15,5), then the capsule squashes and hides.
    - **Robust to boot timing:** before pinning either plan, I simulated both headlessly over 0–6 s of boot slack (25 offsets). Every offset succeeds. Waits tick in the page until the condition holds.
    - **Programs:** both tests check that programs equal `guard.baseline.programs`, with zero violations, after the build, the death and the crumble.
    - **Memory:** a pinned `LEVEL_3` boot, its route, then level 4 (`levelSeed(LEVEL_3.seed, 4)`, so not `LEVEL_4`) walked on its own `isFair` route read off `__game.level`, the end card, a restart, and `renderer.info.memory` equal to the level-3 baseline.
  - **Fix outside the ticket, found by the memory e2e:** the pickups view had no warm prototype. On a pinned level-3 boot, every pickup starts off-screen, so the glow decal geometry and its `DataTexture` map uploaded mid-play when the first glow came into view (+1 geometry, +1 texture). `pickups.ts` now builds a `warmOnce` prototype (key, coin, chest, lid, both glows). **Changed expectation on purpose:** `pickups-view.test.ts`'s teardown test now expects only `pickups_prototype` to remain (it was 0 children); I added a warm test beside it.
  - Formatted `.scratch/m2-slice/issues/10-mummies-in-the-sim.md` with Prettier: `main`'s close-out had left it failing `format:check`.
  - **Results:** `pnpm check` 657 unit tests pass (1 skipped). Full `test:e2e` after merging `main`: 67 passed, 8 skipped, no failures, and no `[rig-guard]` line in the log this run. For ticket 17: keep the `build`/`update`/`died`/`teardown` contract and `__game.mummies.group`'s `mummies` mesh name (or update `capsule()` in `mummy.spec.ts`). The contact and lure e2e rely only on the sim.
- 2026-12-12: Resolved. Merged into `main` (fa2f29a). On `main`: `pnpm check` (657 unit tests) and `pnpm test:e2e` (66/75 passed, 8 skipped; `pickups-hud.spec.ts:153` failed under load and passed in isolation, a known load flake) pass.
