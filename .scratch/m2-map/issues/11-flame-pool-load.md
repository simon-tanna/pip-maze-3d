# Do levels 2–4's flames make the pool slots pop?

Type: prototype
Status: open
Blocked by:

## Question

The light rig has 4 flame-pool slots (`look.lights.poolSlots`, `src/render/flame-pools.ts`). They go to firing flames first, then telegraphing ones, then the nearest to the hero, and a slot handed to another flame fades out where it stands before it moves. Level 0 on seed 42 has 4 flames. Level 4 on seed 42 has **9** (v2's flame counts, plus blades off horizontal corridors becoming flames), and spikes take no light ([How does the spike read and telegraph in 3D?](01-spike-in-3d.md)).

On real level 2–4 seeds (the slice gate in `src/core/run-seed.ts` lifted in a scratch build), walk the routes and watch from the game camera: with more flames firing in view than there are slots, does a firing flame visibly go without its pool, or does a slot pop between flames? Then decide, with the human:

- keep 4 slots and accept what's seen;
- change the assignment (for example, weight flames in view over flames behind walls or off screen);
- or raise the slot count. Every slot is a point light on every lit material, fixed at boot. The frame has about 10 ms of headroom after the MSAA fix in [What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](05-frame-budget.md). Measure each extra slot with the bench's fenced metric (`BENCH_BASE_URL`, see `docs/perf/frame-budget.md`) before choosing.

The light bench's `poolsAtPeak` toggle drives every slot at peak, for the worst case.
