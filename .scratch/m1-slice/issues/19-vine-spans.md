# 19: Vine spans and curtains (subtask of 16)

Spec: [Milestone 1, the vertical slice](../spec.md)
Design: [Vines as corridor spans and wall curtains](../../../docs/superpowers/specs/2026-11-15-vines-design.md)
Parent: [16: Decor](16-decor.md)

**What to build:** Replace ticket 18's hanging vines with liana spans across corridors and curtains on south-facing wall faces, seeded in core, modelled in `decor.glb`, instanced and animated (sway) in the view. (The fade under Pip was removed afterwards; see Comments.)

**Blocked by:** 18

**Status:** resolved

## Acceptance

- [x] Unit tests: same seed, same spans and curtains
- [x] Spans only on two-sided corridor tiles, never on an excluded tile, never adjacent
- [x] Every north-south span has its curtain
- [x] 15-25 spans per level on the five seeds for levels 0-1
- [x] `generator-baseline` and `decor-baseline` pass
- [x] The GLB contract test covers the node names, the span frames (nothing below 1.6 m except the anchors on the caps, anchors within the cap overlap), the curtain frame and its cap-lip clearance, palette colours and no lights, and the sway weights
- [x] View tests: matrices for both axes and the mirror; sway is 0 under reduced motion (the span fade this box once named was removed, see Comments)
- [x] e2e on seed 42, levels 0 and 1: spans and curtains present; each kind changes at least 150 px when hidden; `rig-guard` records no violations and the program count is unchanged across the level change; sway is 0 with `prefers-reduced-motion` emulated
- [x] Frame time stays within budget: met on the interleaved measure (vines about +5% frame time in the real walk, p95 within about 1 ms, 0.04-0.22 ms GPU per frame); the sequential 5-pass gate is invalid on this machine, see `docs/perf/vines-bench.md` "Diagnosis and verdict"
- [x] `pnpm check` and `pnpm test:e2e` pass; game-camera screenshots in `docs/art/m1/`

## Comments

- 2026-11-15: Built on `feat/vine-spans`. **What:** `planSpans` and `planCurtains` in `src/core/decor.ts` (`SPAN_CHANCE` 0.11, `CURTAIN_CHANCE` 0.22, tuned to 15-25 spans per level on the five seeds, every north-south span with its curtain, streams 2500 and 1500); `build_vines.py` writes `public/models/vines.glb` (4 braided span variants and 4 curtain variants); `src/render/vines.ts` instances them with a patched material for sway and a fade near Pip (`createVinesView`, wired in `main.ts`). Ticket 18's `vine` kind is retired: `planVines`, `VINE_CHANCE`, the `decor_vine` node, `look.decor.vine*` and their tests are gone and `decor.glb` is rebuilt without it (only `decor.glb` changed under `public/models` in the retirement). **Geometry:** trimmed to a budget of 2,500 triangles per variant (spans 1,774-2,334, curtains 1,706-2,474). **Frame time: the gate is NOT met.** The GPU bench (Task 4b, `tests/e2e/bench.spec.ts`, the `gpu` project on real Metal) against commit `2abd548` in the same session, 5 passes each, medians, quiet machine (load under 3.0 at each start): uncapped mean 20.90 ms vs 13.89 (+50 %) and p95 37.6 vs 17.3 (+117 %), both over the +10 % limit; capped p95 16.7 ms (limit 17.0) and over33 0 vs 0 pass. Peak triangles 381k to 488k. The miss shows in the first three uncapped passes too (vines 19.3-21.3 ms mean vs baseline 12.2-13.9). The loaded first run looked within budget (17.14 vs 17.16) but its baseline was itself inflated by load, so the quiet re-run supersedes it. Capped passes 4-5 hit a 33 ms cadence in both builds. Per-pass lines in [vines-bench.md](../../../docs/perf/vines-bench.md). **Screenshots** (game camera): [level 0 spans](../../../docs/art/m1/19-level0-spans.png), [level 0, under a span](../../../docs/art/m1/19-level0-under-span.png), [level 1 spans](../../../docs/art/m1/19-level1-spans.png). **Shared files touched:** `src/main.ts`, `src/render/look/decor.ts`, `src/core/decor.ts`, `src/render/decor.ts`, `blender/scripts/build_decor.py`, `public/models/decor.glb`, `playwright.config.ts` (the `gpu` project) and the decor tests. **Accepted neighbour-tile occlusion:** a span's underside at 1.6 m hides about 0.4-0.7 m of the tile south of it from the 66 degree camera, never a hazard tile itself. **Deviations from the design:** sway weight comes from local height instead of a baked attribute; the curtain origin is at the cap edge; a single `BARK` palette key. **Open:** a human visual pass on the vine models; in `docs/art/m1/19-*.png` the spans read as thin twigs and the curtains as small patches.
- 2026-11-15: Perf diagnosis. The sequential gate miss (+50% uncapped mean) was the machine, not the vines: the fanless M3 Air drifts into a slow mode (frame times 15-90 ms, p95 about 2x) within minutes, in both builds, and the vines run followed the baseline's slow passes. With the builds interleaved pass by pass the vines cost about +5% rAF time (p95 within about 1 ms), and fenced `readPixels` GPU timing gives 0.04-0.22 ms per frame. The gate passes on that measure; the cause of the slow mode (thermal or power throttling) is inferred, not proven. Follow-ups are in [20: frame-time headroom](20-frame-time-headroom.md). Open: a visual pass on the vine models.
- 2026-11-15: Removed the proximity fade at the human's request, after playtesting ("stop the vines from fading on character proximity"). Spans never fade now: `instanceFade`, the dithered discard, `fades()`, `look.decor.spanFadeRadius` and `spanFadeMs` and their tests are gone, and the acceptance boxes above no longer claim a fade. A span can partly cover Pip from the chase camera (spans sit at least 1.6 m above the floor).
