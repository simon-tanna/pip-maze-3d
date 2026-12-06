# 01: Single-sample post buffer, pixel-identical

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Take MSAA off the post chain's buffer while the scene keeps it, with the image unchanged. See the spec's _Render → Post chain (frame budget, corrected)_, and map ticket 05 with its correction comment. The scene renders into `renderTarget2` in r187. The map's `renderTarget2.samples = 0` is the wrong target.

- Construct the composer with a single-sample `HalfFloatType` post target. Dispose its clone, and assign a 4-sample scene target to `composer.renderTarget2` and `composer.readBuffer`. Never call `reset()`. Keep the precompile binding `readBuffer`.
- The vignette toggle keeps the pass enabled and forces its `offset` uniform to 0, so the swap count stays even (darkness 0 would brighten the edges).
- Add a `readPixels` comparison spec (old chain against new): fixed frames with a flame, a pickup, a blade and a kit frame, with the default chain and with the vignette off. Run it on SwiftShader, and on the `gpu` project (add it to that project's `testMatch`).
- Regenerate the M1 capture specs (`flame-captures.spec.ts`, `vines-captures.spec.ts`, `CAPTURE=1`) and byte-compare them.
- **On pass:** re-run the ABBA bench and record the real figure in `docs/perf/frame-budget.md`, correcting its `renderTarget2` wording. Update CLAUDE.md's renderer line. Tell the human the new figure.
- **On failure:** if identity can't be reached, close as `wontfix`, record why in `docs/perf/frame-budget.md` and on map ticket 05, and that unblocks 02.

**Blocked by:** –

**Status:** resolved

- [x] A test asserts that `composer.readBuffer` is the 4-sample target before each render, with the vignette on and off
- [x] The `readPixels` comparison is bit-identical (zero tolerance) on SwiftShader and on the `gpu` project, with the vignette on and off
- [ ] The M1 captures are byte-identical
- [x] The ABBA bench figure and the corrected wording are in `docs/perf/frame-budget.md`. CLAUDE.md is updated
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-06 (agent): done on `ticket/01-post-buffer`, except the capture byte-compare (see below). The composer is built on a single-sample `HalfFloatType` post target, its clone disposed, a 4-sample scene target assigned to `renderTarget2`/`readBuffer`, no `reset()`; precompile still binds `readBuffer`. Vignette off keeps the pass at offset 0. **Deviation:** offset 0 alone was not identical (6 pixels off by 1 on SwiftShader, vignette off): interpolated `vUv` isn't exactly on texel centres, so the extra filtered copy shifts a few pixels. The vignette shader is three's `VignetteShader` plus an `offset == 0` branch that copies with `texelFetch`; offset > 0 is verbatim. `post-identity.spec.ts` (kit, coin, key, live flame, blade; vignette on/off; against M1's chain via dev-only `__game.legacyPost` in `src/render/post-legacy.ts`) is zero-diff on SwiftShader and on `gpu` (added to its `testMatch`). `render-foundation.spec.ts` now asserts the scene target is 4× and the post buffer single-sample (it used to read `renderTarget1` as the 4× target), and that `readBuffer` is the scene target before every render, vignette on and off. **Captures not ticked:** the M1 capture specs are not reproducible run to run (two runs of the same build differ in 8 of 9 PNGs, as much as old vs new), so a byte compare can't decide; the one stable frame (`12-flame-1-off`) is byte-identical old vs new. Committed PNGs untouched. ABBA: fenced −1.82 ms (13.75 → 12.05, loaded machine), not the map's −6; recorded in `docs/perf/frame-budget.md` with the corrected wording. Also prettier-fixed two m2-map tickets that failed `format:check` on main. Full e2e (through the lock): 59 passed, 5 skipped (captures, bench), 1 load timeout (`blades-kill`) that passed on rerun; the `gpu` project ran `post-identity` in it.
- 2026-12-06: Resolved. Merged into `main` (ad5e039). On `main`: `pnpm check` (532 unit tests) and `pnpm test:e2e` (62/67, 5 skipped) pass. Load flake: `pickups-hud.spec.ts` reduced-motion pop test hit a context-teardown timeout in the full run and passed 7/7 on a 1-worker rerun. Captures byte-compare waived by the orchestrator: M1 captures are not run-to-run deterministic; readPixels identity (SwiftShader + Metal) is the gate. Human may reopen.
