# Do several mummies read at once?

Type: prototype
Status: resolved
Blocked by: 01

## Question

M2 designed the mummy's readability around a single mummy ([What is the mummy in 3D?](../../m2-map/issues/04-mummy-in-3d.md), [Does the player see a mummy before it sees them?](../../m2-map/issues/08-mummy-readability.md)): DOM "!"/"?" pops that show through walls, DOM edge markers for aware mummies off screen, and `CURSE` eyes that glow on patrol (1.85) and hold above the alert peak in chase (5.35, under bloom).

From level 5 several mummies can be aware at once. Using the counts from [Measure levels 5–10 headlessly](01-measure-levels-5-to-10.md) (most aware at once, most on screen at once), build a cheap prototype that puts the worst observed case in front of the human, on a real level-5–10 seed. It should answer:

- **Edge markers**: do several stack, merge or crowd the screen edge? Does a marker say which mummy, or only which direction?
- **Pops**: do two or more "!" or "?" pops at once still read, or do they need priority (nearest first, Chase over Search)?
- **Eyes**: do several chasing mummies' eyes under bloom smear into one glow, and does the patrol glow need to change when there are many?

The human tunes and decides. Record the preset (as JSON, like M2's look prototypes) and the decisions as the answer, and link the prototype as an asset.

## Prototype

Branch `prototype/several-mummies` (b680875, not merged; worktree `.claude/worktrees/several-mummies`). Run `DEV_PORT=5197 pnpm dev` there and open `http://localhost:5197/?scene=10c-aware4`.

- **Scenes**: the levels report's eleven worst cases (`?scene=` ids `5-aware2`, `8-aware3`, `8-screen5`, `8-awareon3`, `9a-screen6`, `9b-off3`, `10a-awareon3`, `10a-off3`, `10c-aware4`, `10c-screen6`, `10c-off3`). Each loads its real level seed (levels 9–10 take the harness's candidate a, b or c) and replays the harness's walk tick for tick, then freezes on the first tick in ±0.15 s of the report's time where the count reaches its maximum. All eleven reproduce the report's counts.
- **Variants** (bottom bar, or keys `1` `2` `3`; `?mk=&pp=&ey=`):
  - markers: **A** one per mummy (M2), **B** markers within `mergePx` merge into one with a "×n" count, **C** spread along the edge to at least `spreadPx` apart, scaled by distance (nearest is biggest).
  - pops: **A** all (M2), **B** at most `popCap` at once ("!" before "?", then nearest), **C** "?" smaller and dimmer than "!", and overlapping pops stack upward.
  - eyes: **A** as M2, **B** glow above the bloom line divided by n^`normPower` when n eyes bloom, **C** only the nearest aware mummy is fully hot; the rest are capped at `otherCap`, and patrol eyes go to `crowdPatrol` while any mummy is aware.
- **Keys**: `[` `]` scene, Space pause/play, `.` +100 ms, `P` re-fires every aware mummy's pop at once (a frozen frame catches pops mid-fade), `K` keeps walking the route, `R` replay, `H` hides the readout, `G` ground truth.
- **Tunables**: the dev panel's "crowd (prototype)" folder (plus `hud.edge*` and `mummy.*Glow`/`pop*`). "copy preset" copies the JSON for this answer.

Seen while building it (SwiftShader, so not a look judgement):

- The hazard clock starts at `entering`, so in real play mummies get the iris as a head start before Pip can move. The harness goes straight to `playing`, so its timings leave the iris out. The prototype skips the iris to match the harness.
- North-west markers land on the HUD's chamber label (`10a-off3`: a "!" sits on "CHAMBER 11").
- A far-north mummy's pop goes off the top of the frame (`10a-awareon3`), and pops are never edge-pinned, so that alert shows only as eyes.

## Answer

Decided with the human (prototype, 2026-12-19), judged on the real GPU on the levels report's worst-case scenes. **Several mummies read at once with one change: eyes are normalised by count.** Markers and pops stay as M2 built them.

- **Edge markers: as M2 (variant A).** One marker per aware off-screen mummy, no merging, spreading or distance scaling. At the worst cases (3 aware off screen, at `10a-off3`, `9b-off3` and `10c-off3`) they don't need help. A marker only points in a direction; it doesn't say which mummy. `edgeInset` 34, `edgeSize` 34 unchanged.
- **Pops: as M2 (variant A).** Every "!" and "?" shows, with no cap and no hierarchy. Three at once still read (`10a-awareon3`).
- **Eyes: normalised by count (variant B).** When `n` > 1 mummies' eyes are above the bloom line at once, each of those eyes is drawn at `bloomLine + (glow − bloomLine) / n^normPower`, with `bloomLine` 2 and `normPower` 0.5 (so √n). `n` counts every live mummy on the level whose ramped glow (`eyeGlow`) is above the line, on screen or not, as the prototype did. Eyes at or under the line are untouched, so patrol keeps 1.85. With one hot mummy nothing changes from M2. The alert peak (4.3) and chase hold (5.35) stay as M2's values; only the crowd scales them.
- **Patrol glow in a crowd: keep 1.85.** Five or six patrolling mummies on screen (`8-screen5`, `9a-screen6`, `10c-screen6`) read fine.
- **Markers over the HUD: accepted.** A north-west marker can draw over the chamber label (`10a-off3`) for as long as it's there. No avoidance.
- **A pop above the frame: accepted.** A far-north mummy's pop can leave the top of the frame (`10a-awareon3`). Its eyes, and the edge marker once its eyes are off screen, carry the alert. Pops stay unpinned.

Preset:

```json
{
  "hud": { "edgeInset": 34, "edgeSize": 34 },
  "mummy": {
    "patrolGlow": 1.85,
    "alertPeak": 4.3,
    "chaseGlow": 5.35,
    "popSize": 34,
    "popRise": 28,
    "popMs": 600,
    "popLift": 0.25
  },
  "eyeCrowd": { "bloomLine": 2, "normPower": 0.5 }
}
```

For the spec: the eye normalisation is the only new code. It's a render-side pass over the mummies view's eye glow, `bloomLine` and `normPower` go in `look.mummy`, and the sim is untouched. The prototype's other `crowd` values (merge, spread, cap, hierarchy, nearest-hot) were rejected and don't carry over.

### Back onto other tickets

- **The iris head start.** The hazard clock starts at `entering`, so in real play every mummy moves for the length of the iris before Pip can. The levels harness, and so every figure in [Measure levels 5–10 headlessly](01-measure-levels-5-to-10.md), goes straight to `playing`. The worst cases are real seeds and reproduce tick-exact without the iris, but play's timings are shifted by the iris. [What are levels 9 and 10?](04-levels-9-and-10.md) should keep this in mind when reading the numbers, and the spec should say which start the e2e and route fixtures for levels 5–10 assume.
