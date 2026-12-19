# Mummy capacity 1 vs 7: load, programs, memory (Apple M3, real Metal)

Measured 2026-12-19 in the throwaway worktree `agent-a90d33801e64ee079` (HEAD 45695d9), three r187.
GPU: `ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)`; the `gpu` Playwright project
(Chromium new headless, `--use-angle=metal`, uncapped: vsync and frame-rate limit off), 1920×1080, DPR 1.
Dev server `DEV_PORT=5199` (dev build, so the rig guard and `__game` are on). Load average during runs: 1.7–3.1 (1-min).
Instrumentation patch (not committed): `/private/tmp/claude-501/s/344545910454/scratchpad/mummy-probe.patch`.

## Method

- `src/render/mummies.ts`: dev override `?cap=N` for `MUMMY_CAPACITY` (so both configs run from one server and can alternate).
- `src/main.ts`: `performance.now()` around the mummy `Promise.all` of `loadCharacter` (inside the boot `Promise.all`, so
  concurrent with the other GLB loads), around `createMummiesView`, and around `compileAsync` (with `renderer.info`
  programs and memory at its resolution). `?isolate=1` additionally times, before boot's loads: `fetch` + `arrayBuffer`
  of `mummy.glb`, `GLTFLoader.parseAsync`, 7 × `instantiateCharacter` (SkeletonUtils.clone) on that parse, and the first and
  second `loadCharacter(MUMMY_MODEL)` through the real cache.
- `tests/e2e/probe.spec.ts` (gpu project): load = nfr.spec.ts's method (MutationObserver stamps `performance.now()` at the
  first `data-ready="true"`; per block a `goto` then three warm `reload`s, median), blocks in order
  1,7,7,1,1,7,7,1 (ABBA ×2) on `LEVEL_0`'s query + `&cap=N`.
- First appearance: boot `LEVEL_4` (`?seed=2633099776&level=4&cap=N`), `hazardsOff(true)`, `mummiesOff(true)`, wait 1.5 s,
  record 90 baseline rAF gaps, then wrap `__game.mummies.update` to feed N fabricated `MummyNow` entries (stationary on the
  N floor tiles nearest the hero, all on screen; mixed patrol/chase, and an all-patrol rerun), record 180 rAF gaps; then
  hide them for 60 frames and show them again (second appearance), 180 more gaps. Order (cap,n): (7,1),(7,7),(7,7),(7,1),(1,1),(7,7),(1,1),(7,7).
  Levels > 4 are not playable (`SLICE_LEVELS = 5`), hence fabricated entries.

## 1. Load cost

Navigation → first `playing`, median of three warm reloads, per block (ms):

| block order | cap | reloads (ms)     | median |
| ----------- | --- | ---------------- | ------ |
| 1           | 1   | 1392, 1407, 1382 | 1392   |
| 2           | 7   | 1396, 1389, 1390 | 1390   |
| 3           | 7   | 1403, 1406, 965  | 1403   |
| 4           | 1   | 1397, 1385, 1395 | 1395   |
| 5           | 1   | 1384, 1387, 1400 | 1387   |
| 6           | 7   | 1392, 892, 941   | 941    |
| 7           | 7   | 1382, 1395, 854  | 1382   |
| 8           | 1   | 1392, 1431, 1455 | 1431   |

Load average over the run: 3.09 → 2.37 (1-min). No measurable difference: both cluster at ~1385–1405 ms. Loads are
bimodal; 4 of 12 cap-7 reloads landed at 854–965 ms and none of the cap-1 reloads did. This looks like quantisation
in some later boot stage (a timer, rAF or transition boundary), not mummy work, because the mummy work is ~2 ms bigger
at cap 7 (see below). I did not chase it.

Mummy `Promise.all` inside boot (concurrent with the other loads), ms, 12 reloads each:

- cap 1: 45.8, 48.6, 49.4, 53.8, 50.0, 50.5, 52.9, 52.1, 53.4, 52.0, 49.1, 59.3 (median ~51)
- cap 7: 50.9, 48.5, 53.4, 49.1, 52.0, 52.6, 51.5, 52.8, 48.8, 52.9, 51.6, 50.0 (median ~51.5)

`createMummiesView` (per-slot material clones + rim, 5 clip actions + mixer, blob): cap 1 1.0–1.4 ms; cap 7 3.0–3.8 ms.

`compileAsync` (precompile) duration: cap 1 190–222 ms, cap 7 140–215 ms (no difference).

Isolated (8 warm reloads, load avg 2.95–3.11), `mummy.glb` = 2,596,752 bytes:

