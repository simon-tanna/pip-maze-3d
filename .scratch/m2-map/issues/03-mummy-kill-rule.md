# What kills: mummy meets hero by tile or by contact?

Type: grilling
Status: resolved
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

## Answer

**The mummy kills on contact.** Recorded as [ADR 0005](../../../docs/adr/0005-mummy-kills-on-contact.md) (human call: option (b)). The glossary's **Contact** now covers mummies as well as blades.

### What v2 does (the baseline)

- The kill is checked only at step **end** (hero `onComplete`, mummy `onStep`, `onHazardLive`), against logical tiles that are taken at step **start**. So it kills while the mummy is visibly up to a tile away, and a head-on swap misses.
- `checkHazards` skips the hero while `_winTriggered`, `_dying` or `invulnerable` is set. The mummy's `hero()` returns null only while dying or after the win, so it keeps targeting the hero during grace.
- After a kill, nothing special happens to the mummy. The hero leaves its sight, so it goes CHASE → last-seen tile → SEARCH → RETURN.

### The rule

- **Contact:** every fixed tick, the hero dies if their capsule and a live mummy's overlap at their `stepPosition` mid-step positions (XZ centres under 0.8 m apart). This is the same tick and the same positions as blade contact. On 2 m tiles, bodies touch only when they share a tile or swap one, so there are no new kills between neighbouring tiles, only honest timing and caught swaps.
- **Capsule:** both bodies share one `BODY_CAPSULE` (r 0.4, h 1.5), with no mummy-specific constant. The mummy should read about 0.8 m across, and its height is free. This is written into [What is the mummy in 3D?](04-mummy-in-3d.md).
- **Gates:** v2 parity (grace, dying, win triggered).
- **Grace:** v2 parity. The mummy can't kill during the 1 s grace, but it keeps targeting the hero, and the spawn safe zone holds it off.
- **After a kill:** v2 parity. The mummy keeps its state, with no reset or teleport. The kill's FX and camera beat stay in the map's "Death by mummy" fog.

### For the spec

The tick-driven `mummy-ai` exposes each mummy's from/to/progress so that core can compute its mid-step position. Hero–mummy contact runs in the same per-tick pass as blade contact.
