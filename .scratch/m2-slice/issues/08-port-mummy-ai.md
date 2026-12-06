# 08: Port mummy-ai as a tick-driven state machine

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Port v2's `createMummyController` to `src/core/mummy-ai.ts` as a pure state machine on `levelMs`. See the spec's _Mummies → mummy-ai, tick-driven_ (periods, steps, `ctx`, `avoid`).

- `createMummy(trap, ctx)` → `tick(levelMs)`: `MUMMY_TIMING`, `MUMMY_SIGHT`, `MUMMY_LEASH`, with Phaser period semantics (a state entry restarts the period, loops carry overshoot, a bounce tick takes no step).
- It exposes `{ from, to, startMs, durationMs }`, `facing` and the state, and emits state changes.
- `avoid` is v2's minus the blade clause (ADR 0004): it vetoes intermediate tiles only, the goal is exempt, and patrol steps don't consult it.
- **Parity oracle first:** try running v2's controller under a stub scene and clock to record `tests/fixtures/mummy-baseline.json`. If that's impractical, note it here as accepted risk and use scripted scenarios read from v2's source.

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] The parity scenarios in the spec's list all pass (east-end spawn, the 800 ms first chase step, a live goal walked onto, …)
- [ ] The ADR 0004 test passes: a blade tile is never vetoed
- [ ] Either the oracle fixture exists and matches, or the accepted risk is recorded in the comments
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
