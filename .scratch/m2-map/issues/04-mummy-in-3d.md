# What is the mummy in 3D?

Type: grilling
Status: resolved
Blocked by: 03

## Question

The mummy is the second rigged character. It goes through the skinned pipeline ([How does a rigged, animated character get from Blender 5.2 to three r187 via glTF?](../../3d-slice/issues/04-character-pipeline.md)) and is built like Pip: agents work in bpy against the character contract in two passes, and the human reviews. In v2 it was a 4-frame sprite with `walk` and `chase` animations and eyes that light up on alert. Decide:

- **Silhouette and size:** how it reads against Pip and the sandstone at the 65° pitch. Height and footprint must agree with the body capsule chosen in [What kills: mummy meets hero by tile or by contact?](03-mummy-kill-rule.md): the mummy shares `BODY_CAPSULE` (r 0.4, h 1.5), so it should read about 0.8 m across. Its height is free for the art, because contact reads only the radius.
- **Clips:** the exact `export_clips` list. Candidates: `idle`, `walk` (400 ms patrol step), `chase` (300 ms, or `walk` sped up), `alert`, `search`. Which ones are real clips and which are rig-driven poses?
- **Colour:** the curse-teal reservation, with the eyes and wrappings as emissive (no lights, per the lighting budget). How alert and chase change the glow, and whether that crosses the bloom ≥ 2 threshold.
- **State pops:** v2's "!" (alert) and "?" (search) text pops. Should they be a DOM overlay projected from world space (like the HUD layer) or in-world sprites, and how do they behave off-screen?
- **Facing and turning:** the mummy turns to face its step direction. Does it snap or turn smoothly within the step time?
- **Material slots:** palette keys for the mummy. Does it need a reserved `MUMMY_*` block, as Pip got `HERO_*`?

## Answer

Every recommendation was accepted (human, two grilling rounds). Rules don't change: this is all presentation. The shape of the look is settled here. Its numbers (every "about" and "lean" below) were starting values that [Mummy look prototype](10-mummy-look-prototype.md) tuned. No ADR (each choice can be reversed).

**Amended after the prototype (ticket 10, human).** The tuned numbers replace the starting values below, and the prototype forced four shape changes: the head lifts instead of dropping, the figure is 2.1 m, the body follows the human's concept references (lean, ribbed, a gaping jaw, clawed hands, spiral wraps), and the skeleton grows to 17 bones so elbows and knees bend. The full preset, which becomes the starting `look/mummy.ts`, is in ticket 10's answer. The glossary gained **Patrol, Alert, Chase, Search, Return** and **Crumble**.

### Body

