# Measure levels 5–10 headlessly

Type: task
Status: resolved
Blocked by:

## Question

Three decisions on this map wait on facts about levels with several mummies, and nobody has measured them yet: [What happens when two mummies meet?](02-mummies-meet.md), [Do several mummies read at once?](03-several-mummies-read.md) and [What are levels 9 and 10?](04-levels-9-and-10.md). The 3D game has only ever run one mummy (level 4).

The agent does this alone (AFK). Extend the headless harness (`tests/unit/support/level-sim.ts`, `mummy-thinning.ts`; `pnpm sim:thinning` runs level 4 over 100 seeds for 60 s each, with the hero walking the fair route and hazards off for it) so it runs any level index, and report per level, over at least 100 seeds:

1. **Mummy overlap.** v2's mummies ignore each other (`mummy-ai.js` has no occupancy check), so two can share a tile or pass through each other. Report how often two live mummies' bodies overlap (`BODY_CAPSULE`, the same test as ADR 0005's contact kill): the share of seeds with any overlap, overlaps per minute, the typical and longest duration, and the states the pair were in (two on patrol, a chase converging, a return crossing).
2. **Awareness at once.** The most mummies in Alert, Chase or Search on the same tick, and how often 2, 3 or more are aware together.
3. **On screen at once.** The most mummies inside the camera's visible tile window at the hero's position (use the window M2's [Does the player see a mummy before it sees them?](../../m2-map/issues/08-mummy-readability.md) measured), and how often 2, 3 or more are visible together.
4. **Self-thinning.** The existing thinning figures (leaving patrol, blade deaths by state, deaths on flames and spikes), per level.
5. **Generator health for levels 9–10.** Append candidate configs for indices 9 and 10 locally (don't commit them to `LEVEL_CONFIGS`) and report, for each: how often `generateLevel` keeps a fair candidate rather than falling to its wider-`loopFactor` or level-0 fallback, the attempts it needs, generation time, and the measured critical-path length and density against `targetCrit`/`targetDensity`. Then run items 1–4 on each candidate. Sweep at least:
   - **(a) Linear extrapolation** of v2's curve: mummies 6 and 7, traps 27 and 29, rooms 4 and 5, `loopFactor` 0.09 and 0.08, patrol ranges [5, 6] and [6, 7], with `targetCrit`/`targetDensity` continuing their per-level steps.
   - **(b) The mummy count held at 5**, with every other knob extrapolated as in (a).
   - **(c) The mummy count extrapolated**, with traps held at level 8's 25.
6. Confirm that appending configs leaves levels 0–8 seed-identical (the generator baseline fixtures still pass).

Commit the harness (a `pnpm sim:levels`-style script, smoke-run by `pnpm test`) to `main`. Write the report to `docs/sim/levels-5-10.md` and link it from the answer. Decide nothing: record the numbers, and say which questions on the map they bear on.

## Answer

Done (AFK), committed to `main` in 82db836. The report is [Levels 5–10, measured headlessly](../../../docs/sim/levels-5-10.md); re-run it with `pnpm sim:levels` (about 80 s; `pnpm test` smoke-runs it). The harness is `tests/unit/support/level-stats.ts`. `generateLevel` now takes an optional config list, and `generateLevelTraced` reports the path it took. Candidates a (linear), b (mummies held at 5) and c (traps held at 25) live in `tests/unit/level-stats.test.ts`, never in `LEVEL_CONFIGS`.

**Read the walk and the whole run apart.** The hero walks the fair route (a perfect run, about 9–12 s), then parks on the chest until 60 s. In the game the chest ends the level, so the tail stands for a lingering player. Real play falls in between and includes deaths, which the harness doesn't model.

What it bears on, in brief (the numbers are in the report):

- **[What happens when two mummies meet?](02-mummies-meet.md)** Levels 5–6 never overlap. Level 7 overlaps on 1% of seeds, level 8 on 4%, the candidates on 1–8%. Two patrolling mummies never meet (the generator keeps a ±1 margin around patrols). Overlaps are mostly a returner walking through a chaser, or a chaser through a searcher, with two chasers converging from level 8. They recur (up to 26 a minute on one seed) and are almost all on screen (68–100%), but during the walk they are rare (0–9 in 200 walks per level). Median 0.4–1.7 s, longest 4.5 s.
- **[Do several mummies read at once?](03-several-mummies-read.md)** At most 2 aware at once at levels 5–7, 3 at level 8 and every candidate, and 4 on one 10c seed; never 5. Up to 3 aware off screen (edge markers). Up to 5 mummies in frame at once at level 8 and 6 for a and c, mostly patrolling. The report's "Worst cases" table gives a level seed for each maximum.
- **[What are levels 9 and 10?](04-levels-9-and-10.md)** Every config keeps a fair candidate on 1000 of 1000 seeds, and neither fallback ever fires. Placement is constructive, so an over-ambitious config places fewer mummies rather than falling back; every swept config placed all its mummies. `critLen` falls further short of `targetCrit` as the level rises (−6 tiles at 10a). Holding traps at 25 (c) misses the density target (1.82 against 2.05). Generation takes a median of 3.7 ms at 10a.
- **Item 6:** levels 0–8 stay seed-identical. v2's baseline fixtures pass, and a test checks all 72 baseline (index, seed) pairs with each candidate list appended.
- **The fog:** up to 7 mummies placed (`MUMMY_CAPACITY`, boot load) and up to 6 in frame at once (the frame budget). Overlaps never begin with both mummies on patrol (fixtures, if the mummy rule changes).
