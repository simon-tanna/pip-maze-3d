# How does the spike read and telegraph in 3D?

Type: grilling
Status: resolved
Blocked by:

## Question

Spikes arrive at level 2. v2's cycle is `telegraph 500 → rise 150 → up 2000 → retract 150 → off 2000` (`HAZARD_TIMING`, a start-delay phase per tile as for flames). The spike is lethal over its whole tile while up, and the occupant is re-checked when it goes live. v2's telegraph: "the frame heats red, the plate rumbles and kicks up dust". Decide how this reads at the 65° north-chase pitch, the way [How do flame and blade read, and how do they telegraph, in 3D?](../../3d-slice/issues/07-hazards-in-3d.md) did for flame and blade:

- **Model:** plate, frame and spike cluster. How tall are the spikes, and can they be read at a glance among the vines and decor? Built bpy-procedurally, with the steel reservation for the spikes themselves.
- **Telegraph within 500 ms:** the frame heats in the fire ramp (allowed, because telegraphs may use it), plus the rumble and dust. Is that readable at camera distance without a light? Does it need an emissive floor decal like the flame's glow?
- **Rise and retract animation** inside the 150 ms windows, and what the "off" state looks like, so a safe spike never reads as lethal.
- **Rule check:** confirm whole-tile lethality, the go-live occupant re-check and the grace behaviour all port unchanged (v2 parity). Confirm a blade can never share a tile with a spike, and check whether blade contact interacts with spikes at all.
- Whether a prototype is needed to judge it (if so, raise it as a prototype ticket rather than deciding blind).

## Answer

**The floor spike ports unchanged from v2, and a new hazard, the wall spike, doubles the spikes (human call, [ADR 0003](../../../docs/adr/0003-wall-spikes.md)). The look is settled in shape here; its numbers go to [Spike look prototype](07-spike-look-prototype.md).**

### Floor spike rule (v2 parity)

- Cycle `telegraph 500 → rise 150 → up 2000 → retract 150 → off 2000` (4800 ms), a seeded start-delay phase per tile, as for flames.
- Lethal over the whole tile **only while `up`**. It isn't lethal during the rise (it reaches full height before it can kill) or the retract (lethality ends when the retract starts).
- Checked on landing and at go-live (the occupant re-check) against the hero's logical tile, through the flame's path and gates: grace, `dying`, `ignoreHazards`. Grace ending re-checks nothing. The `src/core` port is test-first against these timings.
- **No interaction with blades.** The generator never puts two hazards on one tile, and a blade's swing plane sits at its own tile's centre. A step between a blade tile and a spike tile runs both checks independently. Add a unit test that no tile holds two hazards across level 2–4 seeds. Whether mummies treat spikes as lethal (v2: yes) belongs to [How does a mummy avoid the contact blade?](02-mummy-blade-avoidance.md).

### Wall spike (new, explicit human decision)

- **What it is:** spikes drive out of **both walls** of a corridor and meet in the middle, impaling whatever stands between them. It's a separate hazard kind, in addition to v2's floor spikes.
- **Rule:** identical to the floor spike: the same `HAZARD_TIMING` entries, the same seeded phase, whole-tile lethal only while up, the same checks and gates.
- **Scope:** milestone 2, from level 2 (with floor spikes).
- **Count:** equal to the level's floor spike count (a literal 2×). If fewer tiles are eligible, place as many as fit, never zero when one fits.
- **Pipeline:** a post-pass in `generateLevel` after the best candidate is chosen, on its own salted RNG (`mulberry32(seed ^ WALL_SPIKE_SALT)`), appended to `traps` as `type: 'wallSpike'`. `isFair` re-runs on the result (a failure is a bug). The v2 baseline fixture compares with wall spikes filtered out, and a new fixture pins them. Levels 0–1 are unchanged.
- **Eligible tile:** floor with walls on both sides of one axis (east and west, or north and south). It holds no trap, start, chest, key or coin, isn't a mummy patrol tile or inside a patrol margin, and isn't orthogonally next to another hazard.
- **Spread:** 60% on the critical route, keeping `REST_GAP` against every hazard (the new ones included), and the rest off it. If on-route tiles run out, the rest go off-route.
- **Corridor directions:** both, confirmed by the [Spike look prototype](07-spike-look-prototype.md). In east–west corridors the set from the wall nearest the camera is hidden, but the tuned look still reads.
- **Difficulty:** levels 2–4 go from 15/16/17 to about 20/21/23 hazards, and on-route density rises by up to about 30%. That's accepted, and the M2 spec carries a playtest check. The lever is the wall spike count, not v2's config.

### Look (shape decided, numbers to the prototype)

- **Four visible states for both kinds:**
  - **Off:** tips sunk flush, one cold steel glint per tip, frame/slots cold `STEEL_DARK`. It reads as a trap that is safe now.
  - **Telegraph (500 ms):** tips peek out about 10% of full reach, the frame/slots heat `EMBER` → `FIRE_HOT` (emissive, under the bloom threshold), a few cm of rumble, and dust (from two plate corners, or falling from the wall slots).
  - **Rise (150 ms):** a back-out pop to full in about 120 ms, holding before the kill starts at 150.
  - **Retract (150 ms):** back to peek, then sink flush early in off, with the frame cooling as in the flame's 250 ms cooldown.
- **Floor spike start point:** a steel plate (`STEEL_DARK`) with a raised frame, built bpy-procedurally, and a **4×4** grid of `STEEL_LIGHT`/`STEEL` cones. Heights to try: 0.6 / 0.9 / 1.2 m, leaning 0.9 m (about 0.38 m on screen, around Pip's knee). Floor decal `none` vs `glow`, leaning none.
- **Wall spike start point:** steel-framed slots in both wall faces, 3–4 spikes per side in a 0.4–1.4 m band, each side reaching about 0.95 m so the tips nearly meet (not touching, which keeps the view from z-fighting).
- **No light** for either kind. Ticket 03's flame pool stays the flames'.
- **Steel** only for the spikes, plate and frames. The fire ramp only in the telegraph.

### Vocabulary

`GLOSSARY.md` now has **Floor spike** and **Wall spike**, and Hazard lists both. Use bare "spike" only when the kind doesn't matter.

### Note on the separate wall spike ticket

Q6 accepted a separate "How do wall spikes work?" ticket. Once the rest of the session had settled the rule, placement, count and difficulty, nothing was left for it to decide. The decision lives here and in ADR 0003, and the look goes to the prototype ticket.
