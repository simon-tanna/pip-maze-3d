# M2 implementation run: conventions for every implementer

Repo: /Users/simontanna/Repos/github/doom-maze-3d. Integration branch: **`main`** (no separate integration branch).
Spec: `.scratch/m2-slice/spec.md`. Your ticket: `.scratch/m2-slice/issues/NN-*.md`. Project rules: `CLAUDE.md` (binding).
Read your ticket, the spec sections it points to, and whatever map tickets / ADRs / v2 source it links. Don't read other tickets unless yours points at them.

## Setup (in your worktree)

1. Branch: `ticket/NN-<slug>` (slug = the ticket file name's slug). Rename the worktree branch if needed (`git branch -m`).
2. Confirm your branch is based on the **current local `main` tip** (`git merge-base --is-ancestor main HEAD`); if not, `git reset --hard main` (nothing of yours exists yet). Note: `main` is a local branch checked out in the primary repo dir; refer to it as `main`, don't fetch from origin.
3. `git lfs pull` if any `.glb`/`.png` is an LFS pointer, then `pnpm install --frozen-lockfile`.
4. **Ports:** always run e2e/dev with `DEV_PORT=<your port>` (given in your prompt). Never use 5180 (the user's) or another agent's port.
5. **E2e goes through the lock.** Never call `pnpm test:e2e` / `playwright test` directly. Run `DEV_PORT=<port> /Users/simontanna/Repos/github/doom-maze-3d/.scratch/m2-slice/run/e2e-locked.sh [playwright args]` so only one SwiftShader suite runs on the machine at a time (parallel runs caused timeout flakes). It may wait for the lock; give the Bash call a long timeout or run it in the background. Run single specs through it too.

## Building

- Call the Skill tool with `tdd` (mattpocock-skills:tdd) and build the ticket test-first.
- Check three.js r187 / library APIs against `node_modules` or Context7 when unsure.
- Done means every non-human checkbox in your ticket is satisfied: `pnpm check` and `DEV_PORT=<port> pnpm test:e2e` pass, plus `pnpm assets:test` if you touched `blender/scripts`.
- Commit in logical steps. End every commit message with:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
- Never push. Never deploy (no `pnpm run deploy*`). Never touch the primary checkout or other worktrees.

## Closing your part

- In your ticket file: tick the boxes you satisfied, and append under `## Comments` a dated line `- 2026-12-06 (agent): done on \`ticket/NN-…\`. …`summarising what landed, calls you made, anything deliberately not done, and existing tests whose expectations you changed on purpose. Leave`**Status:**` alone (the merger sets it). Commit it.
- If something in the ticket is impossible or the ticket says to close `wontfix` under a condition, record why in the comment and say so in your report.
- Before reporting: `git merge main` into your branch (main may have moved), resolve conflicts, re-run `pnpm check` (and e2e if the merge touched anything you depend on), commit.
- Report back in ≤10 lines: branch name, final commit, test results (counts), anything the merger or later tickets must know. Keep it sparse — the ticket comment holds the detail.
