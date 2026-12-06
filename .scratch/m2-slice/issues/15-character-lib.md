# 15: Shared character lib and render_character

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Factor Pip's bpy helpers into a shared library and generalise the review renders, ready for the mummy. See the spec's _Render → Mummy (Shared character library)_.

- Move `reset_scene`, `material`, `box`, `cylinder`, `blob`, rigid weighting and `action` into `blender/scripts/lib/character.py`. `build_pip.py` imports them.
- `render_pip.py` becomes `render_character.py <name>`, with a pair shot (a second character one tile north, from the game camera).
- Update `test_render_pip.py` (its name and its import), `package.json`'s `assets:test` and `assets:render`, and CLAUDE.md's lines.

**Blocked by:** –

**Status:** ready-for-agent

- [ ] `pip.glb` rebuilds byte-identical, and `pip-glb.test.ts` stays green
- [ ] `pnpm assets:render pip` renders the turnaround, the walk strip, the game-camera shot and the pair shot
- [ ] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass

## Comments
