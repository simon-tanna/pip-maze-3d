# Does the player see a mummy before it sees them?

Type: prototype
Status: open
Blocked by: 10

## Question

A mummy sees 5 tiles (v2's `MUMMY_SIGHT`, Bresenham line of sight), and the fixed-yaw north chase camera guarantees about 5 clear tiles of lookahead north. It gives less toward the south, behind the hero. [What is the mummy in 3D?](04-mummy-in-3d.md) settled the readout, and the [Mummy look prototype](10-mummy-look-prototype.md) tuned it: a 2.1 m figure, `CURSE` eyes lit on patrol (1.85, just under bloom) that bloom from alert on, and DOM "!"/"?" pops that show through walls but aren't shown off-screen.

Extend the [Mummy look prototype](10-mummy-look-prototype.md)'s branch, using its tuned stand-in and preset, so there is one stand-in, not two. From the game camera, place the mummy at sight range north, south, east and west of the hero, and behind 2.2 m walls, on a real level-4 seed. Then decide, with the human:

- In which directions and placements a mummy can spot the hero before the player can see the mummy (off-screen, or hidden by a wall with no pop yet).
- Whether that needs a fix, and which one: edge indicators for off-screen pops, more camera lead or look-ahead toward a mummy, or nothing, if v2's own camera had the same blind spot and played fair.
- Whether the patrol eye glow (1.85) reads at the far edge of the frame, or needs a higher floor.
