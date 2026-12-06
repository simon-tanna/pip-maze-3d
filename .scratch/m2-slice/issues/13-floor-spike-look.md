# 13: Floor spike look

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The real floor spike: a bpy model and the four-state look from the preset. See the spec's _Render → Spikes_ and map ticket 07's preset JSON.

- Bpy `build_spikes.py` → `hazards/spikes.glb` with `floor_plate` and `floor_cone`, palette-keyed, registered with `pnpm assets:build`.
- `@render/spikes` swaps the greybox floor box for the plate and 4×4 cones, with the off, telegraph, rise and retract states, heat, rumble and dust (`fx.ts`). No light, no decal.
- Batch the human sign-off with 14, 18 and 19.

**Blocked by:** 07

**Status:** ready-for-agent (agent-complete on `ticket/13-floor-spike-look`, not yet merged; awaiting human sign-off after merge; see `../run.md`)

- [ ] A Vitest GLB check: the nodes exist, the materials are palette keys, and the sizes match the preset
- [ ] Off reads cold and safe next to an up tile (check the captures)
- [ ] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass
- [ ] Human sign-off on the floor spike look (dated line under Comments)

## Comments
