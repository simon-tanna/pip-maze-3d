# Map: Doom Maze 3D, the way to milestone 3 (levels 5–10, the mummy pack, the run shell)

Labels: wayfinder:map

## Destination

A milestone-3 spec at `.scratch/m3-slice/spec.md`, split into `ready-for-agent` tickets. It covers **levels 5–10**: levels 5–8 as v2 generates them (two to five mummies at once), and **levels 9–10**, two new configs past v2's last (ADR 0006, which this map writes). It also covers **the run shell**: a Player screen, a Pip-only Title and a Win screen after every level, with the final Win after level 10 returning to the Title. Play stays desktop-keyboard only. A run becomes 11 chambers.

## Notes

- Domain: a 3D port of v2 (`../pip-maze-v-2`). Read `docs/v2-port-map.md`, v2's `CLAUDE.md` and `GLOSSARY.md` (Level, Run, Mummy, Lure, Crumble). The M2 map, [Doom Maze 3D, the way to milestone 2](../m2-map/map.md), and its spec, [Milestone 2, spikes, dual keys and the first mummy](../m2-slice/spec.md), hold every decision this map builds on, and M1's ([map](../3d-slice/map.md), [spec](../m1-slice/spec.md)) hold the ones before that. Don't restate them.
- **Rules are fixed, presentation is free** (carried over). Any change to a v2 rule gets its own ticket, an explicit human decision and an ADR. M3 starts with one known exception: levels 9–10 extend the level sequence past v2's (ADR 0006, written by [What are levels 9 and 10?](issues/04-levels-9-and-10.md)). Levels 0–8 must stay seed-identical to v2: the new configs are appended, and the generator picks a config by index.
- **Levels 9–10 get harder through v2's own knobs only** (traps, mummies, rooms, `loopFactor`, patrol range, `targetCrit`/`targetDensity`). No new mechanic.
- **The shell is at v2 parity** (decided while charting, 2026-12-19). It needs no ticket, and the spec settles the details:
  - **Player screen**: pick an existing name or create one. A new player starts with 10 coins, coins bank on pickup and persist per player in localStorage (`player-db`), and they're never spent.
  - **Title**: Pip alone on one plinth, with no carousel and no Tutorial or Boss buttons. Entering the Title resets the run's seeds, and a run always starts at level 0.
  - **Win**: after every level, waiting for any key. After level 10 a final Win returns to the Title. M2's end card is retired.
  - **No quit in the middle of a run** (v2 has none).
- **The frame budget gets no ticket.** A mummy fences at a median of 0.09 ms (`docs/perf/frame-budget.md`), so the spec re-runs the NFR bench at the maximum mummy count (7, at level 10). Neither levels 9–10 nor the readability prototype added anything expensive.
- Clear work **outside** this map, which the spec just lists as tickets: port `player-db` (into `src/game`, since it touches localStorage), derive `MUMMY_CAPACITY` from every config rather than the slice levels, and add the e2e and route fixtures for levels 5–10.
- Who builds: agents write TypeScript and bpy. The human owns rule, feel and art calls (marked HITL).
- Skills: `grilling` + `domain-modeling` for grilling tickets, `prototype` for prototype tickets, `threejs-builder` for three.js patterns. Check r187 APIs through Context7 or `node_modules/three`.
- Run conventions for the eventual implementation: `../m2-slice/run.md` (e2e through the lock script, ports, one merger at a time). The work integrates straight into `main`.

## Decisions so far

<!-- one line per resolved ticket: [title](issues/NN-slug.md): gist -->

- [Measure levels 5–10 headlessly](issues/01-measure-levels-5-to-10.md): `pnpm sim:levels` and [the report](../../docs/sim/levels-5-10.md). The generator never falls back. Overlaps are rare, off patrol, recurring and on screen. At most 3 mummies are aware at once (4 once at 10c), and up to 6 are in frame.
- [What happens when two mummies meet?](issues/02-mummies-meet.md): v2's rule stays, and the sim is untouched. Render sidesteps the lower-ranked mummy (chase > alert > search > return > patrol) by up to 0.6 m, and a chaser is never drawn more than 0.3 m off. ADR 0005 gains a consequence line.
- [Do several mummies read at once?](issues/03-several-mummies-read.md): yes, with one change. Markers and pops stay as M2 built them. When several mummies' eyes bloom at once, the glow above the bloom line is divided by √n, and patrol stays at 1.85. Markers over the HUD and pops above the frame are accepted. The harness's timings leave out the iris head start.
- [What are levels 9 and 10?](issues/04-levels-9-and-10.md): v2's curve, extrapolated on the 40 × 15 map: 6 then 7 mummies, 27 then 29 traps, patrols up to 6–7. They're provisional until an M3 playtest. [ADR 0006](../../docs/adr/0006-level-sequence-extends-past-v2.md) proves them with append-identity, their own fixture and a health invariant. `MUMMY_CAPACITY` becomes 7.
- [How do the Player, Title and Win screens look in 3D?](issues/05-shell-look.md): variant C, the live chamber. Player and Title sit over level 0 under a drifting crane shot that cranes down into play. The Win freezes the level before the iris and pushes in steeply on Pip, who plays a new `win` clip (both arms up and a hop). The rays are v2's: gold on every Win, fire on the final Win (an amendment to the colour reservations). Motion is full, and reduced motion cuts every move. The Player screen is in the HUD's look. The prototype is on `prototype/shell-look`.
- [When do seven mummy clones load?](issues/07-mummy-load.md): at boot, all 7, as M2 does. Loading costs about 20 ms and compiles nothing. The load requirement becomes navigation → the Player screen interactive, under 3 s, and the shell hides no load. A burst of slow frames when 7 mummies appear at once goes to the NFR re-run (no window longer than 0.25 s over 33 ms). `loadCharacter` will share one skeleton per clone (42 down to 7).
- [How does the run end?](issues/08-run-ending.md): the Final Win is v2's victory copy ("THE TEMPLE IS YOURS" / "PRESS ANY KEY TO PLAY AGAIN") over the fire rays, with a run tally ("N GOLD THIS RUN · M GOLD TOTAL") and a 1 s input lock. Otherwise it's the ordinary Win. Level 10 is not dressed. The same player returns to a Title that says nothing about the finished run.
- [Write the milestone-3 spec](issues/06-m3-spec.md): [the spec](../m3-slice/spec.md) was validated in two rounds (REVISE, then GO with conditions, all applied) and split into 19 tickets in `.scratch/m3-slice/issues/`. Three human calls: the hazard clock runs behind the shell, every Win but the last is ordinary, and `?seed`/`?level` are dev-only.

## Not yet specified

- Nothing in the fog. The open tickets cover the rest of the way to the spec.

## Out of scope

Later milestones, not this map:

- John and Ellen, and the character select (each is a skinned character with two art passes)
- touch, the d-pad and mobile GPU budgets
- the Tutorial
- the Boss arena
- audio (v2 has none, so it would be new design rather than a port)
- a new mechanic or mummy variant for levels 9–10
- quitting in the middle of a run
- bigger maps for levels 9–10 (raised while resolving [What are levels 9 and 10?](issues/04-levels-9-and-10.md), then deferred by the human: v2's 40 × 15 map is fixed in the generator and sizes the chamber kit's instance pools)
