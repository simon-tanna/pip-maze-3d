# 02: Levels 9 and 10 (ADR 0006)

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Append ADR 0006's configs for indices 9 and 10, with the permanent proof that v2's levels are unchanged. See the spec's _Levels 9 and 10_.

- Append the two configs to `LEVEL_CONFIGS` with a `provisional` comment naming ticket 16. Capacities become 7 and 29 (their tests follow the constants).
- Name the existing baseline test in `generator.test.ts` as ADR 0006's append-identity proof (its description says so).
- Add the health invariant: every config 0–10 × 50 run seeds keeps a fair candidate and places every mummy.
- `level-stats.test.ts` reads 9–10 from `LEVEL_CONFIGS`; candidates b and c are built from `LEVEL_CONFIGS.slice(0, 9)`. `docs/sim/levels-5-10.md` gets its one-line note.
- Level 9–10 routes, `e2e-routes.test.ts` over `[0..10]`, and `levels-5-8.spec.ts` extended to levels 9 and 10, each booted pinned (seven slots at 10).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Configs 9–10 appended, marked provisional
- [ ] Append identity named; the health invariant passes
- [ ] Level 9–10 routes proven; the levels spec covers 9 and 10
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
