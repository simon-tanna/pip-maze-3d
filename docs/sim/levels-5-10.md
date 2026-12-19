# Levels 5–10, measured headlessly

The report for the M3 map's [Measure levels 5–10 headlessly](../../.scratch/m3-map/issues/01-measure-levels-5-to-10.md). It records numbers and decides nothing. Each finding names the map question it bears on: [What happens when two mummies meet?](../../.scratch/m3-map/issues/02-mummies-meet.md) (**meet**), [Do several mummies read at once?](../../.scratch/m3-map/issues/03-several-mummies-read.md) (**read**) and [What are levels 9 and 10?](../../.scratch/m3-map/issues/04-levels-9-and-10.md) (**9–10**).

Re-run with `pnpm sim:levels` (about 80 s). `LEVELS_OUT=<file>` writes the tables below to a file. `pnpm test` smoke-runs the harness.

## Method

- **Harness.** `tests/unit/support/level-stats.ts`, driven by `tests/unit/level-stats.test.ts`. It runs the real sim (`createSim`, as the director loads a level) for any level index and any config list. `generateLevel` takes an optional config list, and `generateLevelTraced` also reports the path it took (`src/core/generator.ts`). Without a list, both use `LEVEL_CONFIGS`.
- **The hero.** It walks the level's fair route (start → key → key 2 → chest) at grid speed with hazards off for it, so it can't die, then stands on the chest until 60 s of level time. This is the self-thinning harness's walk (`pnpm sim:thinning`), now shared as `walkThenWait`.
- **Two phases, read them apart.** The **walk** lasts 8.5–11.9 s (median) and stands for a perfect run. The **whole run** adds about 50 s parked on the chest. In the game, the chest ends the level, so the tail stands for a player who lingers in a chamber, not for anything the game does. Real play falls in between. It is slower than the fair route, strays off it, and includes deaths and respawns, which the harness doesn't model.
- **Seeds.** Real run seeds: run base `b` (1–200 for play, 1–1000 for the generator) plays level `i` with `levelSeed(b, i)`. The old harness's consecutive seeds 1..100 shared most of `generateLevel`'s six candidates (it tries `seed + attempt`). The candidates a, b and c at one index share their level seeds, so they compare pairwise. Level 4's thinning numbers differ from `pnpm sim:thinning` (20% / 0% / 6%) for this reason: different seeds, and 200 of them.
- **Overlap.** Two live mummies whose bodies touch (`bodiesTouch`, ADR 0005's 0.8 m test), counted as episodes per pair, from the first touching tick to the last, inclusive. Each episode records the pair's states when it began, whether it began during the walk, and whether either body was in frame.
- **Aware.** `alert`, `chase` or `search` (not `return`).
- **On screen.** The game's own camera: `createCameraRig` with `look.camera` (fov 57, lag included) on a 16:9 `PerspectiveCamera`, updated every tick from the hero's position and facing. A mummy counts as on screen when its feet, chest (1 m) or eyes (1.95 m) project inside the frustum. Walls are ignored, so this is the frame, not line of sight. M2's readability measurement found 16:9 and 4:3 equivalent for this camera.
- **"Seeds / time"** in the at-once tables: the share of seeds where it happens at least once, and the share of ticks it holds for.
- **Candidate a is now the shipped config** (M3 ticket 02, ADR 0006): levels 9–10 are `LEVEL_CONFIGS[9..10]`, and the harness reads them from there. The numbers below don't change. Candidates b and c stay in the test file as sweep entries only.
- **Candidates for 9–10**. `targetCrit` and `targetDensity` continue v2's curve exactly: `round(50 + 4.375 i)` and `1.3 + 0.075 i` rounded to 0.01 reproduce levels 0–8 (a test checks this), giving 89 / 1.98 and 94 / 2.05.
  - **a**: linear extrapolation (mummies 6, 7; traps 27, 29; rooms 4, 5; `loopFactor` 0.09, 0.08; patrols 5–6, 6–7).
  - **b**: a, with the mummies held at 5.
  - **c**: a, with the traps held at 25.
- **Seed identity (item 6).** v2's generator baseline fixtures still pass. A new test generates all 72 baseline (index, seed) pairs with each candidate list appended and checks they deep-equal the plain output. A level reads only its own config and level 0's (the last fallback), so appending can't reach levels 0–8.

## Findings

### Generator health (9–10)

- **Every config, the candidates included, keeps a fair candidate on 1000 of 1000 seeds.** All six candidates come out fair every time (attempts are always 6), and neither fallback (wider `loopFactor`, level 0) ever fires. A probe before the run pushed one config to 40 mummies and 200 traps, and to `loopFactor` 0 and 12 rooms, and it still kept fair candidates. Placement is constructive: a patrol is placed only if a safe route survives it, and a candidate that can't be built returns null rather than coming out unfair. So "a fallback quietly makes a level easier" doesn't arise for any knob setting near these. A config that asks for more than fits places fewer mummies instead: 26.7 of 40 in that probe. Every config in the sweep placed all its mummies on every seed.
- **Generation time** grows from a median of 2.3 ms (level 4) to 3.7 ms (10a, 10c). The worst single seed is 26 ms.
- **`critLen` falls short of `targetCrit` at every level, and further at higher levels:** −1 to −3 tiles at levels 4–8, −4 at 9a and 9b, −6 at 10a and 10b, and −7 and −11 at 9c and 10c. Likely causes, not measured: the fixed 40 × 15 map, and rejection sampling choosing from only six candidates.
- **Density (as the generator scores it, without wall spikes)** comes in under target by 0.01–0.1 at every level, except c. With traps held at 25, c can't reach its target (1.82 against 2.05 at 10c). Wall spikes add 0.46–0.53 on top for the player. No config dropped its wall spikes.

### Overlap (meet)

- **Levels 5 and 6 never overlap** in 200 seeds × 60 s. Level 7 does on 1% of seeds and level 8 on 4%. The candidates range from 1% (9b) to 8% (10c).
- **Two patrolling mummies never overlap.** The generator keeps a ±1 tile margin around each patrol. Every overlap involves a mummy off patrol, mostly a **returner walking back through a chaser** (chase + return: 96% at level 7, 42% at level 8) or **a chaser through a searcher** (46% at level 8). Two chasers converging appear from level 8 (5%) and grow with the count (12–19% at 10a, 10b and 10c).
- **It recurs.** A seed that overlaps does so again and again: a mean of 8 times per affected seed at level 8 (up to 14), and up to 26 at 7, 9 and 10. The same pair passes through each other repeatedly, usually while the hero is parked on the chest.
- **During the walk it is rare.** 0 overlaps at level 7 across 200 walks, 4 at level 8, and 0–9 for the candidates (9 each at 10a, 10b and 10c).
- **When it happens, it's on screen.** Either body is in frame at onset in 68–100% of overlaps, because the overlapping mummies are the ones chasing, searching or returning near the hero.
- **It is brief.** Median 0.4–1.7 s, p90 up to 2.2 s, longest 4.5 s (level 8).

### Awareness and the screen (read)

- **The most mummies aware at once:** 2 at levels 5–7, 3 at level 8 and every candidate, and 4 once (10c, one seed of 200). Five or more never happens.
- **Two or more aware at once** happens on 2% of level-5 seeds, 16% at level 8, and 14–37% for the candidates. It holds briefly: at most 6% of walk time (10a, 10c) and at most 2% of the whole run.
- **Aware off screen at once (edge markers):** at most 2 at levels 5–8 and 3 for the candidates. Two or more happens on 0.5–5% of seeds at levels 5–8 and up to 18% at 10c.
- **Mummies on screen at once** (any state) run well above the aware counts: up to 5 at level 8 (3 or more on 81% of seeds) and up to 6 for a and c (5 for b). During the walk, 2 or more are in frame for 7% of the walk at level 5, 32% at level 8 and 50% at 10a and 10c. Most are patrolling, with their eyes at 1.85.
- **Aware and on screen at once** (pops and blooming eyes together) peaks at 2 at levels 5–7 and 3 at level 8 and most candidates.
- **Worst cases** for the read prototype, with level seeds, are in the "Worst cases" table. The levels 9–10 seeds need that candidate's config.

### Self-thinning

- **Leaving patrol** (any mummy spots the hero at least once) rises from 19% of seeds at level 4 to 68% at level 8 and 74–92% for the candidates.
- **Thinning removes little.** Blade deaths happen on 0.5–6% of seeds, mostly in chase or search (ADR 0004's blindness). Flame or spike deaths happen on 2–36% (10a is highest). After 60 s, at most 0.51 of 7 mummies are dead on average (10a), about 7% of the pack.

### Bears also on the fog

- **Boot and load at the new mummy count**: the candidates place up to 7 mummies (a, c) or hold at 5 (b). `MUMMY_CAPACITY` follows whichever config is chosen.
- **The frame budget**: up to 6 mummies stand in frame at once (a, c), against M2's single fenced mummy.
- **Fixtures if the mummy rule changes**: overlaps never begin with both mummies on patrol, so a rule about meeting would only ever change off-patrol behaviour.

## The numbers

Generated by `pnpm sim:levels` on 2026-12-19 (82 s): 1000 run seeds per level for the generator, 200 for play, 60 s each. Labels: `9a` is level index 9 under candidate a (Chamber 10).

### Configs

| level | mummies | traps | rooms | loopFactor | patrol | targetCrit | targetDensity |
| ----- | ------- | ----- | ----- | ---------- | ------ | ---------- | ------------- |
| 4     | 1       | 17    | 3     | 0.17       | 3–4    | 68         | 1.6           |
| 5     | 2       | 19    | 3     | 0.15       | 3–4    | 72         | 1.68          |
| 6     | 3       | 21    | 4     | 0.13       | 3–4    | 76         | 1.75          |
| 7     | 4       | 23    | 4     | 0.11       | 4–5    | 81         | 1.83          |
| 8     | 5       | 25    | 4     | 0.1        | 5–6    | 85         | 1.9           |
| 9a    | 6       | 27    | 4     | 0.09       | 5–6    | 89         | 1.98          |
| 10a   | 7       | 29    | 5     | 0.08       | 6–7    | 94         | 2.05          |
| 9b    | 5       | 27    | 4     | 0.09       | 5–6    | 89         | 1.98          |
| 10b   | 5       | 29    | 5     | 0.08       | 6–7    | 94         | 2.05          |
| 9c    | 6       | 25    | 4     | 0.09       | 5–6    | 89         | 1.98          |
| 10c   | 7       | 25    | 5     | 0.08       | 6–7    | 94         | 2.05          |

### Generator health

| level | seeds | fair candidate kept | wider / level 0 | attempts (mean, max) | fair of 6 | ms (median, p95, max) | mummies placed (mean; < asked) | critLen (mean ± sd) vs target | density vs target | with wall spikes | wall spikes dropped |
| ----- | ----- | ------------------- | --------------- | -------------------- | --------- | --------------------- | ------------------------------ | ----------------------------- | ----------------- | ---------------- | ------------------- |
| 4     | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 2.3, 2.5, 3.0         | 1.00; 0%                       | 65.0 ± 3.1 vs 68              | 1.54 vs 1.6       | 2.05             | 0%                  |
| 5     | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 2.5, 2.8, 12.5        | 2.00; 0%                       | 68.7 ± 4.0 vs 72              | 1.61 vs 1.68      | 2.14             | 0%                  |
| 6     | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 2.8, 3.1, 31.1        | 3.00; 0%                       | 74.9 ± 4.8 vs 76              | 1.74 vs 1.75      | 2.24             | 0%                  |
| 7     | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 3.0, 3.3, 28.9        | 4.00; 0%                       | 78.2 ± 5.3 vs 81              | 1.80 vs 1.83      | 2.31             | 0%                  |
| 8     | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 3.2, 3.6, 15.6        | 5.00; 0%                       | 81.7 ± 5.5 vs 85              | 1.85 vs 1.9       | 2.33             | 0%                  |
| 9a    | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 3.5, 3.9, 25.7        | 6.00; 0%                       | 84.8 ± 6.0 vs 89              | 1.90 vs 1.98      | 2.38             | 0%                  |
| 10a   | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 3.7, 4.2, 21.6        | 7.00; 0%                       | 87.8 ± 6.5 vs 94              | 1.95 vs 2.05      | 2.41             | 0%                  |
| 9b    | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 3.2, 3.6, 28.5        | 5.00; 0%                       | 84.7 ± 6.0 vs 89              | 1.90 vs 1.98      | 2.38             | 0%                  |
| 10b   | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 3.3, 3.6, 25.7        | 5.00; 0%                       | 87.7 ± 6.8 vs 94              | 1.95 vs 2.05      | 2.41             | 0%                  |
| 9c    | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 3.5, 3.9, 21.2        | 6.00; 0%                       | 82.2 ± 5.8 vs 89              | 1.83 vs 1.98      | 2.33             | 0%                  |
| 10c   | 1000  | 100%                | 0% / 0%         | 6.00, 6              | 6.00      | 3.7, 4.2, 16.4        | 7.00; 0%                       | 83.0 ± 5.9 vs 94              | 1.82 vs 2.05      | 2.32             | 0%                  |

### 1. Mummy overlap

| level | seeds with any overlap | overlaps / min | duration ms (median, p90, max) | begun during the walk | on screen at onset | per seed with any (mean, max) | pairs that met (seed mean) |
| ----- | ---------------------- | -------------- | ------------------------------ | --------------------- | ------------------ | ----------------------------- | -------------------------- |
| 4     | 0%                     | 0.00           | –                              | –                     | –                  | –                             | 0.00                       |
| 5     | 0%                     | 0.00           | –                              | –                     | –                  | –                             | 0.00                       |
| 6     | 0%                     | 0.00           | –                              | –                     | –                  | –                             | 0.00                       |
| 7     | 1%                     | 0.14           | 433, 733, 733                  | 0 (0%)                | 100%               | 14.0, 26                      | 0.01                       |
| 8     | 4%                     | 0.28           | 1333, 2233, 4517               | 4 (7%)                | 91%                | 8.1, 14                       | 0.04                       |
| 9a    | 3%                     | 0.44           | 433, 1383, 1383                | 0 (0%)                | 99%                | 17.6, 26                      | 0.03                       |
| 10a   | 7%                     | 0.36           | 1033, 1983, 2083               | 9 (13%)               | 86%                | 5.5, 24                       | 0.07                       |
| 9b    | 1%                     | 0.14           | 433, 433, 517                  | 0 (0%)                | 93%                | 14.0, 26                      | 0.01                       |
| 10b   | 5%                     | 0.13           | 1733, 1783, 1783               | 9 (36%)               | 68%                | 2.5, 13                       | 0.05                       |
| 9c    | 2%                     | 0.25           | 433, 1383, 1383                | 0 (0%)                | 100%               | 16.7, 26                      | 0.01                       |
| 10c   | 8%                     | 0.53           | 1117, 1983, 2233               | 9 (9%)                | 90%                | 7.0, 26                       | 0.09                       |

The pair's states when each overlap began (share of that level's overlaps):

| level | overlaps | alert+return | chase+chase | chase+patrol | chase+return | chase+search | patrol+return | patrol+search | return+return | return+search |
| ----- | -------- | ------------ | ----------- | ------------ | ------------ | ------------ | ------------- | ------------- | ------------- | ------------- |
| 4     | 0        | –            | –           | –            | –            | –            | –             | –             | –             | –             |
| 5     | 0        | –            | –           | –            | –            | –            | –             | –             | –             | –             |
| 6     | 0        | –            | –           | –            | –            | –            | –             | –             | –             | –             |
| 7     | 28       | 0%           | 0%          | 0%           | 96%          | 0%           | 4%            | 0%            | 0%            | 0%            |
| 8     | 57       | 0%           | 5%          | 2%           | 42%          | 46%          | 5%            | 0%            | 0%            | 0%            |
| 9a    | 88       | 0%           | 0%          | 0%           | 70%          | 28%          | 1%            | 0%            | 0%            | 0%            |
| 10a   | 72       | 0%           | 19%         | 0%           | 38%          | 24%          | 4%            | 0%            | 15%           | 0%            |
| 9b    | 28       | 0%           | 0%          | 0%           | 93%          | 0%           | 0%            | 0%            | 4%            | 4%            |
| 10b   | 25       | 0%           | 12%         | 0%           | 8%           | 68%          | 8%            | 0%            | 0%            | 4%            |
| 9c    | 50       | 0%           | 0%          | 2%           | 74%          | 24%          | 0%            | 0%            | 0%            | 0%            |
| 10c   | 105      | 16%          | 17%         | 4%           | 5%           | 39%          | 7%            | 1.0%          | 11%           | 0%            |

### 2. Awareness at once

Whole run (walk, then standing on the chest):

| level | most aware at once | ≥ 2: seeds / time | ≥ 3: seeds / time | ≥ 4: seeds / time | ≥ 5: seeds / time |
| ----- | ------------------ | ----------------- | ----------------- | ----------------- | ----------------- |
| 4     | 1                  | 0% / 0%           | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 5     | 2                  | 2% / 0.1%         | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 6     | 2                  | 6% / 0.2%         | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 7     | 2                  | 13% / 0.6%        | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 8     | 3                  | 16% / 1%          | 1% / 0.0%         | 0% / 0%           | 0% / 0%           |
| 9a    | 3                  | 20% / 1%          | 2% / 0.1%         | 0% / 0%           | 0% / 0%           |
| 10a   | 3                  | 36% / 2%          | 5% / 0.1%         | 0% / 0%           | 0% / 0%           |
| 9b    | 3                  | 14% / 0.7%        | 2% / 0.1%         | 0% / 0%           | 0% / 0%           |
| 10b   | 3                  | 28% / 1%          | 3% / 0.1%         | 0% / 0%           | 0% / 0%           |
| 9c    | 3                  | 16% / 0.8%        | 2% / 0.0%         | 0% / 0%           | 0% / 0%           |
| 10c   | 4                  | 37% / 2%          | 6% / 0.2%         | 0.5% / 0.0%       | 0% / 0%           |

The walk only (start to chest):

| level | most aware at once | ≥ 2: seeds / time | ≥ 3: seeds / time | ≥ 4: seeds / time | ≥ 5: seeds / time |
| ----- | ------------------ | ----------------- | ----------------- | ----------------- | ----------------- |
| 4     | 1                  | 0% / 0%           | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 5     | 2                  | 2% / 0.3%         | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 6     | 2                  | 6% / 1%           | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 7     | 2                  | 12% / 1%          | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 8     | 3                  | 14% / 2%          | 1% / 0.2%         | 0% / 0%           | 0% / 0%           |
| 9a    | 3                  | 16% / 3%          | 2% / 0.2%         | 0% / 0%           | 0% / 0%           |
| 10a   | 3                  | 34% / 6%          | 5% / 0.4%         | 0% / 0%           | 0% / 0%           |
| 9b    | 3                  | 12% / 2%          | 2% / 0.3%         | 0% / 0%           | 0% / 0%           |
| 10b   | 3                  | 27% / 4%          | 3% / 0.2%         | 0% / 0%           | 0% / 0%           |
| 9c    | 3                  | 14% / 2%          | 2% / 0.2%         | 0% / 0%           | 0% / 0%           |
| 10c   | 4                  | 34% / 6%          | 5% / 0.6%         | 0.5% / 0.0%       | 0% / 0%           |

Aware and off screen at once (edge markers):

| level | most aware off screen at once | ≥ 2: seeds / time | ≥ 3: seeds / time | ≥ 4: seeds / time | ≥ 5: seeds / time |
| ----- | ----------------------------- | ----------------- | ----------------- | ----------------- | ----------------- |
| 4     | 1                             | 0% / 0%           | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 5     | 2                             | 0.5% / 0.0%       | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 6     | 2                             | 3% / 0.0%         | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 7     | 2                             | 4% / 0.1%         | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 8     | 2                             | 5% / 0.1%         | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 9a    | 3                             | 9% / 0.1%         | 0.5% / 0.0%       | 0% / 0%           | 0% / 0%           |
| 10a   | 3                             | 17% / 0.3%        | 1% / 0.0%         | 0% / 0%           | 0% / 0%           |
| 9b    | 3                             | 6% / 0.1%         | 1% / 0.0%         | 0% / 0%           | 0% / 0%           |
| 10b   | 3                             | 11% / 0.2%        | 0.5% / 0.0%       | 0% / 0%           | 0% / 0%           |
| 9c    | 3                             | 6% / 0.1%         | 0.5% / 0.0%       | 0% / 0%           | 0% / 0%           |
| 10c   | 3                             | 18% / 0.3%        | 2% / 0.0%         | 0% / 0%           | 0% / 0%           |

### 3. On screen at once

Whole run:

| level | most on screen at once | ≥ 2: seeds / time | ≥ 3: seeds / time | ≥ 4: seeds / time | ≥ 5: seeds / time |
| ----- | ---------------------- | ----------------- | ----------------- | ----------------- | ----------------- |
| 4     | 1                      | 0% / 0%           | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 5     | 2                      | 53% / 3%          | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 6     | 3                      | 84% / 7%          | 22% / 0.7%        | 0% / 0%           | 0% / 0%           |
| 7     | 4                      | 99% / 18%         | 54% / 3%          | 10% / 0.1%        | 0% / 0%           |
| 8     | 5                      | 99% / 27%         | 81% / 6%          | 27% / 0.3%        | 2% / 0.0%         |
| 9a    | 6                      | 100% / 33%        | 94% / 7%          | 55% / 0.9%        | 16% / 0.1%        |
| 10a   | 6                      | 100% / 38%        | 98% / 12%         | 73% / 2%          | 29% / 0.3%        |
| 9b    | 5                      | 100% / 22%        | 82% / 4%          | 27% / 0.3%        | 3% / 0.0%         |
| 10b   | 5                      | 99% / 24%         | 78% / 4%          | 26% / 0.3%        | 4% / 0.0%         |
| 9c    | 6                      | 100% / 34%        | 93% / 7%          | 52% / 1.0%        | 13% / 0.1%        |
| 10c   | 6                      | 100% / 40%        | 98% / 13%         | 76% / 3%          | 26% / 0.3%        |

The walk only:

| level | most on screen at once | ≥ 2: seeds / time | ≥ 3: seeds / time | ≥ 4: seeds / time | ≥ 5: seeds / time |
| ----- | ---------------------- | ----------------- | ----------------- | ----------------- | ----------------- |
| 4     | 1                      | 0% / 0%           | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 5     | 2                      | 53% / 7%          | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 6     | 3                      | 83% / 15%         | 22% / 2%          | 0% / 0%           | 0% / 0%           |
| 7     | 4                      | 98% / 25%         | 53% / 5%          | 10% / 0.3%        | 0% / 0%           |
| 8     | 5                      | 99% / 32%         | 81% / 9%          | 27% / 1%          | 2% / 0.0%         |
| 9a    | 6                      | 100% / 41%        | 93% / 16%         | 55% / 4%          | 16% / 0.5%        |
| 10a   | 6                      | 100% / 50%        | 98% / 23%         | 73% / 7%          | 29% / 2%          |
| 9b    | 5                      | 100% / 33%        | 81% / 10%         | 27% / 1%          | 3% / 0.1%         |
| 10b   | 5                      | 99% / 34%         | 78% / 9%          | 26% / 2%          | 4% / 0.1%         |
| 9c    | 6                      | 100% / 40%        | 92% / 15%         | 52% / 4%          | 13% / 0.4%        |
| 10c   | 6                      | 100% / 50%        | 98% / 23%         | 76% / 7%          | 26% / 1%          |

Aware and on screen at once (pops and lit eyes in frame together):

| level | most aware on screen at once | ≥ 2: seeds / time | ≥ 3: seeds / time | ≥ 4: seeds / time | ≥ 5: seeds / time |
| ----- | ---------------------------- | ----------------- | ----------------- | ----------------- | ----------------- |
| 4     | 1                            | 0% / 0%           | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 5     | 2                            | 1% / 0.0%         | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 6     | 2                            | 4% / 0.1%         | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 7     | 2                            | 10% / 0.3%        | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 8     | 3                            | 12% / 0.8%        | 0.5% / 0.0%       | 0% / 0%           | 0% / 0%           |
| 9a    | 3                            | 16% / 0.8%        | 1% / 0.0%         | 0% / 0%           | 0% / 0%           |
| 10a   | 3                            | 27% / 1%          | 1% / 0.0%         | 0% / 0%           | 0% / 0%           |
| 9b    | 3                            | 8% / 0.3%         | 1% / 0.0%         | 0% / 0%           | 0% / 0%           |
| 10b   | 2                            | 18% / 0.6%        | 0% / 0%           | 0% / 0%           | 0% / 0%           |
| 9c    | 3                            | 12% / 0.5%        | 1% / 0.0%         | 0% / 0%           | 0% / 0%           |
| 10c   | 3                            | 26% / 1%          | 2% / 0.0%         | 0% / 0%           | 0% / 0%           |

Worst cases (the first run base to reach the maximum; `seed` is the level seed, `?seed=S&level=i`):

| level | most aware                   | most on screen               | most aware on screen         | most aware off screen       |
| ----- | ---------------------------- | ---------------------------- | ---------------------------- | --------------------------- |
| 4     | 1: seed 425923937 at 1.8 s   | 1: seed 2296357895 at 3.4 s  | 1: seed 425923937 at 1.8 s   | 1: seed 425923937 at 3.7 s  |
| 5     | 2: seed 2359490125 at 7.8 s  | 2: seed 2253367297 at 1.1 s  | 2: seed 2359490125 at 7.8 s  | 2: seed 811112908 at 6.2 s  |
| 6     | 2: seed 1880163730 at 9.6 s  | 3: seed 885552339 at 1.8 s   | 2: seed 789884467 at 9.3 s   | 2: seed 2197327659 at 7.4 s |
| 7     | 2: seed 3763631614 at 10.2 s | 4: seed 3763631614 at 7.7 s  | 2: seed 3763631614 at 10.2 s | 2: seed 1251125143 at 9.9 s |
| 8     | 3: seed 3848179635 at 5.4 s  | 5: seed 1293347410 at 4.2 s  | 3: seed 2306561515 at 6.3 s  | 2: seed 3175554308 at 8.1 s |
| 9a    | 3: seed 3517146942 at 10.8 s | 6: seed 1366460318 at 5.8 s  | 3: seed 3670992471 at 3.0 s  | 3: seed 3308966544 at 6.1 s |
| 10a   | 3: seed 2209653084 at 6.0 s  | 6: seed 2756942529 at 2.8 s  | 3: seed 3734899466 at 0.9 s  | 3: seed 3734899466 at 3.1 s |
| 9b    | 3: seed 3670992471 at 3.0 s  | 5: seed 2067108583 at 6.1 s  | 3: seed 3670992471 at 3.0 s  | 3: seed 3670992471 at 6.1 s |
| 10b   | 3: seed 2209653084 at 6.0 s  | 5: seed 3427169945 at 2.2 s  | 2: seed 2756942529 at 7.2 s  | 3: seed 2209653084 at 8.8 s |
| 9c    | 3: seed 3670992471 at 3.0 s  | 6: seed 1366460318 at 5.8 s  | 3: seed 3670992471 at 3.0 s  | 3: seed 3308966544 at 6.1 s |
| 10c   | 4: seed 4024320635 at 9.0 s  | 6: seed 3307362810 at 11.7 s | 3: seed 239956834 at 6.3 s   | 3: seed 239956834 at 7.8 s  |

### 4. Self-thinning

| level | walk s (median) | chest reached | a mummy leaves patrol | a mummy dies on a blade | blade deaths by state       | a mummy dies on a flame or spike | mummies dead at 60 s (mean of placed) |
| ----- | --------------- | ------------- | --------------------- | ----------------------- | --------------------------- | -------------------------------- | ------------------------------------- |
| 4     | 8.5             | 100%          | 19%                   | 0.5%                    | chase 1                     | 2%                               | 0.02 of 1.00                          |
| 5     | 9.1             | 100%          | 36%                   | 0.5%                    | search 1                    | 9%                               | 0.10 of 2.00                          |
| 6     | 10.0            | 100%          | 59%                   | 2%                      | chase 2, search 1           | 15%                              | 0.17 of 3.00                          |
| 7     | 10.3            | 100%          | 65%                   | 2%                      | chase 1, search 2, return 1 | 21%                              | 0.23 of 4.00                          |
| 8     | 10.8            | 100%          | 68%                   | 3%                      | chase 4, search 2           | 19%                              | 0.23 of 5.00                          |
| 9a    | 11.2            | 100%          | 78%                   | 4%                      | chase 5, search 4           | 20%                              | 0.26 of 6.00                          |
| 10a   | 11.9            | 100%          | 91%                   | 6%                      | chase 8, search 3           | 36%                              | 0.51 of 7.00                          |
| 9b    | 11.2            | 100%          | 74%                   | 1%                      | return 2                    | 22%                              | 0.26 of 5.00                          |
| 10b   | 11.7            | 100%          | 80%                   | 5%                      | chase 4, search 6           | 22%                              | 0.32 of 5.00                          |
| 9c    | 10.9            | 100%          | 75%                   | 5%                      | chase 4, search 5           | 22%                              | 0.28 of 6.00                          |
| 10c   | 11.2            | 100%          | 92%                   | 5%                      | chase 5, search 5           | 31%                              | 0.43 of 7.00                          |