- **Silhouette:** **2.1 m** tall (prototype; the lean was 1.8), so it looms over Pip's 1.5 m. A lean figure, not a block: the spine hunches forward **18°**, but the **head lifts (−23°)**. With the head dropped on top of the hunch, a mummy facing the camera turns its face away from the 65° pitch and the eyes don't show. The arms reach forward with the **elbows bent** out and down (the concept's pose, not v2's straight arms). The body is 0.38 m across the chest, inside `BODY_CAPSULE` (r 0.4, 0.8 m across), and the hand tips land **0.54 m** ahead of its centre, so the arms touch Pip on screen when the contact kill fires, never ahead of it.
- **Body and head (from the concept references):** a torso narrow at the waist and wider at the ribcage, with 2 dark rib bands across the chest; a long oval skull with a brow ridge, deep `INK` sockets with the eyes sunk in them, and a jaw hanging open (0.09 m) over an `INK` mouth; tapered limbs with round elbows and knees; clawed hands (four fingers curled about 37°); feet. Proportions as fractions of height: thigh 0.245, shin 0.235, torso 0.31, neck 0.05, skull vertical radius 0.075, upper arm 0.17, forearm 0.15, hand 0.055.
- **Bandages:** geometry, not a baked texture: **5 wraps per limb segment**, about 0.075 m wide, spiralling (about 16° tilt) and alternating `LINEN` and `LINEN_DARK`, as separate rigid parts over a `LINEN` body. Plus **one trailing loose strip** off the hip, 0.86 m long and curling at the tip, that the clips swing (about 45°) as secondary motion. The fidelity pass may add greyscale normal detail only.
- **Palette:** no `MUMMY_*` block. Slots are named after existing keys: `LINEN`, `LINEN_DARK`, `CURSE`, `CURSE_DARK`, `INK` (eye sockets), `BONE` (optional knuckles or skull). Add a `MUMMY_*` key only if the fidelity pass finds a colour that's missing.
- **Shading:** an `INK` blob shadow like Pip's, casts into the key light's shadow map (the cost is measured in [What frame-time budget do spikes and a mummy need, and which headroom option pays for it?](05-frame-budget.md)), and a fresnel rim tinted **`CURSE_DARK`** (not Pip's `CREAM`), below bloom.

### Rig and clips

- **Builder:** `blender/scripts/build_mummy.py` → `public/models/characters/mummy.glb`, exported with `profile="skinned", clips=("idle","walk","chase","alert","search")`. Pip's primitive and rig helpers (`reset_scene`, `material`, `box`, `cylinder`, `blob`, rigid weighting, `action`) move into a shared `lib/character.py`. Pip's contract is unchanged, and `pip-glb.test.ts` stays green.
- **Skeleton:** **17** `snake_case` bones, rigidly weighted (one influence per vertex): `root, hips, spine, chest, head, arm_L, forearm_L, hand_L, arm_R, forearm_R, hand_R, leg_L, shin_L, foot_L, leg_R, shin_R, foot_R`. That's Pip's layout without `hat`, plus `chest`, so the hunch, the lunge and the rear-up bend at the upper back, plus `forearm` and `shin` (human, after the prototype), so elbows bend to hold the hands at reach and knees bend to keep the feet planted through the bob and the stride. The prototype solved both with IK; the clips author the same poses.
- **Clips (all real):**
  - `walk`: a stiff, dragging shamble, used for patrol and return.
  - `chase`: a distinct lunging gait with the arms raised (not `walk` sped up), so the pose reads the state before the eyes do.
  - `alert`: a one-shot rear-up authored to exactly **350 ms** (replaces v2's 90 ms hop).
  - `search`: a looping head swivel through the 1.2 s.
  - `idle`: for standing beats outside search.
- **Gait sync:** `walk` and `chase` clip time comes from the step progress that `mummy-ai` exposes (the same from/to/progress that contact uses), not a free-running clock. Each tile is a step of motion and then a planted "drag" beat, so the feet stay planted through v2's 200 ms (patrol) and 150 ms (chase) stands between steps. No crossfade to idle in those gaps.
- **Facing:** render-only, shortest arc, like Pip's, but slower: `look.mummy.turnMs` about **150** (Pip's is 60). On alert it turns to **face the hero** during the rear-up, before the first chase step. The simulation's facing stays the step direction.

### State readout

- **Eye glow:** the eyes are the only emissive (`CURSE`). Patrol and return: lit, **1.85**, just under the bloom line of 2 (the lean was a dim 0.8; v2's eyes are ink here). Alert: ramps to **4.3** at 44% of the 350 ms. Chase: held at **5.35**, blooming, above the alert peak, so alert reads as a ramp into chase rather than a spike above it. Search: fades back to patrol over the 1.2 s. All values go in a new `look/mummy.ts`.
- **"!" and "?" pops:** a DOM overlay positioned through the HUD's injected `project()` (the pickup fly-to-HUD precedent), following the mummy's projected head each frame through v2's 600 ms rise and fade (Cubic-out). Not depth-tested: they **show through walls**, which is the player's warning when a wall hides the mummy. Off-screen pops aren't shown in-world. Instead, an aware (alert / chase / search) off-screen mummy gets an edge marker, the pop's mark plus a chevron pinned to the canvas edge (amended by [Does the player see a mummy before it sees them?](08-mummy-readability.md)).

### Death and arrival

- **Crumble:** one procedural death for every hazard, 300 ms (v2 parity): it sinks and squashes to 40% height, the eyes go out, and a `LINEN`/`BONE` dust puff goes up through the existing FX. No death clip. It's timed from the simulation's kill time, like Pip's death, so it pauses and replays. Per-hazard deaths are later polish.
- **First appearance (level 4):** no intro beat, no pan, no card (v2 parity). The lit teal eyes and the patrol are the introduction.

### Review

`render_pip.py` becomes `render_character.py <name>` (turnaround, walk strip, game-camera shot), plus a new **pair shot** with the mummy one tile north of Pip from the game camera. `test_render_pip.py` follows, and `pnpm assets:render` takes the name. The human reviews both passes (v1 blockout, then fidelity) on the pair shot first.
