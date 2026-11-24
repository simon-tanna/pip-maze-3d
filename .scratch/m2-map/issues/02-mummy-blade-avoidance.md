# How does a mummy avoid the contact blade?

Type: grilling
Status: resolved
Blocked by:

## Question

v2's mummy checks `isLethal(c, r)` ("an active hazard occupies the tile") before each step, and also when its cached chase step turns lethal. Under the contact blade (ADR 0002: a 360° spin every 1.6 s, 249 ms lethal per turn, tile-to-tile phase seeded), that check doesn't port. A mummy that steps onto a blade tile while the blade is up then stands at the tile centre for its 450–600 ms pause, and usually dies. [How does the blade's spin-and-contact rule live in core?](../../3d-slice/issues/09-blade-contact-rule.md) already settled that blades kill mummies (same capsule, checked every tick, no grace, a dead mummy is removed) and deferred avoidance to this milestone. This is a **rule change**, so it needs an explicit human call, and probably ADR 0004 (0003 is wall spikes):

- **Options:**
  - (a) Look ahead over the step plus the following pause using the deterministic blade phase.
  - (b) Treat blade tiles as walls for mummies (pathfinding cost or hard block).
  - (c) Accept the deaths (mummies are dumb, and blades thin them out).
  - (d) Something else.
- What each option does to the difficulty curve. Level 4 has one mummy; levels 5–8 have up to five. Does a mummy that dies on its own first blade make the level trivially easy?
- What it does to the leash and RETURN (a blade-blocked path home), and to chasing a hero who stands beyond a blade.
- How flames, floor spikes and wall spikes (ADR 0003, whole-tile like the floor spike) fit the same check: do they keep v2's tile `isLethal` as is, or does whatever look-ahead blades get apply to them too?
- Determinism: the answer must stay a pure function of sim time and level seed, so replays hold.

## Answer

**Mummies don't avoid blades. They are blind to them, and the hero can lure a mummy across one on purpose.** Recorded as [ADR 0004](../../../docs/adr/0004-mummies-blind-to-blades.md) (human call: option (c)). The glossary adds **Lure**.

### The premise, corrected

- v2's 450 / 600 ms is the mummy's **tick period**, not its pause. A step starts every tick and takes 300 ms (chase) or 400 ms (patrol/return), so the pause at the tile centre is **150 ms / 200 ms**.
- Measured against `bladeTouches` over all 1600 phases, a mummy crossing a blade tile east–west (blades are only in horizontal corridors, so it always crosses the plane) dies **29% of the time when chasing and 35% when returning**. The hero, who doesn't pause, dies 16% of the time. The pause in the blade's plane is the cost. "Usually dies" overstated it.
- Mummies meet hazards only off-patrol: v2's generator keeps every hazard off patrol tiles. So this is about CHASE and RETURN.

### The rule

- **Blades:** a blade tile is ordinary floor to a mummy's pathing. There's no check before the step, no repath and no look-ahead. Blade contact kills a mummy at any fixed tick, at its mid-step position, with the shared body capsule and no grace. The dead mummy is removed (as ticket 09 of the M1 map settled).
- **Flames, floor spikes, wall spikes:** v2 parity. `avoid` refuses a tile that is live now, a cached next step that turns live triggers a repath, and the mummy dies on arrival (`onStep`) or when the hazard goes live with it on the tile (`onHazardLive`). Wall spikes are whole-tile (ADR 0003), so they fall under this unchanged.
- **Luring** is a deliberate tactic. The hero pulls a chasing mummy across a blade, or onto a flame or spike just before it goes live.
- **Leash, RETURN, SEARCH:** unchanged. v2's no-path → SEARCH → RETURN loop stays, and blades never block a path.
- **Determinism:** nothing new. Blade contact is already a pure function of sim time and seed.

### Accepted cost

A returning mummy can die on a blade with no help from the hero, so level 4's only mummy may thin itself out. The milestone-2 playtest checks how often this happens. Levels 5–8 (out of scope) revisit it.

### For the spec

The tick-driven `mummy-ai` port takes v2's `avoid` minus the blade clause, and checks blade contact for every live mummy each tick, alongside the hero's check.
