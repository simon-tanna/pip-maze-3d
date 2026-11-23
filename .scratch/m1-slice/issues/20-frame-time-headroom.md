# 20: Frame-time headroom and a trustworthy bench

Spec: [Milestone 1, the vertical slice](../spec.md)
Origin: [19: Vine spans and curtains](19-vine-spans.md), `docs/perf/vines-bench.md` ("Diagnosis and verdict")

**What to build:** Make the GPU bench able to support a gate on this machine, and decide what to do about the baseline costs and the one hitch the vines diagnosis turned up. None of this is caused by the vines.

- **A bench that interleaves.** `tests/e2e/bench.spec.ts` runs the baseline and the candidate as two sequential 5-pass runs, which a fanless laptop that drifts into a slow mode cannot support. Alternate the baseline and candidate builds pass by pass (ABBA, two dev servers), compare per-pair deltas, and redo pairs where either side is in the slow regime (for example p95 above 2x the median). Add a fenced GPU metric: park the hero, pause the sim, stop the rAF loop, then time N back-to-back `composer.render()` calls between two `readPixels` calls. It is deterministic to about +-0.1 ms and immune to frame pacing (`EXT_disjoint_timer_query` is unusable under ANGLE Metal). A throwaway patch of the interleaving is at `/private/tmp/claude-501/-Users-simontanna-Repos-github-doom-maze-3d/ef9da6b8-cbc8-4453-9bd3-0837b3584c82/scratchpad/bench-ab.patch`; it is a reference, not to be applied as is.
- **Baseline headroom.** Bloom costs about 3.3 ms of a 10.4 ms frame and the shadow map refresh about 0.9 ms (the empty scene plus post chain is 8.7 ms; all scene geometry about 1.7 ms). Options: bloom at half resolution or fewer mips; refresh the shadow map only when casters move (`shadowMap.autoUpdate = false` plus `needsUpdate`), which needs a path for the moving hero and blades. Decide whether either is worth the visual trade-off.
- **First-coin-pickup hitch.** The first coin pickup at (4,1) drops a single frame of about 650-800 ms (661 ms with vines, 769 ms on `2abd548`), with no shader program compiled on that frame. It predates the vines. Find what the pickup does on first use (HUD/DOM, font, FX allocation) and warm it at boot.
- **Vine culling (optional, at most 0.2 ms).** Each vine `InstancedMesh` has a bounding sphere spanning 25-36 m (centres around (30-45, 2-22)), so nothing is ever culled and all 20 draws are submitted. Chunk instances by map region with tight bounding spheres.

**Blocked by:** 19

**Status:** wontfix (absorbed into the milestone-2 map, frame-budget ticket)

## Acceptance

- [ ] `bench.spec.ts` alternates baseline and candidate builds pass by pass and reports per-pair deltas, discarding slow-regime pairs
- [ ] `bench.spec.ts` reports the fenced `readPixels` GPU metric
- [ ] A decision is recorded on bloom resolution and the static shadow map
- [ ] The first-coin-pickup frame is under 50 ms (or the cause is recorded and accepted)
- [ ] `pnpm check` passes

## Comments

- 2026-11-23: Absorbed into the milestone-2 map as [What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](../../m2-map/issues/05-frame-budget.md). That ticket carries this work forward; do it there, not here.
