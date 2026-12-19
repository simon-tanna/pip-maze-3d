# 11: The Title and the crane

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** The Pip-only Title under a drifting title shot, and the crane down into play on Enter. See the spec's _Title_ and _Camera_.

- Replace the stand-in Title: the logo, "PIP", v2's bio, `Name · N GOLD` in `GOLD_LIGHT`, "ENTER TO DESCEND" with the frame's pulse; the text fade over `textFadeMs`.
- Fill the shell camera's title shot (`player`, `title`, and `entering` towards either) and the crane (`descending`, both position and target to the rig's pose), on sim time from `stateSinceMs`.
- Unit tests for the pose maths as the spec lists them; e2e: the title shot, then the rig's pose once `descending` ends (via `advance()`), and reduced motion cuts the crane.

**Blocked by:** 09

**Status:** ready-for-agent

- [ ] The Title replaces the stand-in, which is removed
- [ ] The title shot and crane, with their tests
- [ ] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the Title and crane against the prototype

## Comments
