# The level sequence extends past v2's

v2's `LEVEL_CONFIGS` ends at index 8 (Chamber 9). By explicit human decision (milestone 3), **two configs are appended: index 9 (Chamber 10) and index 10 (Chamber 11)**, so a run is 11 chambers. This is the first v2 rule this port changes on purpose. Levels 0–8 stay seed-identical to v2. The new configs get harder **through v2's own knobs only**, on v2's 40 × 15 map, with no new mechanic:

| index  | mummies | trapCount | rooms | loopFactor | patrolRange | targetCrit | targetDensity |
| ------ | ------- | --------- | ----- | ---------- | ----------- | ---------- | ------------- |
| 8 (v2) | 5       | 25        | 4     | 0.1        | 5–6         | 85         | 1.9           |
| 9      | 6       | 27        | 4     | 0.09       | 5–6         | 89         | 1.98          |
| 10     | 7       | 29        | 5     | 0.08       | 6–7         | 94         | 2.05          |

`trapTypes` is the full set. Every knob continues v2's own progression: `targetCrit` is `round(50 + 4.375 i)` and `targetDensity` is `1.3 + 0.075 i`, the formulas that reproduce levels 0–8. Neither target is reached on a 40 × 15 map (`critLen` falls about 4–6 tiles short), but they keep steering which of the six candidates wins. These numbers are **provisional**: an M3 playtest of levels 8 → 9 → 10 may retune them before the fixture below is pinned.

## How 9–10 are proven without a v2 baseline

1. **Appending can't reach 0–8.** A level reads only its own config and level 0's (the last fallback). A permanent test checks that v2's 72 baseline (index, seed) pairs still deep-equal with 9–10 in `LEVEL_CONFIGS`.
2. **Their own pinned fixture.** Indices 9 and 10 get a generator fixture in the shape of v2's baseline, pinned once the playtest settles the configs. It catches drift from then on.
3. **A health invariant.** A unit test checks that every config keeps a fair candidate and places all its mummies across a fixed set of run seeds. That catches a retune that silently under-places mummies, which the constructive generator does rather than fail.

## Considered options

- **Hold the mummies at 5** and raise only the traps and the layout. The mummy pressure would plateau across levels 8, 9 and 10 (at most 5 on screen at each). Rejected: the last levels should feel like the pack is growing.
- **Hold the traps at 25** and raise only the mummies. Density then lands well under target (1.82 against 2.05 at level 10), so the traps get sparser as the mummies grow. Rejected.
- **Bigger maps for 9–10.** Not a v2 knob: the 40 × 15 size is fixed in the generator, and the chamber kit sizes its instance pools from it. Deferred past this milestone.

## Consequences

- Up to 7 mummies at once. `MUMMY_CAPACITY` (one skinned clone per slot) is derived from every config and becomes 7.
- Measured (`docs/sim/levels-5-10.md`, candidate a): fair on 1000 of 1000 seeds, at most 3 mummies aware at once (4 in one seed of 200), up to 6 in frame, and overlaps on 3% and 7% of seeds, which the render sidestep handles (ADR 0005).
- The final Win comes after index 10, not index 8.

Full decision: `.scratch/m3-map/issues/04-levels-9-and-10.md`.
