# What frame-time budget do spikes and a mummy need, and which headroom option pays for it?

Type: task
Status: resolved
Blocked by:

## Question

M1's frame is about 10.4 ms on the MacBook: bloom is about 3.3 ms, the shadow map refresh about 0.9 ms, the empty scene plus post chain 8.7 ms, and all scene geometry about 1.7 ms (`docs/perf/vines-bench.md`). Levels 2–4 add up to 17 v2 traps plus as many wall spikes as floor spikes (about 23 hazards on level 4, ADR 0003), a second skinned mesh, and another moving shadow caster. This ticket **absorbs** [20: Frame-time headroom and a trustworthy bench](../../m1-slice/issues/20-frame-time-headroom.md). Read it for the detail. The reference patch it cites, in an old session's temp scratchpad, no longer exists, so start the bench interleaving from scratch.

The agent does this part alone (AFK):

1. Make the bench trustworthy: interleave baseline and candidate pass by pass (ABBA), discard slow-regime pairs, and add the fenced `readPixels` GPU metric.
2. Measure the candidate headroom options: bloom at half resolution or with fewer mips, and a static shadow map (`autoUpdate = false` plus `needsUpdate`, with a path for moving casters).
3. Find the first-coin-pickup hitch (650–800 ms) and warm it at boot.
4. Estimate milestone-2 load with stand-ins: a second `loadCharacter('pip')` instance walking a loop, and level-4-density spike placeholders (box clusters for floor spikes, paired wall-mounted clusters for wall spikes) on a level-4 seed.

The human then decides which headroom options to take. Record the numbers and that decision as the answer.

## Answer

Numbers and method: [Milestone-2 frame budget](../../../docs/perf/frame-budget.md). The bench (`tests/e2e/bench.spec.ts`) now reports the fenced `readPixels` metric (`fencedMs`) and, with `BENCH_BASE_URL`, runs a baseline and a candidate build ABBA pass by pass. It discards a pair when either side ran slow, by walk p95 above 2 × its median or by fenced time above 1.5 × that build's best. The frame summary gained `medianMs`.

**The budget.** Spikes at level-4 density (5 floor and 5 wall clusters on seed 42) plus a second skinned, walking, shadow-casting character cost under about 0.4 ms of GPU time, which is at the noise. Level 4's extra flames add about 0.3 ms over level 0. Budget 0.5 ms for the mummy's fidelity mesh and re-measure when it exists. Milestone 2 fits in the current frame. Even without a headroom option, level 4 is about 11.2 ms fenced.

**Where the frame went.** `EffectComposer` clones its 4× target for its second buffer, so the full-screen vignette pass writes a multisampled half-float 1080p buffer that ANGLE resolves every frame. That costs about 4.7 ms of the 10.7. Bloom's apparent 3.3 ms was mostly the same MSAA overhead: in a single-sample chain it costs about 1.0–1.2 ms. Static shadow casters cost 0.07 ms. The rest of the 0.3–1.0 ms shadow refresh is the pass itself and the moving casters.

**Decisions (human, 2026-12-06):**

- **Take** single-sample `renderTarget2`: `composer.renderTarget2.samples = 0`, identical output. Fenced 10.7 → 6.0 ms. Real walk, ABBA over 3 kept pairs: mean −5.4 ms, p95 −9.6 ms, fenced −6.0 ms. It goes into the M2 spec as a ticket, with the CLAUDE.md line about the 4-sample target updated so only the scene target is multisampled.
- **Keep** bloom at full resolution with 5 mips. Half resolution would save 0.25–0.7 ms but change the tuned glow. Fewer mips save nothing.
- **Keep** the per-frame shadow refresh. A static or split map saves almost nothing once anything moves.
- **Accept** the first-coin hitch (675–830 ms, one bench pass in 3–4) as a likely bench artefact. It has never appeared on a first boot, only on passes that reload into the same page, and nothing in the game's own work reproduces it (the sparkle pool, the HUD flyer, programs). The working theory is Chromium tearing down the previous page's WebGL context. The M2 spec carries a note to recheck once on a quiet machine with a fresh browser per pass. Nothing is warmed.
- Vine culling (M1 ticket 20's optional item, at most 0.2 ms) is dropped. It isn't worth it at a 6 ms frame.

Not done here, and left to the spec: the fix itself, and the check that the M1 sign-offs' screenshots are unchanged by it (the output should be bit-identical).

## Comments

- 2026-12-06 (correction, found by the M2 spec's validation): in three r187 the scene renders into `renderTarget2`, not `renderTarget1`. `EffectComposer` starts with `readBuffer = renderTarget2` and `RenderPass` draws into `readBuffer`, and the shipped chain swaps twice a frame (vignette, output). So the `renderTarget2.samples = 0` taken above strips the **scene's** MSAA and keeps the vignette buffer at 4×. "Identical output" was never checked, so the 10.7 → 6.0 ms figure is unproven. The decision's intent stands (MSAA on the scene only, identical output). [Milestone 2 spec](../../m2-slice/spec.md) ticket 01 implements it on the correct target, gates it on pixel identity, and re-benches. M2 fits either way (level 4 is about 11.2 ms fenced with no headroom option).
