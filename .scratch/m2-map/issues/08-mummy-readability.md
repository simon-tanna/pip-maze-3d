# Does the player see a mummy before it sees them?

Type: prototype
Status: resolved
Blocked by: 10

## Question

A mummy sees 5 tiles (v2's `MUMMY_SIGHT`, Bresenham line of sight), and the fixed-yaw north chase camera guarantees about 5 clear tiles of lookahead north. It gives less toward the south, behind the hero. [What is the mummy in 3D?](04-mummy-in-3d.md) settled the readout, and the [Mummy look prototype](10-mummy-look-prototype.md) tuned it: a 2.1 m figure, `CURSE` eyes lit on patrol (1.85, just under bloom) that bloom from alert on, and DOM "!"/"?" pops that show through walls but aren't shown off-screen.

Extend the [Mummy look prototype](10-mummy-look-prototype.md)'s branch, using its tuned stand-in and preset, so there is one stand-in, not two. From the game camera, place the mummy at sight range north, south, east and west of the hero, and behind 2.2 m walls, on a real level-4 seed. Then decide, with the human:

- In which directions and placements a mummy can spot the hero before the player can see the mummy (off-screen, or hidden by a wall with no pop yet).
- Whether that needs a fix, and which one: edge indicators for off-screen pops, more camera lead or look-ahead toward a mummy, or nothing, if v2's own camera had the same blind spot and played fair.
- Whether the patrol eye glow (1.85) reads at the far edge of the frame, or needs a higher floor.

## Answer

Prototype: branch `prototype/mummy-in-3d` (8e5651b, not merged), extending the [Mummy look prototype](10-mummy-look-prototype.md)'s stand-in and preset (`src/prototype-mummy/readability.ts`). The human handed the calls to the agent, which judged them on the real GPU (ANGLE Metal, 1600×900) at level 4, seed 20261124. Keys: `N` puts Pip and a mummy on one of the level's real blind spots, `U` releases the mummy, `F` cycles the fix candidates, `M` pins the mummy at N5 / S5 / S4 / E5 / W5 / the north edge / behind a wall. The measurement is `tests/unit/proto-blindspot.test.ts` on that branch (it uses the real generator, v2's line of sight and `look.camera`).

### Where a mummy spots Pip unseen

Only **4–5 tiles south**, mostly while Pip faces north (the camera's lead pushes the frame north). Over 300 level-4 seeds, a mummy that has v2's sight of Pip is off-screen in **1.2%** of cases. All of them are south of Pip (5% of southern sightings), and 117 of 300 levels have at least one such spot. Window shape doesn't change this (16:9 and 4:3 give the same numbers).

- **East / west:** never. The frame reaches 5–7 tiles sideways, even at 4:3.
- **North:** never for the body. At 5 tiles north the eyes sit on the frame's top edge (the 2.1 m height lifts them off it earlier than the feet: eyes reach 5 tiles, feet 7).
- **Walls:** never. At the 65° pitch a 2.2 m wall hides the 1.95 m eyes only within about 0.33 m of its face, and a mummy stands at a tile centre, 1 m away. A mummy behind a wall shows its eyes over it.
- **v2 had no blind spot to inherit.** Its 960×720 view at 48 px tiles shows all 15 map rows and ±10 columns, so a mummy within sight 5 was always on screen. "v2 played the same" doesn't apply.

In a live blind spot (a straight corridor, mummy 5 tiles south), the alert and most of its "!" pop happen off-screen. The mummy enters the bottom of the frame about 0.5 s later at 4 tiles, already chasing with its eyes lit. Pip moves 3.75× faster than a chasing mummy, so it isn't a death trap. But the player misses the telegraph and the threat arrives from behind.

### Fix: edge markers

An aware mummy (alert, chase or search) whose eyes are off-screen gets a DOM marker pinned to the canvas edge, on the ray from the screen centre toward the mummy: the pop's mark (`!` for alert and chase, `?` for search) upright, with a chevron pointing out at it. Same styling as the pops: display font, `CURSE` fill, 5 px `INK` stroke. It shows while the mummy stays aware and off-screen and hands over to the in-world pop and eyes once the mummy is in frame. Patrolling mummies get no marker: an unaware mummy isn't a threat yet, and v2 had no radar.

```json
{
  "edgeInset": 34,
  "edgeSize": 34,
  "edgeStates": ["alert", "chase", "search"],
  "edgePatrolTiles": 0
}
```

`edgeSize` matches `popSize` (34). The prototype's 30 px read but was on the small side at 1600×900.

Rejected:

- **Threat lead** (the camera focus leans toward an aware mummy: 45%, capped at 4 m, 350 ms smoothing). It brings the mummy into frame, but it puts the camera about 3 m _south_ of a mummy chasing north. The mummy shows the back of its head and its `CURSE` eyes vanish (one pixel), so the fix kills the readout it was meant to show. It also moves a fixed-yaw camera on its own, against ticket 01's calm framing and reduced motion.
- **South bias** (a fixed 2 m focus shift south). It fixes the blind spot by costing north lookahead on every frame for a 1.2% case. It has the same back-of-head problem in the bottom band.
- **Nothing:** defensible on danger alone, but it drops the telegraph.

A finding for the spec: with the camera fixed, a mummy facing north shows its face (the head is craned up 23°) as long as it stands north of the camera. That is everything on screen except the off-screen band past about 4 tiles south. That is another reason to keep the camera still.

### Patrol eye glow: keep 1.85

At the far (north) edge, 5 tiles out on the frame's top rows, the 1.85 eyes saturate to clear `CURSE` teal when the mummy faces the camera or patrols side-on (east–west, one eye showing). At 2.5 they gain a bloom halo but don't get more legible. Facing away, the eyes are hidden at any value (they're on the face) and the linen silhouette carries the read. A higher floor buys nothing and would cross the bloom ≥ 2 line that the look prototype kept patrol under on purpose.

### Back onto other tickets

- [What is the mummy in 3D?](04-mummy-in-3d.md): "off-screen pops aren't shown" is amended. Aware off-screen mummies get edge markers instead.
