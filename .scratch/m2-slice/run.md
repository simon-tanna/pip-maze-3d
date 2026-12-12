# M2 implementation run: resume point

**2026-12-12: M2 is complete.** The user signed off milestone 2 (ticket 20 resolved; all 20 tickets resolved). Before that, the agent run completed: Every ticket is merged into `main`. 01–19 are resolved; 20 is `ready-for-human` with only human boxes open (the playtest verdicts, one Safari run, the milestone 2 sign-off). The code review (`e8eb4d3..main`) raised 4 findings; all are fixed in `fix/m2-review`, merged as `a5dd4bf` (`pnpm check` 702 unit; e2e 68 passed, 11 skipped). The run's implementer worktrees and their merged branches are removed. Still kept: `research/character-pipeline` and `research/lighting-budget` (unmerged, from before this run), and `prototype/mummy-in-3d` in `.claude/worktrees/mummy-readability`, which ticket 18 says to delete: the user's call. The "to verify (from 13)" item is settled: the extra program was test-only (ticket 20).

The rest of this file is the record from the 2026-12-06 pause.

Spec: [spec.md](spec.md). Driven by `/mattpocock-skills:implement-spec .scratch/m2-slice/spec.md`. Paused on 2026-12-06 at the user's request, with every running task finished.

To resume, read this file, then re-run the skill with the same spec. The integration branch is **`main`**: there is no separate one, per the user's standing preference. The ticket files' `Status:` lines and `## Comments` are the source of truth. This file adds what they can't hold: unmerged branches, run conventions and open follow-ups.

## State at pause (`main` = `cf73cf1` + this commit)

| Ticket                             | State                                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01, 02, 03, 04, 05, 06, 07, 08, 15 | **resolved**, merged into `main`                                                                                                                                                     |
| 16 mummy v1 model                  | merged; **ready-for-human**: the pair-shot sign-off (`docs/art/m2/mummy-pair*.png`) gates 18                                                                                         |
| 09 kill order                      | **agent-complete, NOT merged**: branch `ticket/09-kill-order` (`f8c4046`), 593 unit tests, e2e 64 passed and 5 skipped. Merge it first.                                              |
| 13 floor spike look                | **agent-complete, NOT merged**: branch `ticket/13-floor-spike-look` (`f3b27f4`), 603 unit tests, `assets:test` passes, e2e one load flake. Needs the human sign-off after the merge. |
| 10, 11, 12, 14, 17, 18, 19, 20     | not started                                                                                                                                                                          |

Ticket 09 and 13 have no shared files, so they can merge in either order. Both branches are based on 07 and have `main` merged in as of their finish.

## Next frontier (after merging 09 and 13)

- **10** mummies in the sim (blocked by 08 ✓, 09): the critical path. 09's comment says where the mummy tick and contact passes go in `sim.ts`, and 08's comment gives the `createMummy` API.
- **14** wall spike look (blocked by 13): 13's comment lists what 14 adds to `build_spikes.py`, `spike-kit.ts` and `fx.ts`.
- Then 11 (after 10), and 12, 17 and 19 (after 11). 17 also needs 16. 18 needs 17 and the human sign-off on 16's pair shot. 20 needs everything.
- After all the tickets: the skill's step 7 (`code-review` on `main`, with one fix-up implementer), then close out, then clean up the worktrees.

## Run conventions (reuse them)

- Implementer brief: [run/m2-brief.md](run/m2-brief.md). Merger brief: [run/m2-merger.md](run/m2-merger.md). Each prompt names only its ticket, branch and `DEV_PORT` (5200 + ticket number; the mergers use 5299).
- **All e2e goes through [run/e2e-locked.sh](run/e2e-locked.sh).** It's a machine-wide `mkdir` lock at `/tmp/doom-maze-3d-e2e.lock`. Parallel SwiftShader suites pushed the load average to about 80 and caused mass timeouts. A full suite takes 10–90 minutes depending on load, so don't run more than about 4 implementers at once.
- A ticket whose blocker is done but not yet merged starts from the blocker's branch, and still merges `main` before it reports.
- Use one merger agent at a time and give it a queue of branches. It closes each ticket as `resolved`, or as `ready-for-human (agent-complete; …)` when a sign-off box is still open.
- Unit tests time out under load. Use `pnpm test -- --maxWorkers=2`.

## Decisions and follow-ups from this run

- **01: the captures' byte-compare was waived by the orchestrator.** The M1 capture specs aren't deterministic from run to run (8 of 9 PNGs differ between runs of the same build), so the zero-tolerance `readPixels` identity gate (`post-identity.spec.ts`, on SwiftShader and Metal) stands in for it. The human may reopen this. The bench measured −1.82 ms fenced time on a loaded machine; re-measure it on a quiet one.
- **02:** the +0.24 ms figure is quoted from map ticket 11's measurement, not re-benched. The new `docs/art/m1/12-*` captures need M1 ticket 12's sign-off.
- **Settled on ticket 20:** the `[rig-guard] programs 33→34` lines came only from `post-identity.spec.ts`'s legacy post chain (once per project), not from the game. The legacy chain now re-arms the guard, and the spec asserts no violation.
- **A flaky spec that needs a ticket:** `pickups-hud.spec.ts:153` (reduced motion) fails in every full e2e run under load with "Tearing down context exceeded 60000ms", and passes 7/7 when run alone.
- `main` fix made during the run: ESLint now ignores `.vercel` (`4caa844`). The local deploy build had broken `pnpm check`.
- Pip's Blender build isn't byte-deterministic (normals differ by about 1e-4 between builds). That's pre-existing.

## Worktrees to clean up at the end

There are 14 `.claude/worktrees/agent-*` worktrees from this run, each on a `ticket/NN-*` or `worktree-agent-*` branch. They were kept on purpose: 09 and 13 still live in theirs. Remove them in the skill's final step, once their branches are merged.
