# 13: Win rays

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Gold rays and glow behind Pip on every Win, fire on the Final Win, with no new programs. See the spec's _Win and Final Win_ (rays).

- `src/render/win-rays.ts`: two camera-facing billboards from JS-filled `DataTexture`s, tinted by material colour (`GOLD`/`FIRE`) times their gains; additive, `depthWrite: false`, `renderOrder` 2.
- Size, fade and spin from `look.shell`; none under reduced motion.
- A separate zero-scale prototype warmed with `warmOnce`; the real meshes never pass through it. Unit tests as the spec lists them.
- Orient the rays in `sync` right after the shell camera. `__game.winRays` and its CLAUDE.md line.
- E2e: the rays visible, gold and then fire; programs at baseline and no rig-guard violation after a Final Win and a new run.

**Blocked by:** 09

**Status:** ready-for-human (agent-complete; awaiting the human sign-off)

- [x] The rays and glow, with their tests
- [x] Programs at baseline through every Win
- [x] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the rays against the prototype

## Comments

- 2026-12-19 (agent): done on `ticket/13-win-rays`. **View:** `src/render/win-rays.ts`, `createWinRays()` → `{ group, show(final, atMs), hide(), visible, tint, update(frame) }`. Two `PlaneGeometry(1, 1)` billboards (`win_rays_rays`, `win_rays_glow`) sharing one geometry, each with a `MeshBasicMaterial` (additive, `transparent`, `depthWrite: false`, `renderOrder` 2). Maps are JS-filled `DataTexture`s, white to black: `raysTexture()` (512², 14 wedges of `2π / 14 / 2.6`, full inside r 20 falling linearly to none at 256, wedge edges antialiased over a pixel) and `glowTexture()` (256², full → `SHADOW`'s sRGB luminance at 0.35 → none). **Call made:** both are tagged `SRGBColorSpace`, so the falloff decodes as the prototype's canvas gradients did (the map's colour space isn't in three's program key, so no extra program). Colour is the material's: `color('GOLD')`, or `color('FIRE')` on the Final Win, × `rayGain`/`glowGain` × the fade. A zero-scale prototype (`win_rays_prototype`) shares both materials and the geometry and goes through `warmOnce`; the real meshes are hidden until a Win and never do. `update` shows the rays on entering `win` (reading `director.final` then) and keeps them through `closing` (the iris closes over them, as in the prototype's `next`), hiding them on any other state. **Call made:** they stay up through `closing` rather than popping out when the iris starts; the spec's "hide as the iris closes" read as "gone once it has closed". Position `(hero.x, centreLift, hero.z − behindPip)`, the camera's quaternion, then the rays (only) turn about the view axis once per `raySpinS`. Fade and spin run on sim time from the moment they show; under reduced motion neither runs (full colour at once, no turn). Size, gains and offsets are read from `look.shell` every frame. **main.ts:** `createWinRays()` added to the scene next to the shell camera, `winRays.update(...)` right after `shellCamera.update` in `sync`, and `__game.winRays`. CLAUDE.md's Dev tooling gains the `winRays` line. **Unit tests** (`win-rays.test.ts`, 9): the prototype warmed at creation (scale 0, both meshes never culled); after a simulated warm draw the prototype hides and the real meshes show on `show()` at full scale (and are culled normally); the real meshes share the prototype's materials and geometry, additive, `depthWrite` off, `renderOrder` 2; shown in `win`/`closing` only; gold × gains on a Win, fire on the Final Win, at the spec's position; the fade at 0, half and full and a quarter spin at `raySpinS / 4` (the glow doesn't spin); reduced motion (full colour at once, facing the camera, no spin); the rays map (14 lit runs on a ring, the falloff) and the glow map (centre, `SHADOW`'s luminance at 0.35, rim). **E2e:** new `win-rays.spec.ts` (shell off, pinned `?last=1`, `hazardsOff`): level 0's Win shows the rays on screen behind Pip, `GOLD`; hidden on level 1; the Final Win shows them `FIRE`; a key starts a new run with the rays hidden; programs at the post-boot baseline and no rig-guard violation at every step. **Expectations changed on purpose:** none. **Results:** `pnpm check` 863 passed / 2 skipped (one earlier run timed out `blade.test.ts`'s capsule test at load average 10.7, the known flake; it passes alone and on the re-run). `pnpm test:e2e` through the lock (`DEV_PORT=5213`, load 13.2 at start): 75 passed / 2 failed / 11 skipped; both failures were the known load flakes (`pickups-hud.spec.ts` "the pop scale stays 1…" and `render-foundation.spec.ts` "the light rig never changes after boot…"), and both pass alone with `--workers=1` (11/11). No `gpu` spec or `realtime.ts` touched, so no real-GPU pass. **For the human:** compare the rays against `prototype/shell-look` (`?shell=C&rays=v2`) on a Win and the Final Win.

