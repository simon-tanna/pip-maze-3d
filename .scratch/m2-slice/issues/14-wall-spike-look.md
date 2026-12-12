# 14: Wall spike look

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The real wall spike: slot frames and cones from the preset, facing each other along `axis`. See the spec's _Render → Spikes_.

- Add `wall_frame` (1 cm proud of the face, below `LIP_BOTTOM`) and `wall_cone` nodes to `build_spikes.py`. The chamber kit is unchanged.
- 6 cones per side across 0.35–1.0 m, a 0.16 m stagger, a 0.95 m reach. The slot heat is 1.6, and dust falls from the slots.
- Delete the `prototype/spike-in-3d` branch.

**Blocked by:** 13

**Status:** resolved

- [x] The GLB check covers the wall nodes
- [x] Wall spikes read in east–west and north–south corridors (captures of both)
- [x] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass
- [x] Human sign-off on the wall spike look

## Comments

- 2026-12-12 (agent): done on `ticket/14-wall-spike-look` (reset onto `ticket/13-floor-spike-look`, then merged `main`).
  - **Model.** `build_spikes.py` adds two nodes to `hazards/spikes.glb`:
    - `wall_frame` (`STEEL_DARK`, sharing the plate's material) sits on the tile's **north** wall face (z = −1), looking south. It's a 0.08 m rim with its front 1 cm proud (`WALL_FRAME_PROUD`), round a slot plate 4 mm proud (`WALL_SLOT_PROUD`). Both are set 3 cm into the wall. A 0.12 m pad sizes the frame round the staggered cones (`wallFrameRect`: outer ±0.44 m wide, 0.07–1.28 m up, far below `LIP_BOTTOM`). The chamber kit is unchanged.
    - `wall_cone` (`STEEL_LIGHT` 0.35 / 0.35, sharing the floor cone's material) has its base, r 0.08, on the origin and points 0.95 m along +z.
  - **Contract and GLB check.** The contract is in `spike-kit.ts`: `SPIKE_NODES`, the wall sizes added to `SPIKE_KIT_SIZES`, `WALL_*` and `wallFrameRect`. `spikes-glb.test.ts` checks both nodes: bounds, the 1 cm rim, nothing inside the rim prouder than the slot plate, the cone's apex, and the materials.
  - **View.** The greybox boxes are gone. Two meshes replace them:
    - `spikes_wall` draws the slot frames, 2 × 17. It keeps its name so `wall-spikes-kill.spec.ts`'s count still holds.
    - `spikes_wall_cones` holds `WALL_CONE_CAPACITY` = 17 × 2 × 8 cones, the panel's most per side.
  - **Placement.** Each slot is rotated onto its face: north and south for `ns`, west and east for `ew`. Its `wallPerSide` cones spread across `wallLow`–`wallHigh`, with alternate ones ±`wallStagger` along the face. Partners share a height and a line, so the up tips meet about 9 cm apart at the tile centre.
  - **States and sizing.** Reach comes from `spikeVisual(state, intoMs, wallReach)`, measured from the slot plate. The slot scales by `wallFrameRect(look.spike)` ÷ the kit's, so the panel still tunes the band, radius, stagger and reach live.
  - **Heat and rumble.** Only the rim heats (`slotHeat` 1.6, `EMBER` → `FIRE_HOT`). It uses the floor plate's per-instance `spikeHeat` shader, now a shared `heated(material, key, mask)`, under cache key `spike-wall-heat`, warmed in the prototype. The rumble runs along and up the face, never off the wall, and stops under reduced motion.
  - **Dust.** The new `fx.wallSpikeDust(at, axis, atMs)` drops `dustCount` motes, alternating between the two slots. They start 0.1 m above the top cone and 6 cm in from the face, spread ±`wallDustSpread` along it, and drift into the corridor under gravity. Those numbers come from the prototype's code, not the preset JSON, so they are new `look.fx.wallDust*` keys. `main.ts` wires it through the view's new `wallDust` option. `floorSpikeDust` now shares a `spikeMote` helper, with the same RNG order. `FX_CAPACITY.normal` stays at 160, enough for 8 spikes' dust at once.
  - **Captures** (`CAPTURE=1`, `spike-captures.spec.ts`), in `docs/art/m2/`:
    - `14-wall-ns-corridor-1-off` to `-6-retract`: level 2's (35,6), axis `ew`, from (35,7). The two sets meet tip to tip in plain view.
    - `14-wall-ew-corridor-*`: level 3's (4,5), axis `ns`, from (3,5). The near (south) set is hidden behind the wall nearest the camera, as map ticket 07 found, but the far slot's hot rim and cones read.
    - The human's sign-off covers both.
  - **Expectations changed on purpose.**
    - `spikes-view.test.ts`: the greybox wall tests are replaced by slot and cone tests (placement, facing, stagger, extension, live sizing, rim heat, rumble and dust). The program-key floor goes from > 2 to > 3.
    - `fx.test.ts`: new wall dust tests.
    - `wall-spikes-kill.spec.ts`: one comment now says slot frames.
  - **Not done:** deleting `prototype/spike-in-3d`. The agent's permission classifier refused `git branch -D`, so the merger or the human must delete it.
  - **Results** after merging `main`: unit 622 passed; e2e 64 passed, 8 skipped; `pnpm assets:test` passes.
- 2026-12-12: Merged into `main` (7cb00a3). On `main`: `pnpm check` (622 unit tests), `pnpm test:e2e` (64/72 passed, 8 skipped; 2 `death-fx` specs failed under load, likely a Vite reload from a concurrent `pnpm assets:test`, and passed in isolation) and `pnpm assets:test` pass. `prototype/spike-in-3d` no longer exists.
- 2026-12-12: Human sign-off given by the user on the wall spike look (`docs/art/m2/14-*`). The user deleted `prototype/spike-in-3d` (a294069) locally. Resolved.
