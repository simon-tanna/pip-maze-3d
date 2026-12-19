# What are levels 9 and 10?

Type: grilling
Status: resolved
Blocked by: 01

## Question

v2's `LEVEL_CONFIGS` ends at index 8 (Chamber 9: five mummies, 25 traps, four rooms, `loopFactor` 0.1, patrols of 5–6 tiles). M3 adds indices 9 and 10 (Chambers 10 and 11). They get harder **through v2's knobs only**, with no new mechanic (decided while charting).

With the generator-health and play numbers for the candidate configs from [Measure levels 5–10 headlessly](01-measure-levels-5-to-10.md), decide each knob for levels 9 and 10: `mummies`, `trapCount`, `rooms`, `loopFactor`, `patrolRange`, `targetCrit`, `targetDensity` (`trapTypes` stays the full set). In particular:

- Does the mummy count go past 5, given the 40×15 map and `isFair`'s route-around-every-patrol rule?
- Does each config keep the generator on its fair path rather than its fallback? A fallback quietly makes a level _easier_.
- Do levels 8 → 9 → 10 feel like steps up rather than a plateau or a cliff?

Write **ADR 0006** (the level sequence extends past v2's): levels 0–8 stay seed-identical to v2, levels 9–10 are new configs with no v2 parity baseline, and here is how they are proven instead (for example, a pinned fixture of their own). Record the configs and the ADR as the answer.

Note from [Do several mummies read at once?](03-several-mummies-read.md): the harness's timings leave out the iris. In play the hazard clock starts at `entering`, so mummies get the iris as a head start.

## Answer

Resolved 2026-12-19 (grilling). The human accepted all seven recommendations. Full record: [ADR 0006, the level sequence extends past v2's](../../../docs/adr/0006-level-sequence-extends-past-v2.md).

- **Configs (candidate a from [the levels report](../../../docs/sim/levels-5-10.md)).** Index 9: mummies 6, traps 27, rooms 4, `loopFactor` 0.09, patrols 5–6, `targetCrit` 89, `targetDensity` 1.98. Index 10: mummies 7, traps 29, rooms 5, `loopFactor` 0.08, patrols 6–7, 94, 2.05. `trapTypes` is the full set.
- **Past 5 mummies: yes** (6, then 7). Holding at 5 (b) would make the mummy pressure plateau. Holding the traps at 25 (c) lowers density below target, so it was rejected too.
- **Targets continue v2's curve** (`round(50 + 4.375 i)`, `1.3 + 0.075 i`) even though a 40 × 15 map never reaches them.
- **Fallbacks:** a non-issue, measured. Every config kept a fair candidate on 1000 of 1000 seeds.
- **Steps 8 → 9 → 10:** a small step to 9 and a larger one to 10 on paper. The configs are **provisional** until a HITL playtest ticket in the M3 spec confirms or retunes them.
- **Proof (ADR 0006):** a permanent append-identity test for 0–8, a pinned 9–10 fixture once the playtest settles them, and a health invariant (fair, and every mummy placed).
- **Consequences:** `MUMMY_CAPACITY` becomes 7, and the final Win comes after index 10.
- **Glossary:** "Run" no longer mentions quitting. It ends at the last level's Win, back to the Title.
- **Bigger maps for 9–10:** raised, then deferred by the human. They're out of scope for this map.
