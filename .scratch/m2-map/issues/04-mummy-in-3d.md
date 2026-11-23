# What is the mummy in 3D?

Type: grilling
Status: open
Blocked by: 03

## Question

The mummy is the second rigged character. It goes through the skinned pipeline ([How does a rigged, animated character get from Blender 5.2 to three r187 via glTF?](../../3d-slice/issues/04-character-pipeline.md)) and is built like Pip: agents work in bpy against the character contract in two passes, and the human reviews. In v2 it was a 4-frame sprite with `walk` and `chase` animations and eyes that light up on alert. Decide:

- **Silhouette and size:** how it reads against Pip and the sandstone at the 65° pitch. Height and footprint must agree with the body capsule chosen in [What kills: mummy meets hero by tile or by contact?](03-mummy-kill-rule.md).
- **Clips:** the exact `export_clips` list. Candidates: `idle`, `walk` (400 ms patrol step), `chase` (300 ms, or `walk` sped up), `alert`, `search`. Which ones are real clips and which are rig-driven poses?
- **Colour:** the curse-teal reservation, with the eyes and wrappings as emissive (no lights, per the lighting budget). How alert and chase change the glow, and whether that crosses the bloom ≥ 2 threshold.
- **State pops:** v2's "!" (alert) and "?" (search) text pops. Should they be a DOM overlay projected from world space (like the HUD layer) or in-world sprites, and how do they behave off-screen?
- **Facing and turning:** the mummy turns to face its step direction. Does it snap or turn smoothly within the step time?
- **Material slots:** palette keys for the mummy. Does it need a reserved `MUMMY_*` block, as Pip got `HERO_*`?
