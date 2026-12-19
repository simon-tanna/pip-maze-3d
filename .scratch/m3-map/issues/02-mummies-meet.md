# What happens when two mummies meet?

Type: grilling
Status: resolved
Blocked by: 01

## Question

In v2, mummies ignore each other: two can share a tile and walk through each other. As sprites that barely shows. In 3D, two 2.1 m skinned bodies merging is very visible, and from level 5 there are two to five mummies (more if [What are levels 9 and 10?](04-levels-9-and-10.md) says so).

With the overlap numbers from [Measure levels 5–10 headlessly](01-measure-levels-5-to-10.md), decide one of:

- **Keep v2's rule and fix it in presentation**: for example, offset or lean the meshes apart while they share space, or hide the moment some other way. The sim is untouched.
- **Change the rule**: mummies block each other or yield (who waits, how a chase resolves when the path is blocked, whether a blocked mummy can trap the hero). This changes the AI, so it needs an ADR and a plan for proving multi-mummy behaviour, since `tests/fixtures/mummy-baseline.json` covers only lone mummies (see the map's fog).

Whichever is chosen, it must keep ADR 0004 (blind to blades) and ADR 0005 (kills on contact) as they are, or amend them explicitly. Record the decision, and any ADR, as the answer.

## Answer

Decided with the human (grilling, 2026-12-19). **Keep v2's rule and fix it in presentation.** The sim is untouched: mummies ignore each other and may share a tile. Changing the rule would mean new AI (who yields, blocked chases, two mummies penning the hero into a dead end), an ADR, and a new way to prove multi-mummy behaviour, all for a moment that [Measure levels 5–10 headlessly](01-measure-levels-5-to-10.md) shows is rare in real play (0–9 per 200 walks, median 0.4–1.7 s, never between two patrollers). ADR 0004 is unchanged. ADR 0005 is unchanged in substance and gains one consequence line (below).

The presentation, a render-only **sidestep**:

1. **Shape.** An eased sideways offset of up to **0.6 m** (a 2 m tile less the 0.4 m body radius, so it never clips a wall), with a slight shoulder turn. It is computed in render from the interpolated positions, starts when two centres are **2 m** apart and is full at contact (**0.8 m**, `bodiesTouch`). Rejected: fading or dithering (transparent skinned sorting and a possible new program, which `rig-guard` forbids), a timing stagger (a mesh lagging its sim position along its path), and doing nothing (68–100% of overlaps are on screen).
2. **Who yields.** Rank **chase > alert > search > return > patrol**. The lower-ranked mummy takes the whole offset and the higher one keeps its true line. Equal ranks split it (at most 0.3 m each). So a chaser, whose sim position is what kills, is never off its line by more than 0.3 m, under the 0.4 m body radius.
3. **Which side.** Away from the other mummy's centre, across the yielder's own direction of travel. When they are exactly in line (head-on), to the yielder's own right. It is deterministic.
4. **Scope.** Only live mummies take part, never a crumbling one, the hero or a hazard. No glossary term, because the sim has no concept of a meeting. [ADR 0005](../../../docs/adr/0005-mummy-kills-on-contact.md) gains one consequence line instead of a new ADR.

For the map: the fog item "Fixtures if the mummy rule changes" is cleared, because the rule doesn't change and `tests/fixtures/mummy-baseline.json` parity still covers it. No new decision tickets. The sidestep is one render ticket in the M3 spec, and its pure offset maths (rank, side, easing) should be unit-testable apart from three.js.
