# Milestone-2 frame budget

Map ticket: [What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](../../.scratch/m2-map/issues/05-frame-budget.md). It absorbs M1's ticket 20 (frame-time headroom and a trustworthy bench). Machine: MacBook Air 15" M3, fanless, `ANGLE (Apple, ANGLE Metal Renderer: Apple M3)`, Chromium new headless, 1920×1080 at DPR 1. The earlier vines numbers are in [vines-bench.md](vines-bench.md).

## The bench

`tests/e2e/bench.spec.ts` (`gpu` project, `BENCH=1`). Each pass is two fresh boots of seed 42's level 0:

- **`fencedMs`**: the hero stays parked on the start tile (1,1), the sim pauses and the rAF loop stops. Each sample is 3 warm `composer.render()` calls, a `readPixels`, 20 back-to-back renders, then `readPixels` again. The pass reports the median of 9 samples. It reads the GPU work per frame to about ±0.1 ms and ignores frame pacing and the slow regime's vsync quantisation.
- **`fencedL4Ms` and `mummyMs`** (ticket 18): a fresh boot of the pinned level 4 (`LEVEL_4`, seed 2633099776), hazards off, walks on sim ticks to (13,1) beside the mummy's patrol and gives it 700 ms to react, so it stands in view (eyes at about NDC (0.4, 0)). The same fence then alternates the mummy group shown and hidden, ABBA sample by sample, 12 pairs: `fencedL4Ms` is the median with it shown, and `mummyMs` the median of the paired shown − hidden differences, the whole mummy's GPU cost (skinned mesh, shadow, blob, eye bloom). A `[bench:l4]` line logs the mummy's state and screen position.
- **The walk**: levels 0 and 1 in real time, as before, giving `meanMs`, `medianMs`, `p95Ms`, `worstMs`, `over33` and peak triangles.

To compare two builds, start the baseline in a worktree on a second port and pass `BENCH_BASE_URL`:

```sh
git worktree add --detach ../dm-base <baseline-commit>   # then link node_modules
(cd ../dm-base && DEV_PORT=5198 pnpm exec vite) &
BENCH=1 BENCH_BASE_URL=http://localhost:5198 DEV_PORT=5199 pnpm exec playwright test --project=gpu bench
```

The builds then alternate pass by pass in ABBA order. Each pair gives a candidate − baseline delta. A pair is discarded and redone when either walk ran in the slow regime (p95 above 2 × its median frame), up to `BENCH_PASSES` × 3 pairs. The `[bench:ab]` line gives the medians of both builds and the median delta over the kept pairs. Read `fencedMs` first. Use the walk to check pacing (`p95Ms`, `over33`), and never compare two sequential runs (see the vines diagnosis).

## Headroom options (fenced)

Toggled in one page and interleaved A B … B A, 6–8 reps, medians in ms per frame. Level 0 parks at the start (1,1). Level 4 (`?seed=42&level=4`, with the slice gate lifted in a scratch build) parks at the start and at the two tiles with the most spike stand-ins in view.

