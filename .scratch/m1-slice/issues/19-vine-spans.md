# 19: Vine spans and curtains (subtask of 16)

Spec: [Milestone 1, the vertical slice](../spec.md)
Design: [Vines as corridor spans and wall curtains](../../../docs/superpowers/specs/2026-11-15-vines-design.md)
Parent: [16: Decor](16-decor.md)

**What to build:** Replace ticket 18's hanging vines with liana spans across corridors and curtains on south-facing wall faces, seeded in core, modelled in `decor.glb`, instanced and animated (sway, fade under Pip) in the view.

**Blocked by:** 18

**Status:** ready-for-agent

## Acceptance

- [ ] Unit tests: same seed, same spans and curtains
- [ ] Spans only on two-sided corridor tiles, never on an excluded tile, never adjacent
- [ ] Every north-south span has its curtain
- [ ] 15-25 spans per level on the five seeds for levels 0-1
- [ ] `generator-baseline` and `decor-baseline` pass
- [ ] The GLB contract test covers the node names, the span frames (nothing below 1.6 m except the anchors on the caps, anchors within the cap overlap), the curtain frame and its cap-lip clearance, palette colours and no lights, and the sway weights
- [ ] View tests: matrices for both axes and the mirror; a span's fade reaches 0 with Pip under it and returns to 1 after; sway is 0 under reduced motion
- [ ] e2e on seed 42, levels 0 and 1: spans and curtains present; each kind changes at least 150 px when hidden; with Pip walking under a span its fade reaches 0 and Pip's pixels are visible; `rig-guard` records no violations and the program count is unchanged across the level change; sway is 0 with `prefers-reduced-motion` emulated
- [ ] Frame time stays within budget (`frame time` -> `log summary`, p95 and over33 no worse than before)
- [ ] `pnpm check` and `pnpm test:e2e` pass; game-camera screenshots in `docs/art/m1/`
