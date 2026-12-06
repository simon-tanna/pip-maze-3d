# 09: Kill order and death cause

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Restructure the sim's `update` into the spec's five-step tick order and add `DeathCause`, before mummies exist. See the spec's _Simulation → Kill order and death cause_.

- Steps 1–4 run every tick. Remove M1's early returns while dying and after a kill. Only the hero's own checks are gated, and the first hero kill in a tick wins.
- Add `DeathCause` (`kind`, optional `from`), carried by `died.cause` (replacing `died.hazard`) and `sim.heroDeathCause()`. Update its consumers: `blades-kill.spec.ts`, `acceptance.spec.ts`, `sim-blades.test.ts`, `src/render/fx.ts`.

**Blocked by:** 07

**Status:** ready-for-agent (agent-complete on `ticket/09-kill-order`, not yet merged; see `../run.md`)

- [ ] Unit tests: a chest landing on the same tick as a go-live or blade contact resolves as death; a key landing on the same tick as a contact kill isn't collected; a hazard kill records no `from`
- [ ] M1's chest/death and blade-before-landing tests stay green
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
