# How do the Player, Title and Win screens look in 3D?

Type: prototype
Status: resolved
Blocked by:

## Question

The shell's behaviour is at v2 parity (see the map's Notes). Its look isn't settled. v2 draws a lit temple backdrop with the DOOM MAZE logotype and a "Pip's Temple Adventure" subtitle on the Title, and on Win the hero's victory pose (`pip-win.png`) on a stone plinth, with slowly turning gold rays behind, a headline and "TAP TO CONTINUE".

Build a cheap prototype for the human to react to, covering the Player, Title and Win screens. It should answer:

- **3D stage or DOM card?** Pip, lit on a 3D plinth (its own small scene through the existing renderer and post chain), or DOM screens over a static backdrop. A 3D stage must respect the light rules: the rig guard holds the light count and `renderer.info.programs.length` at their post-boot baseline, so a stage either shares the play rig or is accounted for in that baseline.
- **Pip's victory pose**: a new `win` clip, which changes Pip's export clips and goes through `pnpm assets:test`, or a held pose from an existing clip?
- **Rays and glow**: they are gold, which the palette reserves for pickups. Treat them as pickup glow, or amend the reservation explicitly.
- **Hand-offs**: how the screens chain through M1's iris (Title → level → Win → next level), and where `prefers-reduced-motion` applies.
- **The Player screen**: name entry and the player list, in the HUD's fonts (Black Ops One display, Pixelify Sans body) and palette custom properties.

The human tunes and decides. Record the decisions and any preset as the answer, and link the prototype as an asset.

## Answer

Decided with the human (prototype, 2026-12-19), judged on three shells run end to end on real Metal: Player → Title → level → Win → final Win → Title. **The shell is variant C, the chamber: there is no separate stage.** The Player and Title screens sit over level 0's live chamber, and the Win plays out where Pip stands.

