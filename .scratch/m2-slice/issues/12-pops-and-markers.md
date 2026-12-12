# 12: Mummy pops and edge markers

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** DOM "!"/"?" pops over the mummy, and edge markers for aware off-screen mummies. See the spec's _HUD and overlays_ and map ticket 08.

- `main.ts` injects `projectPoint` (NDC + `behind`), `canvasRect()`, the mummy head and eye accessor, and the pop and edge tunables. Colours come from `--curse` and `--ink`. `src/ui` stays free of three.js and `@render`.
- A pure `edgePlacement(ndc, behind, rect, inset)` in `src/ui`.
- Pops: 34 px, a 28 px rise over 600 ms Cubic-out, `popLift` 0.25 m. Markers: `edgeInset` 34, `edgeSize` 34, for aware mummies only. Reduced motion: a fade with no rise, and static markers.

**Blocked by:** 11

**Status:** resolved

- [x] Unit tests: `edgePlacement`, including the behind-camera flip; the marker rule (aware and off-screen → marker; patrol → none; hand-over in frame); pop timing, with reduced motion
- [x] The layering test passes (no three.js or `@render` in `src/ui`)
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-12 (agent): done on `ticket/12-pops-and-markers` (reset onto `ticket/11-capsule-mummy` while 11 was being merged, then merged `main`). **UI** (`src/ui/mummy-marks.ts` + `.css`, no three.js or `@render`): pure `edgePlacement(ndc, behind, rect, inset)` (in frame → viewport CSS px; else the point `inset` px inside the canvas edge on the ray from the centre, plus the ray's angle; a behind point's NDC is negated first and is never in frame; one dead behind the centre pins to the bottom edge), `mummyMarker(mummy, eyes)` (the rule: live, aware (alert/chase → "!", search → "?") and eyes off the canvas) and `popFrame(ms, timing, reduced)` (rise `popRise`·cubicOut, opacity 1 − cubicOut, as v2's 600 ms tween; reduced motion: same fade, no rise). `createMummyMarks` draws them: a pop on each `mummyState` alert/search (a new one replaces that mummy's last), re-projected every frame at the crown + `popLift`, hidden while its anchor is off the canvas; one marker element per mummy with the mark and an SVG chevron rotated onto the ray. Markers never animate, so reduced motion changes nothing for them. Display font, `--curse` fill, 5 px `--ink` stroke (`paint-order: stroke fill`).
  - **Wiring** (`main.ts`): `createPointProjector(camera)` → `{ ndcX, ndcY, behind }` (behind = camera-space z ≥ 0; it refreshes the camera's world matrix first, since the rig's `lookAt` doesn't), `canvasRect()` = the `#game` container's rect, the timing as getters over `look.mummy.pop*` and the new `look.hud.edgeInset`/`edgeSize` (34/34; in `hud`, not `mummy`, so the pinned map-ticket-10 preset in `look.test.ts` stays verbatim), `levels` clears pops on build, `marks.update(timeMs)` runs after the camera and the mummy view in `sync`. `__game.marks` exposed.
  - **View** (`src/render/mummies.ts`, a small additive change): `anchors(index)` → `{ head, eyes }` of a mummy drawn alive this frame (null otherwise). The capsule's crown is `look.mummy.height`, eyes `EYE_DROP` = 0.15 m below (map ticket 08's 1.95 m on 2.1 m). **For ticket 17:** keep `anchors(index)` on the model view and feed it the real head and eye positions.
  - **Tests:** `tests/unit/mummy-marks.test.ts` (11: placement incl. the diagonal and the behind flip, the marker rule incl. patrol/return/dead/hand-over, pop timing incl. reduced motion), plus an anchors test in `mummies-view.test.ts`. E2e `tests/e2e/mummy-marks.spec.ts` on `LEVEL_4`: the alert's "!" pop is in the canvas's upper half and gone after `popMs`; with `look.camera.fov` narrowed to 3° the chasing mummy's "!" marker sits 34 px inside a canvas edge, and with the lens back it hides (hand-over). No existing test expectations changed. **Results** after merging `main`: `pnpm check` 669 unit tests pass (1 skipped); full `test:e2e` through the lock 68 passed, 8 skipped, none failed. The log has two `[rig-guard]` programs 33 → 34 lines, both straight after `post-identity.spec.ts` builds M1's legacy chain (`legacyPost()` compiles one extra program; that spec doesn't check the guard). The pops and markers are DOM-only and add no program; `mummy.spec.ts`'s programs-at-baseline checks still pass.
- 2026-12-12: Resolved. Merged into `main` (c20620c). On `main`: `pnpm check` (680 unit tests) and `pnpm test:e2e` (68/76 passed, 8 skipped) pass.
