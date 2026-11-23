# Spike look prototype

Type: prototype
Status: resolved
Blocked by: 01

## Question

Build the throwaway prototype that [How does the spike read and telegraph in 3D?](01-spike-in-3d.md) asked for, on a `prototype/spike-in-3d` branch (not merged), the way M1's `prototype/hazards-in-3d` did. Then tune the numbers live with the human. The rules and the four visible states (off / telegraph / rise / retract) are settled in ticket 01. This ticket decides only **how much** of each, and records the chosen preset as JSON.

- **Floor spike:** height 0.6 / 0.9 / 1.2 m (lean 0.9), a 4×4 cone grid, frame heat strength, tip peek, rumble amplitude, dust count, floor decal `none` vs `glow` (lean none).
- **Wall spike:** spikes per side (3 vs 4), height band (around 0.4–1.4 m), reach per side (around 0.95 m), slot frame heat, falling dust.
- **East–west corridor verdict:** does a wall spike read when one set comes out of the wall nearest the camera at the 65° north-chase pitch? If not, wall spikes narrow to north–south corridors (ADR 0003).
- **Telegraph without a light:** confirm both kinds read inside 500 ms on emissive heat, peek, rumble and dust alone, against vines and decor.
- **Off reads safe:** a cold spike tile must never read as lethal, including an off tile next to an up tile.
- Include a ground-truth overlay of lethal tiles (as M1's `G`) and a level-3-density scene with both kinds, so readability is judged in context.

## Answer

Prototype: branch `prototype/spike-in-3d` (a294069, not merged), `pnpm prototype:spikes`. The look runs on the real chamber, vines, decor and Pip, with spikes that kill, a hand-built bench (`?scene=bench`) and level-3 density (`?scene=level`).

### Chosen preset (human, tuned live)

```json
{
  "floorHeight": 1.25,
  "floorGrid": 4,
  "floorConeRadius": 0.115,
  "plateSize": 1.76,
  "frameWidth": 0.07,
  "frameHeight": 0.07,
  "frameHeat": 0.55,
  "heatWhileUp": 0.3,
  "floorDecal": false,
  "decalSize": 2.2,
  "decalIntensity": 0.9,
  "wallPerSide": 6,
  "wallLow": 0.35,
  "wallHigh": 1,
  "wallReach": 0.95,
  "wallConeRadius": 0.08,
  "wallStagger": 0.16,
  "slotHeat": 1.6,
  "peek": 0.1,
  "peekMs": 120,
  "offProud": 0.015,
  "popMs": 120,
  "popOvershoot": 1.4,
  "sinkMs": 120,
  "coolMs": 470,
  "rumble": 0.05,
  "rumbleHz": 22,
  "dustCount": 19,
  "dustSize": 0.25,
  "dustLifeMs": 1010
}
```

How to read it against ticket 01's starting points:

- **Floor spike:** 1.25 m, taller than the 0.9 m lean and just past the 1.2 m option. The 4×4 grid stays, with thinner cones (0.115 m) on a wider plate (1.76 m) and a slimmer frame. **No floor decal** (as leaned).
- **Frame heat:** the floor frame is quiet (0.55 at full heat, holding 0.3 while up). The wall slot frame is hotter (1.6). Both stay under the bloom threshold of 2. Cooling takes 470 ms, slower than the flame grate's 250 ms.
- **Wall spike:** **6 per side**, outside ticket 01's 3–4, in a lower, tighter band (0.35–1.0 m, roughly Pip's knee to chest). Reach 0.95 m (as proposed), with a small stagger (0.16 m).
- **Telegraph:** the peek stays at 10% over 120 ms. The rumble is stronger (5 cm), and the dust is much heavier (19 motes, 0.25 m, about 1 s).
- **Rise and retract:** unchanged from ticket 01 (a 120 ms back-out pop with overshoot 1.4, then a 120 ms sink in off).

Prototype material values the preset doesn't carry: cone steel `STEEL_LIGHT` at metalness 0.35 and roughness 0.35 (0.85 read as dark blobs from above). The plate and frame are `STEEL_DARK`.

### Verdicts

- **East–west corridors: keep both directions** (human call, after tuning). In an east–west corridor the near set is hidden behind the south wall and the far set is seen end-on, but with the tuned preset (6 per side, heavy falling dust, a hot slot frame) the hazard still reads. ADR 0003's fallback to north–south only isn't taken.
- **Telegraph without a light: confirmed.** Both kinds read inside 500 ms on emissive heat, peek, rumble and dust, against vines and decor. No light, no decal.
- **Off reads safe: confirmed**, including an off tile next to an up tile (the bench's adjacent pairs).

The prototype has answered its question. Delete branch `prototype/spike-in-3d` once the spike tickets have taken these numbers.
