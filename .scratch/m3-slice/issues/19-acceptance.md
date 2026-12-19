# 19: Acceptance

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** The human plays the whole run and signs M3 off. See the spec's _Acceptance_.

- The full suite green on `main`; ticket 18's NFR results; ticket 16's playtest result.
- The human plays levels 0–10 on the MacBook (M3) at 1080p, DPR 1, bloom on, in Chromium, plus one run in Safari.
- Batched sign-offs: the shell as built (10–13, 15) against the prototype, the sidestep (04), the eye normalisation (05).
- The playtest checks recorded with their measures and verdicts; a fail gets a follow-up ticket.
- After the shell sign-off, delete `prototype/shell-look` and its worktree. Update CLAUDE.md's status line and the port map's scene rows. Then `pnpm run deploy`.

**Blocked by:** all

**Status:** ready-for-human

- [ ] The full suite passes on `main`
- [ ] The whole run played in Chromium and Safari
- [ ] Every sign-off recorded
- [ ] The playtest checks recorded
- [ ] `prototype/shell-look` deleted; CLAUDE.md and the port map updated
- [ ] Deployed to production

## Comments
