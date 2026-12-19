# 05: Eyes normalised by count

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** When several mummies' eyes are above the bloom line, scale them down by √n so a crowd doesn't flood the bloom. See the spec's _The mummy pack_ (eyes).

- After each slot's `eyeGlow` (before the crumble factor), count the live mummies above `bloomLine`; when n > 1, draw each at `bloomLine + (glow − bloomLine) / n^normPower`.
- `look/mummy.ts` gains `bloomLine` 2 and `normPower` 0.5; `tests/unit/look.test.ts:73-110` follows.
- Unit tests: n = 1 is M2's exact output; n = 2 and 4 at chase; mixed patrol and chase; a crumbling mummy excluded.
- Delete `prototype/several-mummies` and its worktree once this merges.

**Blocked by:** 01, 03

**Status:** ready-for-agent

- [ ] The normalisation and its unit tests
- [ ] The prototype branch and worktree deleted
- [ ] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: a real crowd reads

## Comments
