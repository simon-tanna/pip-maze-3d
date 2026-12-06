# 15: Shared character lib and render_character

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Factor Pip's bpy helpers into a shared library and generalise the review renders, ready for the mummy. See the spec's _Render → Mummy (Shared character library)_.

- Move `reset_scene`, `material`, `box`, `cylinder`, `blob`, rigid weighting and `action` into `blender/scripts/lib/character.py`. `build_pip.py` imports them.
- `render_pip.py` becomes `render_character.py <name>`, with a pair shot (a second character one tile north, from the game camera).
- Update `test_render_pip.py` (its name and its import), `package.json`'s `assets:test` and `assets:render`, and CLAUDE.md's lines.

**Blocked by:** –

**Status:** resolved

- [x] `pip.glb` rebuilds byte-identical, and `pip-glb.test.ts` stays green
- [x] `pnpm assets:render pip` renders the turnaround, the walk strip, the game-camera shot and the pair shot
- [x] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass

## Comments

- 2026-12-06 (agent): done on `ticket/15-character-lib`. `blender/scripts/lib/character.py` now holds `reset_scene` (also clears the material cache), `material`, `about`, `rigid` (the rigid weighting, was `_object`), `box`/`cylinder`/`blob`, `mirrored`/`span`, `join`, `build_armature(name, bones)`, `skin`, `rest_pose`, `action`; `build_pip.py` keeps only Pip's shape, bones and clips. `render_pip.py` → `render_character.py` (`pnpm assets:render <name> [out_dir] [prefix] [--pair <partner>]`, defaults `docs/art/m2`, prefix `<name>`, partner `pip`): the partner is built first and stashed to a temp library .blend (each build resets the scene), then appended into the game-camera frame at the origin with the named character one tile (`lib.kit.TILE_SIZE`) north, so for the mummy it is the mummy north of Pip as map ticket 04 asks. `test_render_pip.py` → `test_render_character.py` (also checks the pair shot: both in frame, the character north); `test_export_all.py` imports `reset_scene` from `lib.character`; package.json and CLAUDE.md follow. **Byte-identical caveat:** the Pip build was already not byte-deterministic run to run before this change (two builds of unchanged main differ: the `WEIGHTED_NORMAL` normals carry ~1e-4 noise on a few vertices, which reorders the exporter's indices). Verified instead that the refactored build matches the committed `pip.glb` with identical glTF JSON and an identical triangle soup (positions, joints, weights, UVs exact; normals within 4e-4, the same noise as main vs main). The committed `pip.glb` is left untouched. Renders were not committed (ticket 16 commits its own pair shot). Also ran Prettier on two `.scratch/m2-map` issues that failed `format:check` on main. **E2e:** `pnpm check` (432 unit) and `pnpm assets:test` pass. The full `DEV_PORT=5215 pnpm test:e2e` ran 49 passed, 5 skipped, 5 failed (render-foundation tone mapping / DPR / light rig, vines instancing / rig-guard), with the machine at a load average of about 50 from parallel agents. The failures were timeouts and SwiftShader `GPU stall due to ReadPixels` console noise, and they moved between reruns (5, then 3, then 1 failing serially). This branch changes no `src/` or `tests/` file, so the merger should re-run e2e on a quiet machine to confirm.
- 2026-12-06: Resolved. Merged into `main` (e8af4b2). On `main`: `pnpm check` (432 unit tests), `pnpm assets:test` and `pnpm test:e2e` (55/57 passed, 5 skipped; `blades-kill` "walking into the blade as its head comes down" and `flame-look` "the look follows the rule" failed under load and pass in isolation with `--workers=1`: load flakes) pass. `pnpm lint` on the primary checkout also lints the gitignored `.vercel/output` build (1537 errors); with `.vercel/**` ignored it is clean.
