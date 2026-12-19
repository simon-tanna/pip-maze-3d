# 14: Pip's win clip

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** A new `win` action for Pip: both arms up in a V and a hop, frame 0 holdable. See the spec's _Pip's `win` clip_.

- Author `win` in `build_pip.py` to the spec's pose, about 900 ms, a whole number of frames; frame 0 is arms up with the feet down.
- `export_glb(..., clips=("idle", "walk", "win"))`; update `tests/unit/pip-glb.test.ts`'s clip list; the rest of Pip's contract is unchanged.
- `pnpm assets:test` and `pnpm assets:render pip` (a new `win` strip) pass; re-export `pip.glb`.
- Request the human sign-off as soon as the other boxes are ticked: ticket 15 waits on it.

**Blocked by:** –

**Status:** resolved

- [x] The clip, exported, with the GLB test updated
- [x] `pnpm assets:test`, `pnpm check` and `pnpm test:e2e` pass
- [x] Look-dev renders in `docs/art/m3/`
- [x] Human sign-off: the clip

## Comments

- 2026-12-19 (agent): done on `ticket/14-pip-win-clip`. `build_pip.py` authors `win` (`WIN`): 22 frames at Pip's 24 fps (917 ms, the whole-frame count nearest 900 ms). Frame 0 (and 22) is the held pose: both arms raised 1.9 rad out of the A-pose (`arm_L` +z, `arm_R` −z) and splayed 0.2 rad forward (−x), the head up 0.25 rad, the spine leaning back 0.06, and the feet down (root at rest). The cycle runs crouch (3: root squash, hips down, arms dip to 1.75) → takeoff (6: stretch, root up 0.07) → peak (10: root up 0.12, arms at 2.05 from 7, legs swung back a little, toes down) → land (17: squash, arms 1.8) → recover (20) → frame 0. The fists shake (hand y ±0.25) and the hat lags the hop. The prototype's values (`look.shell` armRaise 1.9, armSplay 0.2, headUp 0.25, hopH 0.12, hopMs 900) were the reference, not ported code. `build_pip.CLIPS = ("idle", "walk", "win")` and `export_glb(OUT, profile="skinned", clips=CLIPS)`; bones, parents and slots unchanged. **Tests (red first):** `pip-glb.test.ts`: the clip list is now `idle, walk, win`, plus a `win clip` block: the loop is a whole number of 24 fps frames between 0.85 and 0.95 s; at frame 0 each arm is 1.7–2.1 rad from its rest and points up; at frame 0 the root is at rest (feet down) and the hop's peak is 0.09–0.15 m. `test_skinned_export.py`: Pip's expected clips are `build_pip.CLIPS`, a new Pip-only break (`missing_win`) is refused, and the mummy's `pip_clips_only` uses Pip's three clips. `test_export_all.py`: its `pip.blend` and `runner.blend` fixtures drop `win` first, because they test the default clip list (`CHARACTER_CLIPS`, unchanged: idle, walk). `render_character.py`: the walk strip became `_strip`, driven by `STRIPS = {"walk": "side", "win": "front"}`; a strip renders only if the character has the clip (the mummy has no `win`), `render_all` reports `strips`, and `test_render_character.py` checks Pip's are walk and win and that `t-win.png` is written. CLAUDE.md's Blender conventions name Pip's clips and the win strip. **Expectations changed on purpose:** `pip-glb.test.ts`'s clip list; `test_export_all.py`'s Pip fixtures. **Results:** `pnpm assets:test` (33 export cases, render_character, export_all) passes; `pnpm check` 753 unit tests (2 skipped); e2e through the lock 73 passed, 11 skipped, 2 failed on timeouts under load (`pickups-hud.spec.ts` "the pop scale stays 1": context teardown, the known flake; `render-foundation.spec.ts` "the light rig never changes after boot": a `page.evaluate` frame wait timed out), both passing alone with `--workers=1` (11/11 for the two files). **For the human sign-off:** `docs/art/m3/14-pip-win.png` (the strip from the front, every other frame, 0 → 20; its first tile is the frame reduced motion holds), with the rest of the set for comparison (`14-pip-front.png`, `-three-quarter`, `-side`, `-back`, `-walk`, `-game`, `-game-zoom`, `-pair`, `-pair-zoom`, all still in the idle rest pose).
- 2026-12-19 (agent): merged `feat/m3` (ticket 06 in, bea67c8) into the branch: `pnpm check` 783 unit tests pass (2 skipped).
- 2026-12-19: Merged into `feat/m3` (883a50e). `pnpm check` (783 unit tests) passes. Still awaiting the human sign-off.
- 2026-12-19 (human): Signed off: "win clip looks good". Resolved; ticket 15 is unblocked on 14 (it still waits on 12).
