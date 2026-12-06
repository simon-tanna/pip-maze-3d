# Wall spikes are extra hazards, placed after v2's level is chosen

v2 has one spike, the floor spike. By explicit human decision (milestone 2), a second kind, the **wall spike**, drives out of both walls of a corridor and impales whatever stands between them. It is new, not a v2 rule, and it comes **in addition to** v2's traps: each level from 2 places as many wall spikes as it has floor spikes, so spikes double. Apart from where it can go and how it looks, a wall spike is a floor spike: the same cycle (telegraph 500 → rise 150 → up 2000 → retract 150 → off 2000, a seeded phase per tile), lethal over its whole tile only while up, checked on landing and at go-live against the hero's logical tile, with the same gates (grace, dying, `ignoreHazards`).

## Considered options

- **Convert some of v2's floor spikes into wall spikes** (as v2 turns a blade off a horizontal corridor into a flame): no new hazards and no change to difficulty. Rejected: the requirement is more spikes, not a second look for the same ones.
- **Place wall spikes inside each candidate, before rejection sampling**: lets v2's density scoring see them, but changes which candidate wins, so every v2 seed produces a different level and the baseline fixture breaks.
- **Contact lethality, like the blade (ADR 0002)**: spends a second rule exception on a hazard that doesn't need one. The meeting spikes already show "this tile is lethal".

## Consequences

- Placement is a **post-pass** in `generateLevel`, after the best candidate is chosen, on its own salted RNG (`mulberry32(seed ^ WALL_SPIKE_SALT)`), appended to `traps` as `type: 'wallSpike'`. v2's level is an exact subset, so the v2 baseline fixture still passes with wall spikes filtered out, and levels 0–1 (no spikes) are unchanged. A second fixture pins the wall spikes. `isFair` re-runs on the result.
- An eligible tile is floor with walls on both sides of one axis. It holds no trap, start, chest, key or coin, isn't within `SPAWN_SAFE_RADIUS` of the start (amended by the milestone-2 spec's validation: `isFair` rejects any hazard there), isn't a mummy patrol tile or inside a patrol margin, and isn't orthogonally next to another hazard. 60% go on the critical route (`safeRoute`, rounded to nearest like v2's own route split: human, 2026-12-06), keeping `REST_GAP` against every hazard, and the rest go off it (or all off it if the route has no room). If fewer tiles are eligible than the floor spike count, as many as fit are placed.
- Levels 2–4 go from 15/16/17 hazards to about 20/21/23, and on-route density rises by up to about 30% over v2's `targetDensity`. That's accepted, but the milestone-2 playtest has to check it; the lever is the wall spike count, not v2's config.
- Wall spikes go in corridors in **both directions**. The spike look prototype (map ticket 07) showed that in an east–west corridor the near set is hidden by the wall nearest the camera, but the tuned look (6 spikes per side, falling dust, a hot slot frame) still reads, so the north–south-only fallback isn't taken.

Full decision: `.scratch/m2-map/issues/01-spike-in-3d.md`.
