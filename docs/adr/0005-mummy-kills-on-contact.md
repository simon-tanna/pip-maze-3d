# The mummy kills on contact, not by tile

v2 kills the hero when the hero and a mummy hold the same logical tile, checked when either one finishes a step (or a hazard goes live). Both bodies take their destination tile when a step starts. In 3D, both bodies move smoothly, so that rule kills while the mummy is visibly up to a tile away, and it misses a head-on swap, where the two visibly pass through each other. By explicit human decision (milestone 2), **a mummy kills on contact**: every fixed tick, the hero dies when their body capsule and a live mummy's overlap at their mid-step positions (`stepPosition`), that is, when their centres are under 0.8 m apart. It is the second application of ADR 0002's principle, "what you see is what kills", after the blade.

## Considered options

- **v2 tile occupancy at step end:** exact parity, but it kills across a visible gap and misses swaps.
- **Occupancy plus a head-on swap check:** fixes the miss, but still kills across the gap.
- **A mummy-specific capsule:** a second difficulty dial. Rejected: both bodies share ADR 0002's single `BODY_CAPSULE`.

## Consequences

- Both bodies use the one `BODY_CAPSULE` (r 0.4, h 1.5). Hero–mummy contact reads only the radius, so changing it moves blade and mummy difficulty together. The mummy's model should read about 0.8 m across, and its height is free.
- On 2 m tiles, bodies touch only when they share a tile or swap one. Bodies on neighbouring tiles, side by side or diagonal, never come within 0.8 m. So the rule changes when a kill lands and catches swaps, but adds no kills between neighbouring tiles.
- The check runs in the same fixed tick as blade contact, so render must move the mummy at the simulation's constant speed (chase 300 ms, patrol 400 ms per tile), as it already does for the hero.
- Mummy–mummy separation is visual only (milestone 3): when two live mummies meet, render sidesteps the lower-ranked one (chase > alert > search > return > patrol) by up to 0.6 m, and equal ranks split it. A chasing mummy is never drawn more than 0.3 m off its sim position, and the kill always reads sim positions. Decision: `.scratch/m3-map/issues/02-mummies-meet.md`.
- Unchanged from v2: the gates (grace, dying, win triggered), the mummy keeping its target during grace, the spawn safe zone, and the mummy keeping its state after a kill (it walks to the last-seen tile, searches, then returns home).

Full decision: `.scratch/m2-map/issues/03-mummy-kill-rule.md`.
