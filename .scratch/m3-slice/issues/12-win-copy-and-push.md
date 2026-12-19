# 12: The Win's copy, tally and push-in

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** The Win and Final Win copy in the lower third, the Final Win's tally, and the camera's push-in on Pip. See the spec's _Win and Final Win_ and _Camera_.

- Replace the stand-in Win: `CHAMBER N CLEARED` (`GOLD_LIGHT`), "You found the treasure!", the pulsing prompt; the Final Win's `SAND` headline, subline, tally (`GOLD_LIGHT`, run tally and `balance()`) and its prompt hidden while `winLocked`.
- Fill the shell camera's push-in (`win`, `closing`): the rig's pose captured once, an ease-out cubic over `pushMs`.
- Unit tests for the push; e2e: the push's end pose, the copy and tally, the Final Win's prompt hidden until 1 s.

**Blocked by:** 09

**Status:** ready-for-agent

- [ ] The Win screens replace the stand-in, which is removed
- [ ] The push-in, with its tests
- [ ] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the Win screens against the prototype

## Comments
