# 13: Floor spike look

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The real floor spike: a bpy model and the four-state look from the preset. See the spec's _Render → Spikes_ and map ticket 07's preset JSON.

- Bpy `build_spikes.py` → `hazards/spikes.glb` with `floor_plate` and `floor_cone`, palette-keyed, registered with `pnpm assets:build`.
- `@render/spikes` swaps the greybox floor box for the plate and 4×4 cones, with the off, telegraph, rise and retract states, heat, rumble and dust (`fx.ts`). No light, no decal.
- Batch the human sign-off with 14, 18 and 19.

**Blocked by:** 07

**Status:** resolved

- [x] A Vitest GLB check: the nodes exist, the materials are palette keys, and the sizes match the preset
- [x] Off reads cold and safe next to an up tile (check the captures)
- [x] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass
- [x] Human sign-off on the floor spike look (dated line under Comments)

## Comments

- 2026-12-06 (agent): done on `ticket/13-floor-spike-look` (reset onto `ticket/07-wall-spikes-kill`, then merged `main`). **Model:** `blender/scripts/build_spikes.py` → `public/models/hazards/spikes.glb` (LFS), registered by name with `pnpm assets:build`; flat palette-named Principled materials (like `build_flame.py`, no baked atlas): `floor_plate` `STEEL_DARK` (metal 0.6, rough 0.55; a 1.76 m plate 0.04 m thick plus a 0.07 × 0.07 frame), `floor_cone` `STEEL_LIGHT` (0.35 / 0.35, r 0.115, 1.25 m, base on the origin, 16 smooth segments). Contract in `src/render/spike-kit.ts` (`SPIKE_MODEL`, `SPIKE_NODES`, `SPIKE_PLATE_TOP`, `SPIKE_KIT_SIZES`); `tests/unit/spikes-glb.test.ts` checks nodes, identity transforms, sizes against the preset, and palette-key materials. **View:** `createSpikesView(kit, { truth, dust, reducedMotion })` and `update(spikes, { timeMs })`. `spikes_floor` (plates, 17) and `spikes_floor_cones` (`FLOOR_CONE_CAPACITY` = 17 × 6², the panel's largest grid, so live grid edits never grow a buffer); cones are scaled from the kit by look ÷ `SPIKE_KIT_SIZES`, so the panel still tunes height, radius, grid and plate size live. The four states come from a pure `spikeVisual(state, intoMs, full)` (`src/render/spike-visual.ts`, the prototype's curves on the core clock). **Frame heat only on the frame:** the plate material (a clone of the node's) gets a per-instance `spikeHeat` attribute and an `onBeforeCompile` that adds it to `totalEmissiveRadiance` where the fragment is frame (outside the inner square or above the plate top); cache key `spike-plate-heat`. Rumble moves plate + cones (none under reduced motion). **Dust:** `fx.floorSpikeDust(at, atMs)` (new) emits `dustCount` `SAND`/`STONE_LIGHT` motes off the plate rim, `dustSize`/`dustLifeMs` from `look.spike`; the view calls it once per telegraph, dated to its start. `FX_CAPACITY.normal` 64 → 160 for overlapping telegraphs. No light, no decal. Wall spikes stay the ticket-07 greybox boxes (ticket 14). **Captures** (`CAPTURE=1`, `tests/e2e/spike-captures.spec.ts`): `docs/art/m2/13-floor-1-off` … `13-floor-7-cooling` (one cycle of (25,9) on level 2), and `13-floor-8-off-west-up-east` / `13-floor-9-up-west-off-east` (both of level 2's floor spikes in frame, one off beside one up). The off plates read dark and cold next to an up tile; the human confirms that with the sign-off. Expectations changed on purpose: `spikes-view.test.ts` (rewritten for the kit view: plates/cones, heights via `spikeVisual`, heat, rumble, dust; the wall tests kept, the wall colour test no longer compares against floor colours), `fx.test.ts` (new spike-dust tests). After merging `main`: unit 603 passed; e2e 63 passed, 6 skipped, 1 teardown timeout in `pickups-hud` reduced-motion that passed on rerun (7/7, a load flake); `pnpm assets:test` passes. The `[rig-guard] programs 32 → 33` console lines in the e2e log come from `post-identity.spec.ts` building the legacy chain, not from spikes.
- 2026-12-12: Merged into `main` (5e0367e), conflict-free. On `main`: `pnpm check` (612 unit tests), `pnpm assets:test` and `pnpm test:e2e` (63/70, 6 skipped, 1 load flake) pass. Load flake: `pickups-hud.spec.ts:153` reduced-motion pop test (context-teardown timeout) failed in the full run and passed 7/7 on a 1-worker rerun. Awaiting the human sign-off on the floor spike look.
- 2026-12-12: Human sign-off given by the user on the floor spike look (`docs/art/m2/13-*`). Resolved.