- **3D stage or DOM card: neither. The live chamber is the stage (variant C).**
  - **Player and Title**: DOM over level 0 as it plays. The camera holds a high crane shot that drifts sideways, with Pip right of centre. The text sits in a left-hand column on an `INK` scrim (`color-mix`, no literals). Level 0 has no hazards or mummies, so the live chamber is safe. Grid input is blocked while a shell screen is up, and so is typing in the name field. The HUD hides.
  - **Title → level**: on Enter the text fades and the camera cranes down into the chase camera over `craneMs`, then input unlocks. There's no iris.
  - **Win**: the chest opens, and after M2's `chestDelayMs` the Win holds `leaving` _before_ the iris closes. The hazard clock is already stopped there, so flames, blades, spikes and mummies freeze. Sim time runs on, so Pip's clips play. Pip turns to camera (facing south) and poses. The camera pushes in from the chase pose over `pushMs` to a **steep, near-overhead** framing, because a lower push is blocked by the 2.2 m corridor walls (seen at a dead-end chest). The rays sit behind Pip, and the headline sits in a lower third on a scrim. Any key (after v2's 200 ms) and the iris closes on the chest, as in M2; the next level builds.
  - **Final Win → Title**: any key, and the iris closes. The run restarts with fresh seeds at level 0 and the iris opens on it, with the Title over the live chamber. M2's end card is retired.
  - Measured cost: none. Programs held at 33 and lights at 9, with no rig-guard violations, in every variant. The rays billboard (`MeshBasicMaterial`, additive) compiles in the boot precompile, so the production rays must be in the scene for that compile too.
- **Pip's victory pose: a new `win` clip, both arms up with a hop.** The prototype's stand-in is bone offsets over `idle`: both arms raised 1.9 rad from the A-pose (a V, not hands on the hat), tipped forward 0.2, head up 0.25, and a hop of 0.12 m every 900 ms. It eases in over 250 ms. "One arm up" and "idle only" were rejected. The real clip goes in `build_pip.py`, and Pip's export becomes `clips=("idle", "walk", "win")`. That touches `lib/gltf.py`'s character contract, `tests/unit/pip-glb.test.ts` and `pnpm assets:test`. It's HITL art work in the spec.
- **Rays and glow: v2's.** Gold rays on every Win, and **fire rays on the final Win**. Both are an explicit amendment to the colour reservations, which the spec records in `palette.json`'s `$comment` and CLAUDE.md's Art direction:
  - gold rays count as pickup glow (the treasure);
  - the final Win's fire rays are a new, named exception to "fire for hazards and telegraphs only".
    The rays are additive, spin once every 40 s, and have a glow core above the bloom line. "Gold always", "cream" and "off" were rejected.
- **Motion: full by default; reduced motion as prototyped.** Under `prefers-reduced-motion`, the crane and push-in cut, the iris is 0 ms (as in M2), the rays don't spin, the drift and hop stop, and the prompt doesn't pulse. The pose snaps.
- **The Player screen: as prototyped, in the HUD's look.** "DOOM MAZE" in Black Ops One `SAND` over "PIP'S TEMPLE ADVENTURE", above a panel on an `INK` scrim. "SELECT PLAYER" lists `NAME  N GOLD` rows plus "+ NEW PLAYER" (↑/↓ or W/S, Enter or Space). Name entry has "ENTER YOUR NAME", a 16-character field, "PRESS ENTER TO BEGIN", "Enter a name" or "Name already taken" (case-insensitive) in `FIRE_HOT`, and Esc back to the list. With no saved players it opens straight on name entry. A new player starts with 10 gold. The Title shows "PIP", v2's bio, `Name · N GOLD` and a pulsing "ENTER TO DESCEND".

Preset (`look.shell`, unchanged from the prototype's defaults; the prototype's A- and B-only values are dropped):

```json
{
  "title": {
    "titleUp": 16,
    "titleBack": 10,
    "titleSide": 5,
    "titleDrift": 3,
    "titleDriftS": 24,
    "craneMs": 900
  },
  "win": { "pushBack": 2.4, "pushUp": 7.5, "pushLookY": 0.8, "pushMs": 700 },
  "pose": {
    "armRaise": 1.9,
    "armSplay": 0.2,
    "headUp": 0.25,
    "hopH": 0.12,
    "hopMs": 900,
    "easeInMs": 250
  },
  "_note": "easeInMs, centreLift (m above the floor) and behindPip (m north of Pip) are constants in the prototype code, not panel values; crane and push use an ease-out cubic",
  "rays": {
    "raySize": 5.5,
    "rayGain": 0.55,
    "raySpinS": 40,
    "glowGain": 2.4,
    "centreLift": 0.9,
    "behindPip": 0.6
  }
}
```

The rejected variants: **A, the set** (a kit-built hall, Pip on a plinth, iris hand-offs on and off it) and **B, the card** (DOM on `INK`, a pre-rendered still, CSS rays). Both are on the prototype branch.

### For the spec

- **The state machine needs shell states.** The prototype bent M2's machine with director holds (`holdBeforeClose`, plus input blocking). The spec should model the Player and Title as states over a live level 0, and the Win as a state between `leaving`'s chest delay and the iris close, rather than as holds.
- **The crane should interpolate its target as well as its position.** The prototype snaps the look target from the title framing to Pip. The push-in already interpolates both.
- **The final Win's beat and copy are still fog.** "THE TEMPLE IS YOURS / Every chamber cleared" was placeholder copy. See [How does the run end?](08-run-ending.md).

### Back onto other tickets

- **[When do seven mummy clones load?](07-mummy-load.md)**: under C, level 0 is live behind the Player screen and Title, so the chamber kit, Pip, the hazards and level 0's own views must be loaded and compiled before the Player screen shows. No mummy is needed before level 4, so the 7 skinned clones could load during the Player and Title screens while level 0 plays behind them. Their programs must not compile mid-play: the rig guard arms on the first composed frame.

## Comments

- 2026-12-19, prototype built: branch `prototype/shell-look` (commit `b47e6ed`), `src/prototype-shell/`. Run `pnpm dev` on that branch and open `http://localhost:5180/?shell=A&last=1` (`B`, `C` for the other shells; `?last=1` puts the final Win after level 1). Keys: `1` shell, `2` rays, `3` pose (Shift back), `N` skip a level, `M` reduced motion; tunables in the dev panel's "shell (prototype)". Every variant runs Player → Title → level → Win → final Win → Title with programs at 33, lights at 9 and no rig-guard violations. Waiting on the human's verdict.
