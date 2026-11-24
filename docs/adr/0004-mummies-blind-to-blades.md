# Mummies are blind to blades

v2's mummy won't step onto a tile while a hazard there is active (`isLethal`, checked before each step and again when its cached next step turns lethal). Under the contact blade (ADR 0002) a blade has no "active tile" to check. By explicit human decision (milestone 2), **mummies don't avoid blades at all.** To a mummy's pathing a blade tile is ordinary floor. Contact kills it at any tick, mid-step included, with the hero's body capsule and no grace, and a dead mummy is removed for the rest of the level. The hero can **lure** a chasing mummy across a blade on purpose. Flames, floor spikes and wall spikes keep v2's avoidance unchanged: before each step the mummy checks whether the tile is live now, it repaths if its next tile goes live, and it dies on arrival or when the hazard goes live under it.

## Considered options

- **Look-ahead over the crossing:** use the blade's deterministic phase to ask "would stepping in now touch the blade before I'm clear of its plane?". This keeps v2's intent and stays deterministic, but makes mummies blade-proof, so blades stop being a tool against them. Rejected: the human wants luring to work.
- **Blade tiles are walls for mummies:** simplest, but it turns every blade corridor into a permanent safe line for the hero, and it strands chases and returns that need that corridor.
- **Blind to every hazard:** makes luring trivial, and mummies walk into a standing flame. Rejected: whole-tile hazards still have a live tile to check, so v2's rule ports as it is.

## Consequences

- Measured against `bladeTouches` over every phase, a mummy crossing a blade tile without stopping for it dies **29% of the time when chasing** (300 ms step, 150 ms pause at the tile centre, in the blade's plane) and **35% when patrolling or returning** (400 ms, 200 ms). The hero, who doesn't pause, dies 16% of the time.
- Mummies meet blades only off-patrol, because v2's generator keeps every hazard off patrol tiles. But a mummy returning home across a blade risks death even if the hero does nothing, so level 4's only mummy can thin itself out of the level. That is accepted. The milestone-2 playtest checks it, and levels 5–8 (up to five mummies) revisit it.
- `mummy-ai`'s `avoid` drops the blade check. Its other checks stay as they are: safe zone, flames, floor spikes and wall spikes. Leash, RETURN and the no-path → SEARCH loop are unchanged.
- Determinism is unchanged: blade contact is already a pure function of sim time and seed.

Full decision: `.scratch/m2-map/issues/02-mummy-blade-avoidance.md`.
