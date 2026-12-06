# Do levels 2–4's flames make the pool slots pop?

Type: prototype
Status: resolved
Blocked by:

## Question

The light rig has 4 flame-pool slots (`look.lights.poolSlots`, `src/render/flame-pools.ts`). They go to firing flames first, then telegraphing ones, then the nearest to the hero, and a slot handed to another flame fades out where it stands before it moves. Level 0 on seed 42 has 4 flames. Level 4 on seed 42 has **9** (v2's flame counts, plus blades off horizontal corridors becoming flames), and spikes take no light ([How does the spike read and telegraph in 3D?](01-spike-in-3d.md)).

On real level 2–4 seeds (the slice gate in `src/core/run-seed.ts` lifted in a scratch build), walk the routes and watch from the game camera: with more flames firing in view than there are slots, does a firing flame visibly go without its pool, or does a slot pop between flames? Then decide, with the human:

- keep 4 slots and accept what's seen;
- change the assignment (for example, weight flames in view over flames behind walls or off screen);
- or raise the slot count. Every slot is a point light on every lit material, fixed at boot. The frame has about 10 ms of headroom after the MSAA fix in [What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](05-frame-budget.md). Measure each extra slot with the bench's fenced metric (`BENCH_BASE_URL`, see `docs/perf/frame-budget.md`) before choosing.

The light bench's `poolsAtPeak` toggle drives every slot at peak, for the worst case.

## Answer

**Raise the pool slots from 4 to 6 and keep the shipped ranking** (firing, then telegraphing, then nearest). `look.lights.poolSlots` changes from 4 to 6, and the allocator doesn't change. It costs about 0.25 ms of GPU time.

Prototype: branch `prototype/flame-pools` (3921aae, not merged). `tests/unit/proto-flame-pools.test.ts` is the measurement. `src/prototype-flame-pools/` holds a copy of the allocator that can rank flames in view first, plus a dev overlay (keys `O`/`P`/`J`/`H`/`R`, and `?slots=N` at boot). The slice gate is lifted to levels 0–4 on that branch. The human handed the call to the agent before either of them had watched a hotspot on the real GPU (the browser extension wasn't connected). So 6 slots was chosen as the option that doesn't depend on that visual judgement, not because a pop was seen.

### What the measurement shows

Over 150 seeds per level, Pip walks the fair route (start → keys → chest) at 120 ms a tile and waits before a flame tile until it's safe to cross. The game camera follows (lag, lead, 16:9), and the real allocator runs on fake lights every frame. A flame is *starved* when it's in frame and has been firing for 200 ms or more, but its pool is below half of peak.

| Level | Flames, mean / max | Starved, 4 slots | Pool lost mid-fire, per min | Pool arrives late, per min |
| ----- | ------------------ | ---------------- | --------------------------- | -------------------------- |
| 0     | 8.0 / 10           | 0.97%            | 0.96                        | 1.00                       |
| 2     | 8.2 / 15           | 0.49%            | 0.50                        | 1.36                       |
| 3     | 8.8 / 13           | 0.94%            | 0.96                        | 2.25                       |
| 4     | 9.2 / 15           | 1.42%            | 1.39                        | 2.28                       |

- **The ticket's premise was a low draw.** Seed 42's 4 flames on level 0 is not typical: level 0 averages 8. Levels 2–4 add at most about 1.5× the slot pressure of level 0, which already shipped.
- **Variants on level 4** (starved / lost per min / late per min): 4 slots in-view-first 1.17% / 1.11 / 1.32; 5 slots 0.41% / 0.39 / 1.18; 5 slots in-view-first 0.27% / 0.36 / 0.32; **6 slots 0.15% / 0.18 / 0.50**; 8 slots 0 on every seed of every level.
- In-view-first ranking (pools that show on screen beat those that don't) helps most on the "late" count, but it needs a visibility test in the allocator. Two extra slots do better and leave the code alone.
- A starved flame isn't dark. Its column, grate and floor glow still draw and bloom. What it loses is the warm spill on nearby walls and on Pip.
- At most 7 flames fire in frame at once (level 3 and 4, about 0.01% of frames). More than 4 fire in frame in 0.3–0.7% of frames.

### Cost

ABBA on real Metal (Apple M3), uncapped, 5 kept pairs each, against the same build at 4 slots (`BENCH_CAND_QUERY` on the branch):

| Candidate | Δ fenced | Δ walk mean |
| --------- | -------- | ----------- |
| 6 slots   | +0.24 ms | +0.2 ms     |
| 8 slots   | +0.51 ms | +0.73 ms    |

About **0.12 ms a slot**, and it scales evenly (each light is evaluated per lit fragment even at intensity 0). The baseline fenced time was 11.7 ms because the MSAA fix from [What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](05-frame-budget.md) isn't in `main` yet. The fix is in the post chain, so it doesn't change these deltas.

### For the spec

- `look.lights.poolSlots: 6`. Update the "confirmed at 4" comment in `look/lights.ts`, the 4 in `CLAUDE.md`'s light rig line, and the M1 spec's light-rig wording that the M2 spec supersedes. The rig guard's baseline follows automatically.
- The light bench (`poolsAtPeak`) places the slots two tiles west/east/north/south of the hero (`lights.ts`), so it only spreads 4. With 6 it needs two more positions (for example the diagonals).
- Add the bench fields to `docs/perf/frame-budget.md` (6 slots, +0.24 ms).
