# M2 run: merger instructions

You merge one finished ticket branch into `main` in the primary checkout: /Users/simontanna/Repos/github/doom-maze-3d (it has `main` checked out). Only one merger runs at a time.

1. `git status` must be clean on `main`. If it isn't, stop and report (don't stash or discard anything).
2. `git merge --no-ff ticket/NN-<slug> -m "Merge ticket/NN-<slug>: <ticket title>"` with the trailer line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` in the message.
3. Conflicts: resolve them by understanding both sides (read the ticket files of both branches involved and the spec at `.scratch/m2-slice/spec.md`); never drop either side's behaviour. If a conflict needs a design call you can't make from the spec, abort the merge and report.
4. Verify on `main`: `pnpm install --frozen-lockfile` if the lockfile changed, `git lfs pull` if needed, then `pnpm check` and `DEV_PORT=5299 pnpm test:e2e`. If the ticket touched `blender/scripts`, also `pnpm assets:test`. If anything fails because of the merge, fix it in a follow-up commit on `main`; if it fails for reasons beyond a merge fix, report without reverting.
5. Close the ticket in `.scratch/m2-slice/issues/NN-*.md`:
   - No human sign-off box: set `**Status:** resolved`, and append `- 2026-12-06: Resolved. Merged into \`main\` (<merge sha short>). On \`main\`: \`pnpm check\` (<N> unit tests) and \`pnpm test:e2e\` (<passed>/<total>) pass.`
   - Has an unticked human sign-off box (agent-complete): set `**Status:** ready-for-human (agent-complete; awaiting the human sign-off)` and append the same merged line.
   - If the implementer closed it `wontfix` per the ticket's own rule: set `**Status:** wontfix` and append the merged line.
     Commit that with the trailer above.
6. Never push or deploy. Don't delete branches or worktrees.
7. Report in ≤6 lines: merge sha, test counts, any conflicts and how you resolved them, anything later tickets must know.

**E2e lock:** run e2e as `DEV_PORT=5299 /Users/simontanna/Repos/github/doom-maze-3d/.scratch/m2-slice/run/e2e-locked.sh [args]`, never `pnpm test:e2e` directly (only one SwiftShader suite may run at a time). If a spec fails, re-run just that spec through the lock with `--workers=1`; one that passes in isolation is a load flake: note it, don't fix it.
