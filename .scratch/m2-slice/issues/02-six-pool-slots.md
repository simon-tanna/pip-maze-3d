# 02: Six flame-pool slots

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Raise the flame-pool light slots from 4 to 6, keeping the allocator. See the spec's _Render → Lights_ and map ticket 11. This waits for 01 so that 01's pixel baseline predates this intended visual change.

- `look.lights.poolSlots: 6`. `poolsAtPeak` gains the two diagonal positions, two tiles out.
- Update the "confirmed at 4" comment (`src/render/flame-pools.ts:3`), CLAUDE.md's light-rig line, the M1 spec's light-rig wording, and `docs/perf/frame-budget.md` (6 slots, +0.24 ms).
- Expectations changed on purpose: `tests/unit/look.test.ts` (`poolSlots` 4 → 6), and the light count in `tests/e2e/render-foundation.spec.ts` (7 → 9).
- Recapture `docs/art/m1/12-*`, and leave a dated note on M1 ticket 12 that its sign-off judges 6 slots.
- Delete the `prototype/flame-pools` branch.

**Blocked by:** 01 (merged or closed wontfix)

**Status:** resolved

- [x] The rig guard's light and program baselines hold with 6 slots
- [x] `poolsAtPeak` lights all 6 slots
- [x] The docs, comment and M1 ticket 12 note are done
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-06 (agent): done on `ticket/02-six-pool-slots`, based on `ticket/01-post-buffer` (unmerged at the time). `look.lights.poolSlots` is 6 (rig: 9 lights); the allocator is unchanged. Tests: `pnpm check` 475 unit passed; full e2e through the lock 62 passed, 5 skipped (captures, bench). The light bench's `BENCH_SPOTS` (`src/render/lights.ts`) gains the north-west and south-east diagonals, two tiles out (`[-2,-2]`, `[2,2]`). Comments updated in `flame-pools.ts` and `look/lights.ts`; CLAUDE.md's light-rig line, the M1 spec's two "4 pool slots" lines (now noting M2 supersedes them) and a new "Flame-pool slots: 4 → 6" section in `docs/perf/frame-budget.md` (+0.24 ms, from map ticket 11's ABBA; not re-benched here). Expectations changed on purpose: `tests/unit/look.test.ts` (`poolSlots` 4 → 6), `tests/unit/lights.test.ts` (7 → 9 lights, two more bench spots), `tests/e2e/render-foundation.spec.ts` (baseline lights 7 → 9, six pools at peak). `docs/art/m1/12-*` recaptured (fresh, not byte-compared: the spec isn't run-to-run deterministic) and a dated note left on M1 ticket 12. `prototype/flame-pools` (3921aae) deleted locally; it wasn't checked out in any worktree.
- 2026-12-06: Resolved. Merged into `main` (bdcc5f6), conflict-free. On `main`: `pnpm check` (568 unit tests) and `pnpm test:e2e` (63/68, 5 skipped) pass. Load flake: `pickups-hud.spec.ts` reduced-motion pop test (context-teardown timeout) failed in the full run and passed 7/7 on a 1-worker rerun.
