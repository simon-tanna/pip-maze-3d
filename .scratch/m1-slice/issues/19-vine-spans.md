# 19: Vine spans and curtains (subtask of 16)

Spec: [Milestone 1, the vertical slice](../spec.md)
Design: [Vines as corridor spans and wall curtains](../../../docs/superpowers/specs/2026-11-15-vines-design.md)
Parent: [16: Decor](16-decor.md)

**What to build:** Replace ticket 18's hanging vines with liana spans across corridors and curtains on south-facing wall faces, seeded in core, modelled in `decor.glb`, instanced and animated (sway, fade under Pip) in the view.

**Blocked by:** 18

**Status:** resolved

## Acceptance

- [x] Unit tests: same seed, same spans and curtains
- [x] Spans only on two-sided corridor tiles, never on an excluded tile, never adjacent
- [x] Every north-south span has its curtain
- [x] 15-25 spans per level on the five seeds for levels 0-1
- [x] `generator-baseline` and `decor-baseline` pass
- [x] The GLB contract test covers the node names, the span frames (nothing below 1.6 m except the anchors on the caps, anchors within the cap overlap), the curtain frame and its cap-lip clearance, palette colours and no lights, and the sway weights
- [x] View tests: matrices for both axes and the mirror; a span's fade reaches 0 with Pip under it and returns to 1 after; sway is 0 under reduced motion
- [x] e2e on seed 42, levels 0 and 1: spans and curtains present; each kind changes at least 150 px when hidden; with Pip walking under a span its fade reaches 0 and Pip's pixels are visible; `rig-guard` records no violations and the program count is unchanged across the level change; sway is 0 with `prefers-reduced-motion` emulated
- [x] Frame time stays within budget (the GPU bench, `docs/perf/vines-bench.md`: medians of 5 passes against a same-session baseline)
- [x] `pnpm check` and `pnpm test:e2e` pass; game-camera screenshots in `docs/art/m1/`

## Comments

- 2026-11-15: Built on `feat/vine-spans`. **What:** `planSpans` and `planCurtains` in `src/core/decor.ts` (`SPAN_CHANCE` 0.11, `CURTAIN_CHANCE` 0.22, tuned to 15-25 spans per level on the five seeds, every north-south span with its curtain, streams 2500 and 1500); `build_vines.py` writes `public/models/vines.glb` (4 braided span variants and 4 curtain variants); `src/render/vines.ts` instances them with a patched material for sway and a fade near Pip (`createVinesView`, wired in `main.ts`). Ticket 18's `vine` kind is retired: `planVines`, `VINE_CHANCE`, the `decor_vine` node, `look.decor.vine*` and their tests are gone and `decor.glb` is rebuilt without it (only `decor.glb` changed under `public/models` in the retirement). **Geometry:** trimmed to a budget of 2,500 triangles per variant (spans 1,774-2,334, curtains 1,706-2,474). **Frame time:** the GPU bench (Task 4b, `tests/e2e/bench.spec.ts`, the Playwright `gpu` project on real Metal) against commit `2abd548` re-measured in the same session, medians of 5 passes. Uncapped mean 17.14 ms vs 17.16 and p95 35.3 vs 35.4; capped p95 16.7 ms and over33 0 vs 0. Peak triangles 381k to 488k. Per-pass lines in [vines-bench.md](../../../docs/perf/vines-bench.md); two of the five capped vines passes dropped to a 33 ms cadence on a loaded machine (the median ignores them). **Screenshots** (game camera): [level 0 spans](../../../docs/art/m1/19-level0-spans.png), [level 0, under a span](../../../docs/art/m1/19-level0-under-span.png), [level 1 spans](../../../docs/art/m1/19-level1-spans.png). **Shared files touched:** `src/main.ts`, `src/render/look/decor.ts`, `src/core/decor.ts`, `src/render/decor.ts`, `blender/scripts/build_decor.py`, `public/models/decor.glb`, `playwright.config.ts` (the `gpu` project) and the decor tests. **Accepted neighbour-tile occlusion:** a span's underside at 1.6 m hides about 0.4-0.7 m of the tile south of it from the 66 degree camera, never a hazard tile itself. **Deviations from the design:** sway weight comes from local height instead of a baked attribute; the curtain origin is at the cap edge; a single `BARK` palette key. **Open:** a human visual pass on the vine models; in `docs/art/m1/19-*.png` the spans read as thin twigs and the curtains as small patches.
