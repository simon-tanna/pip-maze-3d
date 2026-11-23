# Map: Doom Maze 3D, the way to milestone 2 (spikes, dual keys, first mummy)

Labels: wayfinder:map

## Destination

A milestone-2 spec at `.scratch/m2-slice/spec.md`, split into `ready-for-agent` tickets. The spec describes **levels 0–4** as v2 generates them, plus wall spikes (ADR 0003): floor and wall spikes arrive at level 2, dual keys are exercised from level 3, and the **first mummy** appears at level 4. Play stays on a desktop keyboard. The M1 end card moves to after level 4.

## Notes

- Domain: a 3D port of v2 (`../pip-maze-v-2`). Read `docs/v2-port-map.md`, v2's `CLAUDE.md`, and `GLOSSARY.md` (Hazard / Contact / Mummy / Grace / Telegraph). The M1 map, [Doom Maze 3D, the way to a first playable slice](../3d-slice/map.md), and its spec, [Milestone 1, the vertical slice](../m1-slice/spec.md), hold every decision this map builds on. Don't restate them.
- **Rules are fixed, presentation is free** (carried over from M1). Anything that changes a v2 rule gets its own ticket and an explicit human decision. M1's one exception is the contact blade (ADR 0002). M2 adds a second: wall spikes (ADR 0003).
- The `src/core` ports are clear work **outside** this map, and the spec just lists them as tickets: `grid-path`, the spike half of `HAZARD_TIMING`, and `mummy-ai` re-expressed as a tick-driven state machine on sim milliseconds (no tweens). Port them test-first and keep v2 parity, except for whatever the avoidance and kill-rule tickets decide.
- Dual keys need no ticket. M1 built them and unit-tested them on a synthetic level. Their 3D reveal is a detail the spec settles.
- The mummy is built like Pip: agents write it in bpy against the character contract in two passes (v1 blockout, then fidelity), and the human reviews it.
- The M1 `ready-for-human` sign-offs (02, 09, 11–15, 17) run **in parallel** with this map and don't block it. M1's [20: Frame-time headroom and a trustworthy bench](../m1-slice/issues/20-frame-time-headroom.md) is absorbed into this map's frame-budget ticket.
- Who builds: agents write TypeScript and bpy. The human owns rule, feel and art calls (mark them HITL).
- Skills: `grilling` + `domain-modeling` for grilling tickets, `prototype` for prototype tickets, `threejs-builder` for three.js patterns. Check r187 APIs via Context7 / `node_modules/three`.

## Decisions so far

<!-- one line per resolved ticket: [title](issues/NN-slug.md): gist -->

- [How does the spike read and telegraph in 3D?](issues/01-spike-in-3d.md): the floor spike ports at v2 parity (whole tile, lethal only while up). A new wall spike (ADR 0003) doubles the spikes as a post-pass with the same rule. No light. The look's shape is settled, and its numbers go to the spike look prototype.

## Not yet specified

- **Flame-pool load.** Spikes take no light (ticket 01), so this is about flames alone: do levels 2–4's v2 flame counts, with blades off horizontal corridors becoming flames, overrun the 4-slot pool's nearest-flame assignment, or make slots visibly pop? This waits on the frame-budget numbers.
- **Mummy readability against the camera.** The camera guarantees about 5 clear tiles of lookahead, and a mummy sees 5 tiles. Does the player reliably see a mummy before it sees them, including mummies behind the hero (south) or occluded by 2.2 m walls? This waits on the mummy in 3D.
- **Death by mummy.** Whether a mummy kill gets its own FX and camera beat or reuses M1's death sequence, and what happens to the mummy afterwards (v2 parity: it returns home?). This waits on the kill rule and the mummy in 3D.

## Out of scope

Later milestones, not this map: levels 5–8 (mummy scaling, and the cost of up to five mummies), the shell (Title / Player / Win scenes, `player-db`, character select), touch and the d-pad, Tutorial, Arena / boss, audio.
