# What kills: mummy meets hero by tile or by contact?

Type: grilling
Status: open
Blocked by:

## Question

v2 kills the hero when `pipCol === mummy.col && pipRow === mummy.row` (`Game.js` around line 628). That is tile occupancy, where the destination tile is taken at step start. In 3D, both bodies interpolate smoothly with `stepPosition` (the hero at 120 ms per tile, the mummy at 400 ms on patrol and 300 ms in a chase). So tile occupancy can kill while the bodies are visibly a tile apart, and it can miss when they visibly pass through each other (swapping tiles head-on). M1's principle for blades was "what you see is what kills". Decide:

- **Options:**
  - (a) v2 tile occupancy, unchanged.
  - (b) Contact between the two body capsules (r 0.4) at mid-step positions every tick, like the blade.
  - (c) A hybrid, such as occupancy plus a head-on swap check.
- If contact: one capsule constant for both bodies, or a mummy-specific one? And the knock-on effects for the mummy's size in [What is the mummy in 3D?](04-mummy-in-3d.md).
- Grace: confirm that a mummy can't kill during the 1 s respawn grace (v2 parity?), and what the mummy does while the hero is in grace (keeps chasing, or loses its target?).
- What happens to the mummy when it kills: does it return home, keep its state or reset? Fog on the map points here.
- Whether this is a rule change that needs an ADR (it is if it's anything but (a)).
