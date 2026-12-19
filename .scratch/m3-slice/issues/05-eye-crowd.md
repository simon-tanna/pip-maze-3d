# 05: Eyes normalised by count

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** When several mummies' eyes are above the bloom line, scale them down by √n so a crowd doesn't flood the bloom. See the spec's _The mummy pack_ (eyes).

- After each slot's `eyeGlow` (before the crumble factor), count the live mummies above `bloomLine`; when n > 1, draw each at `bloomLine + (glow − bloomLine) / n^normPower`.
- `look/mummy.ts` gains `bloomLine` 2 and `normPower` 0.5; `tests/unit/look.test.ts:73-110` follows.
- Unit tests: n = 1 is M2's exact output; n = 2 and 4 at chase; mixed patrol and chase; a crumbling mummy excluded.
- Delete `prototype/several-mummies` and its worktree once this merges.

**Blocked by:** 01, 03

**Status:** ready-for-human (agent-complete; awaiting the human sign-off)

- [x] The normalisation and its unit tests
- [x] The prototype branch and worktree deleted
- [x] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: a real crowd reads

## Comments

- 2026-12-19 (agent): done on `ticket/05-eye-crowd`. `look.mummy` gains `bloomLine` 2 and `normPower` 0.5 (panel ranges the prototype's: [0, 4] and [0, 1.5]); `look.test.ts`'s mummy preset follows. In `src/render/mummies.ts`, `drawSlot` now returns each slot's pre-crumble glow, liveness and crumble share (`EyeDraw`) instead of writing the eyes, and `update` ends with `drawEyes`, which counts the live mummies above `bloomLine` over every slot the level uses (on screen or not), draws each of those at `bloomLine + (glow − bloomLine) / n^normPower` when n > 1, then applies the crumble and writes the `CURSE` emissive and `pose(i).eyeGlow`. Eyes at or under the line and crumbling mummies are untouched. New block in `mummies-view.test.ts` (5 tests: the values; n = 1 is M2's 5.35/1.85 exactly; n = 2 → 4.3688077 and n = 4 → 3.675 at chase; mixed patrol/return/chase; a crumbling chaser neither counts nor is normalised), each checking the pose and the slot's material agree. Its per-slot eye helper finds slot `i` by position under `mummies`, because the mummy model's own meshes are named `mummy`, `mummy_1`, … so `getObjectByName('mummy_1')` finds a mesh inside slot 0. No existing expectation changed. The prototype branch and worktree are left for the orchestrator to delete after the merge (box unticked). Results: `pnpm check` 729 unit tests pass; e2e 72 passed, 11 skipped, 1 failed (`pickups-hud.spec.ts` "under reduced motion › the pop scale stays 1": context teardown timeout, the same load flake ticket 01 saw), which passed alone with `--workers=1`. After merging `feat/m3` (ticket 02 in): `pnpm check` 734 unit tests pass and e2e 75 passed, 11 skipped.
- 2026-12-19: Merged into `feat/m3` (bebefe4). On `feat/m3`: `pnpm check` (734 unit tests) and e2e (75/75, 11 skipped) pass. Awaiting the human sign-off.
- 2026-12-19 (orchestrator): deleted `prototype/several-mummies` (was b680875; its worktree was clean) and its worktree `.claude/worktrees/several-mummies`.
- 2026-12-19 (agent): review fix on `fix/m3-review-01-05`: `look/mummy.ts` cites this ticket and the several-mummies map ticket's eyes variant B (`.scratch/m3-map/issues/03-several-mummies-read.md`) for `bloomLine`/`normPower` instead of the deleted prototype; `mummies-view.test.ts` has one slot lookup (`slot(root, i)`, by position under `mummies`) and one `eyeMaterial(root, i)`, used by the eye-crowd `drawn` helper and the sidestep test (no expectation changed). `pnpm check` 750 unit tests (2 skipped) and e2e through the lock (74 passed, 11 skipped; `pickups-hud.spec.ts` "the pop scale stays 1" failed on a context-teardown timeout and passed alone with `--workers=1`: the known load flake).
