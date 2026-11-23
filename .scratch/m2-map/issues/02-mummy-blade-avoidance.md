# How does a mummy avoid the contact blade?

Type: grilling
Status: open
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