| Toggle                                                    | L0 (1,1) | L4 (1,1) | L4 (23,9) | L4 (10,11) |
| --------------------------------------------------------- | -------: | -------: | --------: | ---------: |
| as shipped                                                |    10.69 |    10.99 |     11.18 |      10.87 |
| bloom off                                                 |     7.34 |     7.58 |      7.57 |       7.41 |
| bloom at half resolution (`setSize(w/2, h/2)`)            |    10.33 |    10.73 |     10.80 |      10.79 |
| bloom with 3 mips (not 5)                                 |    10.68 |          |           |            |
| bloom half resolution + 3 mips                            |    10.33 |          |           |            |
| static shadow map (`autoUpdate = false`)                  |     9.63 |     9.97 |      9.93 |       9.78 |
| shadows from moving casters only                          |    10.62 |          |           |            |
| `renderTarget2` single-sample (strips the scene's MSAA)¹  |     5.94 |     6.14 |      6.27 |       6.22 |
| scene-only MSAA (own 4× target, copy, post single-sample) |     6.76 |          |           |            |
| scene-only MSAA + bloom off                               |     5.82 |          |           |            |
| no MSAA at all (reference)                                |     4.10 |          |           |            |

¹ In r187 `renderTarget2` is the **scene** target (see [the correction below](#correction-the-post-buffer-is-rendertarget1)), so this row measured a chain with no scene MSAA, not the identical-output fix it was taken for.

With `renderTarget2` single-sample as the base (the same caveat):

| Toggle                   | L4 (1,1) | L4 (23,9) | L4 (10,11) |
| ------------------------ | -------: | --------: | ---------: |
| base                     |     6.20 |      6.29 |       6.22 |
| bloom off                |     4.99 |      5.22 |       5.18 |
| bloom at half resolution |     5.50 |      6.04 |       6.02 |
| static shadow map        |     5.49 |      5.92 |       5.74 |

Reading:

- **Much of the frame was MSAA.** `EffectComposer` clones its 4-sample target for its second buffer, so the vignette pass (full screen, no edges to antialias) writes a 4× half-float 1080p buffer every frame, and ANGLE resolves it. The 4.7 ms (10.7 → 6.0) measured here for `renderTarget2` single-sample was **not** that fix: it stripped the scene's MSAA (see the correction below). The real fix, single-sample post buffer with identical output, saves about 1.8 ms.
- **Bloom's "3.3 ms" was mostly MSAA too.** In the single-sample chain bloom costs about 1.0–1.2 ms. Its final additive blend still lands in the 4× scene target, which costs a second resolve. Half resolution saves 0.25–0.7 ms more and softens the bloom. Fewer mips save nothing.
- **The shadow refresh is about 0.3–1.0 ms, and almost none of it is the static geometry.** With only the hero and blades casting, it saves 0.07 ms. So a static map only pays when nothing moves, and the hero, blades, spikes and the mummy move almost every frame. A static-plus-dynamic split would win nearly nothing.
- Scene-only MSAA (the scene in its own 4× target, resolved and copied into single-sample post buffers) is slower than just making `renderTarget2` single-sample (6.76 against 5.94): the copy costs more than the blend into the 4× target.

## Milestone-2 load (stand-ins)

Level 4 on seed 42 has 9 flames, 3 blades, 5 floor spikes and 1 mummy. The stand-ins are 5 floor-spike clusters (an `InstancedMesh` of 9 cones per tile, 1.25 m, rising and falling), 5 wall-spike clusters (12 cones per tile, 6 a side, on corridor tiles away from other hazards), and a second `loadCharacter('characters/pip')` walking a 2 m circle near the hero with its `walk` clip. All of them cast shadows. Each is one draw per tile per pass, which is the worst case: the real views will likely instance them all in one draw per kind.

Hiding them changes the fenced frame by −0.37 to +0.35 ms against the as-shipped build and by −0.37 to +0.04 ms with `renderTarget2` single-sample. Those differences are at the noise of these runs (about ±0.25 ms). **Spikes and one mummy cost under about 0.4 ms of GPU time.** Level 4's chamber is the same size as level 0's (`MAP_COLS × MAP_ROWS` is fixed), and its extra flames add about 0.3 ms over level 0 (10.99 against 10.69). The mummy's fidelity mesh is unknown. Budget 0.5 ms for it and re-measure once it exists.

## Real walk: `renderTarget2` single-sample (ABBA; superseded, it strips the scene's MSAA)

Baseline `a003590` against the same commit with `composer.renderTarget2.samples = 0`, each in its own worktree and dev server, ABBA, uncapped. Six pairs ran. The machine was still settling from a load spike (load average about 5, falling from about 100), so the slow-regime filter discarded three: pairs 1 and 3 on walk p95, and pair 2 on fenced time (baseline 30.3 ms against a best of 12.65). The fenced-time rule was added after this run, because pair 2 slipped past the p95/median ratio: the whole distribution had shifted. Kept pairs 4–6:

| Pair | Build     | fencedMs | meanMs | medianMs | p95Ms | over33 | frames |
| ---: | --------- | -------: | -----: | -------: | ----: | -----: | -----: |
|    4 | baseline  |    13.68 |  12.98 |     13.0 |  18.5 |     11 |   1763 |
|    4 | candidate |     8.50 |   8.04 |      7.6 |  15.0 |      8 |   2842 |
|    5 | baseline  |    12.65 |  13.39 |     13.0 |  24.9 |     17 |   1715 |
|    5 | candidate |     6.66 |   7.55 |      7.4 |  11.7 |      1 |   3022 |
|    6 | baseline  |    12.99 |  12.75 |     12.5 |  21.2 |      6 |   1791 |
|    6 | candidate |     6.66 |   7.39 |      7.3 |  11.6 |      0 |   3087 |

Median deltas: fenced −5.99 ms, mean −5.36 ms, p95 −9.6 ms, over33 −6. In absolute terms these run about 2 ms slower than the quiet fenced runs above (12.7–13.7 against 10.7 ms), because the machine was warm. The delta is the reliable number, and it agrees with the fenced toggle (−4.75 ms quiet).

## The first-coin hitch

It is real in the bench. One walk pass in three or four has a single frame of 675–830 ms, logged on level 0 at tile (4,1), the first coin, about 2.3 s after navigation (`performance.now()` 2284). The CPU time inside `composer.render()` on the frames around it is ordinary, so the stall isn't in any of the game's draw calls.

What was ruled out or not reproduced:

- **The coin's own work.** A forced sparkle burst (the first draw of the additive particle pool), timed with fences on a fresh boot, costs nothing extra (12.0–13.0 ms against 12.9–14.8 ms idle). So does inserting the HUD's coin flyer. No program compiles on the hitch frame (`renderer.info.programs` stays at 28).
- **The first walk after boot.** Five traced walks to the coin on a fresh page and five more after a same-page reload had no frame over 50 ms. Tracing may perturb it.
- **Time since navigation.** With a 2 s idle before the walk, the stall appeared in none of 6 passes, neither during the idle nor at the coin (load was rising, with scattered 150–380 ms frames elsewhere).

It has **never appeared on a run's first pass**, only on passes that reload into the same page: pass 3 of 3 in the vines baseline, passes 2–3 of 5 in its quiet re-run, and passes 2 and 3 in this session's runs. The working theory is that it's a bench artefact: Chromium tears down the previous page's WebGL context (two 4× half-float 1080p targets and the textures) while the next page is starting. A player who loads the game once wouldn't see it. That isn't proven. It needs a quiet machine and a run that opens a fresh browser per pass. It isn't warmed, because nothing in the game was found to warm.

## Correction: the post buffer is `renderTarget1`

M2 ticket 01. In three r187, `EffectComposer` starts with `readBuffer = renderTarget2` (its clone of the target passed in), and `RenderPass` draws the scene into `readBuffer`. The shipped chain swaps twice a frame (vignette, output), so the scene and bloom's additive composite land in `renderTarget2` every frame, and the vignette writes `renderTarget1`. The `renderTarget2.samples = 0` measured above therefore removed the scene's antialiasing and kept the vignette's 4× buffer. Its output was never compared, and it is not identical.

**What shipped** (`src/render/renderer.ts`): the composer is built on a single-sample `HalfFloatType` post target; its clone is disposed, and a 4-sample scene target becomes `renderTarget2` and `readBuffer` (`reset()` is never called). The vignette toggle keeps the pass enabled and sets `offset` to 0, so the swap count stays even and `readBuffer` is the scene target at the start of every frame (`render-foundation.spec.ts` asserts it, vignette on and off). At offset 0 the vignette shader copies its texel with `texelFetch`: the filtered `texture2D` copy at interpolated `vUv` moved 6 pixels by one 8-bit step on SwiftShader against M1's chain, where `OutputPass` read the scene target directly.

**Identity.** `tests/e2e/post-identity.spec.ts` draws fixed level-0 frames (the start's kit frame, a coin, the key, a live flame, a blade) through the live chain and through M1's shipped chain (dev-only `__game.legacyPost`), reads both back with `readPixels` in the draw's own task, and requires zero differing pixels, vignette on and off. It passes on SwiftShader (1280×720) and on the `gpu` project (real Metal, 1920×1080). The M1 capture specs (`flame-captures`, `vines-captures`, `CAPTURE=1`) can't settle it byte for byte: two runs of the same build differ (8 of 9 PNGs, up to 870k pixels, by the same magnitude as old against new), because their frames depend on wall-clock timing. The one frame that is stable run to run, `12-flame-1-off`, is byte-identical old against new.

**Real figure** (ABBA, uncapped, baseline = the same tree with the old `renderer.ts` on a second dev server; 6 pairs, 3 discarded as slow regime on walk p95; load average 50–80 from other agents' runs, so absolute times are about 2–3 ms above the quiet runs):

| Build     | fencedMs | meanMs | medianMs | p95Ms | over33 | frames |
| --------- | -------: | -----: | -------: | ----: | -----: | -----: |
| baseline  |    13.75 |  14.16 |     13.9 |  19.9 |     16 |   1617 |
| candidate |    12.05 |  12.15 |     12.0 |  16.7 |      4 |   1885 |

Median deltas over the kept pairs: **fenced −1.82 ms**, mean −2.01 ms, p95 −2.9 ms, over33 −11. All six pairs agree in sign on fenced time (−0.4 to −3.0 ms). The fix is much smaller than the 4.7–6.0 ms the map ticket expected, because the scene and bloom's composite still go through the 4× target and its resolve; only the vignette's write and resolve are gone. Re-measure on a quiet machine before relying on the absolute numbers.

## Flame-pool slots: 4 → 6

M2 ticket 02, from map ticket [Do levels 2–4's flames make the pool slots pop?](../../.scratch/m2-map/issues/11-flame-pool-load.md). `look.lights.poolSlots` is 6, so the rig has 9 lights (key, hemisphere, torch, 6 pools); the allocator is unchanged. Every slot is a point light evaluated on every lit fragment, even at intensity 0, so the cost is per slot and doesn't depend on how many flames fire.

ABBA on real Metal (Apple M3), uncapped, 5 kept pairs each, against the same build at 4 slots (map ticket 11's prototype branch, before ticket 01's post-buffer fix):

| Candidate | Δ fenced | Δ walk mean |
| --------- | -------: | ----------: |
| 6 slots   | +0.24 ms |     +0.2 ms |
| 8 slots   | +0.51 ms |    +0.73 ms |

About **0.12 ms a slot**, scaling evenly. The light bench (`poolsAtPeak`) places the 6 slots two tiles west, east, north and south of the hero and two tiles out on the north-west and south-east diagonals.

## The mummy's fidelity mesh

M2 ticket 18. The fidelity pass adds one 1024² tangent-space normal map (linen weave, creases, layered bandage edges, pitted bone) to the `LINEN`, `LINEN_DARK` and `BONE` slots, and UVs; the mesh (about 8.9k triangles) and the clips are v1's. Budget: 0.5 ms (map ticket 05).

ABBA on real Metal (Apple M3), uncapped, 2026-12-12. Baseline: the same tree serving the v1 `mummy.glb` from a second dev server; candidate: the fidelity GLB. 5 pairs, none discarded (load average about 5–7):

| Pair | Build     | fencedMs | fencedL4Ms | mummyMs | meanMs | p95Ms |
| ---: | --------- | -------: | ---------: | ------: | -----: | ----: |
|    1 | baseline  |     9.40 |       9.65 |    0.22 |  10.71 |  13.0 |
|    1 | candidate |    10.80 |      11.09 |    0.13 |  13.16 |  15.7 |
|    2 | baseline  |    11.42 |      11.26 |   −0.05 |  11.88 |  14.6 |
|    2 | candidate |    12.33 |      12.06 |    0.09 |  12.69 |  15.7 |
|    3 | baseline  |    10.21 |      10.77 |    0.03 |  11.51 |  14.0 |
|    3 | candidate |    10.15 |      10.57 |    0.04 |  11.40 |  13.4 |
|    4 | baseline  |    11.58 |      10.73 |    0.08 |  11.75 |  13.8 |
|    4 | candidate |    10.32 |      10.67 |    0.04 |  11.99 |  14.0 |
|    5 | baseline  |    11.19 |      11.15 |    0.11 |  11.48 |  13.7 |
|    5 | candidate |    11.03 |      10.88 |    0.11 |  11.57 |  13.4 |

Median deltas (candidate − baseline): **fencedL4Ms −0.06 ms**, fencedMs −0.06 ms, `mummyMs` 0.00, mean +0.24 ms, p95 +0.2 ms. The fidelity map's cost is below the noise. The whole mummy, shown against hidden in the same page, costs a median **0.09 ms** (candidate; baseline 0.08), so the mummy is well inside its 0.5 ms budget and no overrun goes on ticket 20. Level 4 with the mummy in view fences at about 10.9 ms, level 0 at about 10.8 ms. Pairs 1–2 ran the candidate about 1 ms slower on every field, level 0 included (which has no mummy), so that's machine drift, not the map. The candidate's one 624 ms worst frame is the first-coin hitch (above).

The mummy's state at measurement varies run to run (alert or chase at (16,1)): the boot runs a few real-time frames before the bench pauses it, which shifts the patrol's phase. Its pose and eye glow differ slightly; its screen position doesn't.

## M2 acceptance measurements (ticket 20)

`tests/e2e/nfr.spec.ts` (`gpu` project, `NFR=1`), on 2026-12-12, 1920×1080, DPR 1, bloom on. Each figure comes from one run; the machine still had other agents' load (load average 3–16), so the uncapped runs fell into the slow regime (the 1-pass bench beside them fenced 14.1 ms against about 10.8 ms quiet).

| Run                | frames | meanMs | medianMs | p95Ms | worstMs | over33 | programs (baseline) | violations |
| ------------------ | -----: | -----: | -------: | ----: | ------: | -----: | ------------------: | ---------: |
| capped (60 Hz)     |   3700 |  16.84 |     16.7 |  16.8 |   116.7 |     21 |             33 (33) |          0 |
| uncapped, load ~5  |   3991 |  15.66 |     15.6 |  32.3 |    47.6 |    174 |             33 (33) |          0 |
| uncapped, load ~15 |   3638 |  17.28 |     16.3 |  36.1 |    55.2 |    481 |             33 (33) |          0 |

The full levels 0–4 run (transitions and the end card included) holds the programs count at its post-boot baseline on every frame. Capped, the p95 is the 60 Hz frame (16.8 ms against the 16.7 ms soft gate: vsync jitter, not dropped frames). The worst capped frame (116.7 ms) fell on level 0 at (15,11), about 8 s after navigation.

**Load** (navigation → first `playing`, median of three warm reloads): 639 ms (630, 653, 639) on the quieter run; 1348 and 1477 ms under load. Under 3 s either way. It's the dev server (unbundled modules), so a production build loads faster.

**The first-coin recheck** (a fresh browser per pass, walking level 0 to the coin at (4,1) and on to the key): 9 passes in three runs, and nothing like M1's 650–830 ms stall. Capped: the worst frame was 16.8 ms in all three passes. Uncapped under load: worst frames of 36–72 ms. The second run placed them (by the page's own rAF gaps) at (11,9) on the way to the key, not at the coin; the first run's 72 ms frame came before that locator existed, so it isn't placed. That supports the bench-artefact theory above: the hitch needs a reload into the same page. No follow-up ticket.
