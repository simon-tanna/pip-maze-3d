# 18: Mummy fidelity pass and level-4 bench

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The mummy's fidelity pass, and its frame cost measured against the 0.5 ms budget. See the spec's _Render → Mummy_ and _Non-functional requirements_.

- Fidelity pass on `build_mummy.py` (greyscale normal detail only, per map ticket 04). Add a `MUMMY_*` palette key only if a needed colour is missing.
- Add a level-4 pass to the bench. Measure the mummy ABBA and record it in `docs/perf/frame-budget.md`. An overrun is recorded on 20 with a follow-up.
- Delete the `prototype/mummy-in-3d` branch.

**Blocked by:** 16 (human sign-off), 17

**Status:** ready-for-agent

- [ ] The bench figure is recorded
- [ ] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass
- [ ] Human sign-off on the fidelity pass

## Comments
