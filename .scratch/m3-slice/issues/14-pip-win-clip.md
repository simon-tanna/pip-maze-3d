# 14: Pip's win clip

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** A new `win` action for Pip: both arms up in a V and a hop, frame 0 holdable. See the spec's _Pip's `win` clip_.

- Author `win` in `build_pip.py` to the spec's pose, about 900 ms, a whole number of frames; frame 0 is arms up with the feet down.
- `export_glb(..., clips=("idle", "walk", "win"))`; update `tests/unit/pip-glb.test.ts`'s clip list; the rest of Pip's contract is unchanged.
- `pnpm assets:test` and `pnpm assets:render pip` (a new `win` strip) pass; re-export `pip.glb`.
- Request the human sign-off as soon as the other boxes are ticked: ticket 15 waits on it.

**Blocked by:** –

**Status:** ready-for-agent

- [ ] The clip, exported, with the GLB test updated
- [ ] `pnpm assets:test`, `pnpm check` and `pnpm test:e2e` pass
- [ ] Look-dev renders in `docs/art/m3/`
- [ ] Human sign-off: the clip

## Comments