- fetch + arrayBuffer (HTTP-cached): 3.5–10.0 ms
- `parseAsync`: 15.3–21.8 ms
- each `instantiateCharacter` (SkeletonUtils.clone) on a parsed glTF: 0.0–0.3 ms (at the timer's resolution)
- first `loadCharacter` (fetch + parse + clone): 17.4–21.4 ms; second (cached parse + clone): 0.0–0.2 ms

So each extra slot costs roughly 0.1–0.2 ms clone + ~0.4 ms view setup. Six extra slots add about 3 ms of main-thread
time to boot, which is below the run-to-run noise in navigation → playing.

## 2. Programs

- After boot, both caps: `compileAsync` resolves at 19 programs. The rig guard's post-boot baseline is
  `{ lights: 9, programs: 33 }` at both cap 1 and cap 7, with 0 violations in every reload. The 14 programs between 19
  and 33 come from the first real frames (post passes, etc.), and the count is the same for both caps.
- Showing 1 or 7 mummies at once (first appearance, and again after hiding): programs stay at 33 at frame 3 and after
  180 frames, with 0 rig-guard violations, in every pass (8 passes, both state mixes).
- Does r187's compile skip invisible objects? No, for materials. `WebGLRenderer.compile` (node_modules/three/src/renderers/WebGLRenderer.js:1400–1500)
  gathers lights with `traverseVisible`, but it prepares materials with `scene.traverse`, so hidden meshes' materials are
  compiled. In any case every slot is visible at precompile time: `newSlot` "warms" each slot by drawing it once at scale 0
  (`warming: true`, `holder.visible = s.warming`) until each of its meshes has had `onAfterRender`.
  Every slot's materials are clones with `customProgramCacheKey = () => 'mummy-rim'`, so all slots share the same programs.

## 3. Memory and skeletons (`renderer.info.memory` after boot, level 0)

| cap | geometries         | textures |
| --- | ------------------ | -------- |
| 1   | 85 (78 at level 4) | 49       |
| 7   | 91 (84 at level 4) | 85       |

- +1 geometry per extra slot: the blob `PlaneGeometry`. The skinned geometries are shared between clones.
- +6 textures per extra slot: bone textures. Each mummy instance has **6 SkinnedMeshes, each with its own Skeleton and
  bone texture** (GLTFLoader gives each skinned mesh its own Skeleton, and SkeletonUtils.clone clones each one). Mummies
  group: cap 1 = 9 meshes, 6 skinned, 6 skeletons, 6 bone textures, 8 materials, 8 geometries; cap 7 = 57 meshes, 42 skinned, 42
  skeletons, 42 bone textures, 50 materials, 14 geometries. A 17-bone texture is tiny (about 12×12 RGBA float, ~2.3 KB),
  so 42 come to roughly 100 KB. With 7 visible, 42 bone textures update every frame.
- At `compileAsync` resolution, `info.memory` was {geometries 0, textures 2} for both caps: compile uploads no geometry.
  The warm draw does the uploads.

## Frame time on appearance (uncapped rAF gaps, ms)

| cap, n | baseline median / worst | first 5 frames after show | median / worst over 180 | frames > 15 ms in 180 (1st show / 2nd show) |
| ------ | ----------------------- | ------------------------- | ----------------------- | ------------------------------------------- |
| 7, 1   | 8.8–8.9 / 17–26         | ~9, 9, 9, 9, 26           | 8.9–9.0 / 26.2–26.7     | 7 / 10                                      |
| 1, 1   | 8.8–8.9 / 17–26         | ~9 each                   | 9.0 / 25.9–26.8         | 7 / 10                                      |
| 7, 7   | 8.8–8.9 / 17–26         | 26, 18, 18, 18, 18        | 9.2–9.4 / 34.9–35.5     | 22–25 / 22–25                               |

- Cap 7 with 1 shown behaves like cap 1. Hidden slots cost nothing measurable per frame.
- With 7 shown there is a burst of slow frames: the first frame is ~26 ms, then ~25 frames run at 17–35 ms (about 0.5 s), then
  it settles at median 9.3 ms (vs 9.0 ms). The burst **recurs at the same size on the second appearance**, after the slots
  had been hidden for 60 frames, and it is the same with all-patrol or mixed patrol/chase. So it is not a one-time
  bone-texture upload or compile.
- CPU split during the burst: `mummies.update` takes 0.0–0.3 ms per frame. All the extra time is inside `composer.render`
  (17–20 ms during the burst, 9 ms steady), so the burst is GPU-bound (the render blocks on the GPU).
  Unconfirmed hypothesis: Apple GPU clock ramp (DVFS) after a step up in load, or a Metal driver-side warm-up per new draw set.
  The frame gaps cluster near multiples of ~8.7 ms (9, 17, 26, 35) even uncapped, so individual frame times are quantised.
- Steady state with 7 visible: median +0.3–0.4 ms per frame on this GPU (uncapped).

## Caveats

- Dev build (unminified, rig guard and dev panel on). A production build would load faster in absolute terms.
- Fabricated `MummyNow` entries stand still (idle/chase-stand clips). Real walking mummies would move and turn, but
  their per-frame mixer and bone-texture work is the same.
- The positions are the N floor tiles nearest the hero at level 4's start, all on screen and close to the camera.
- One machine and session, with load average 1.7–3.1 rather than idle. The ABBA order was used for load, and all blocks fall
  within the same band.
- `performance.now()` resolution in Chromium (~0.1 ms) limits the per-clone numbers.
