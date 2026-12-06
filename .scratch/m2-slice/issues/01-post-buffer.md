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

**Status:** ready-for-agent

- [ ] A test asserts that `composer.readBuffer` is the 4-sample target before each render, with the vignette on and off
- [ ] The `readPixels` comparison is bit-identical (zero tolerance) on SwiftShader and on the `gpu` project, with the vignette on and off
- [ ] The M1 captures are byte-identical
- [ ] The ABBA bench figure and the corrected wording are in `docs/perf/frame-budget.md`. CLAUDE.md is updated
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
