# 14: Wall spike look

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The real wall spike: slot frames and cones from the preset, facing each other along `axis`. See the spec's _Render → Spikes_.

- Add `wall_frame` (1 cm proud of the face, below `LIP_BOTTOM`) and `wall_cone` nodes to `build_spikes.py`. The chamber kit is unchanged.
- 6 cones per side across 0.35–1.0 m, a 0.16 m stagger, a 0.95 m reach. The slot heat is 1.6, and dust falls from the slots.
- Delete the `prototype/spike-in-3d` branch.

**Blocked by:** 13

**Status:** ready-for-agent

- [ ] The GLB check covers the wall nodes
- [ ] Wall spikes read in east–west and north–south corridors (captures of both)
- [ ] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass
- [ ] Human sign-off on the wall spike look

## Comments
