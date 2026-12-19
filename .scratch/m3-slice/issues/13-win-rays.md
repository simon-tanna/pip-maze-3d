# 13: Win rays

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Gold rays and glow behind Pip on every Win, fire on the Final Win, with no new programs. See the spec's _Win and Final Win_ (rays).

- `src/render/win-rays.ts`: two camera-facing billboards from JS-filled `DataTexture`s, tinted by material colour (`GOLD`/`FIRE`) times their gains; additive, `depthWrite: false`, `renderOrder` 2.
- Size, fade and spin from `look.shell`; none under reduced motion.
- A separate zero-scale prototype warmed with `warmOnce`; the real meshes never pass through it. Unit tests as the spec lists them.
- Orient the rays in `sync` right after the shell camera. `__game.winRays` and its CLAUDE.md line.
- E2e: the rays visible, gold and then fire; programs at baseline and no rig-guard violation after a Final Win and a new run.

**Blocked by:** 09

**Status:** ready-for-agent

- [ ] The rays and glow, with their tests
- [ ] Programs at baseline through every Win
- [ ] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the rays against the prototype

## Comments
