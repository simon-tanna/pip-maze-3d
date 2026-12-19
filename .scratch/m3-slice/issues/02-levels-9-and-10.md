# 02: Levels 9 and 10 (ADR 0006)

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Append ADR 0006's configs for indices 9 and 10, with the permanent proof that v2's levels are unchanged. See the spec's _Levels 9 and 10_.

- Append the two configs to `LEVEL_CONFIGS` with a `provisional` comment naming ticket 16. Capacities become 7 and 29 (their tests follow the constants).
- Name the existing baseline test in `generator.test.ts` as ADR 0006's append-identity proof (its description says so).
- Add the health invariant: every config 0–10 × 50 run seeds keeps a fair candidate and places every mummy.
- `level-stats.test.ts` reads 9–10 from `LEVEL_CONFIGS`; candidates b and c are built from `LEVEL_CONFIGS.slice(0, 9)`. `docs/sim/levels-5-10.md` gets its one-line note.
- Level 9–10 routes, `e2e-routes.test.ts` over `[0..10]`, and `levels-5-8.spec.ts` extended to levels 9 and 10, each booted pinned (seven slots at 10).

**Blocked by:** 01

**Status:** resolved

- [x] Configs 9–10 appended, marked provisional
- [x] Append identity named; the health invariant passes
- [x] Level 9–10 routes proven; the levels spec covers 9 and 10
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-19 (agent): done on `ticket/02-levels-9-and-10`. `LEVEL_CONFIGS[9..10]` are ADR 0006's table, under a comment that marks them provisional and names ticket 16 (and 17, which drops the comment and pins the fixture). `MUMMY_CAPACITY` and `SPIKE_CAPACITY` follow on their own (7 and 29); their tests already read the constants, so none changed. In `generator.test.ts` the baseline parity test's description now ends "with levels 9–10 appended (ADR 0006: append identity)", and a comment says not to weaken it. New: `levels 9 and 10 (ADR 0006)` checks `LEVEL_CONFIGS.slice(9)` against ADR 0006's table, plus the health invariant (every config `0 … LEVEL_COUNT − 1` × run bases 1–50 at `levelSeed(b, i)`: `trace.path` is `candidate` and the level places `config.mummies` mummies). `level-stats.test.ts`: candidate a is `LEVEL_CONFIGS`; b and c are `LEVEL_CONFIGS.slice(0, 9)` plus the shipped 9–10 varied, and a new test checks they stay at indices 9–10. `docs/sim/levels-5-10.md` gets the "candidate a is now the shipped config" line. Routes `LEVEL_9` (seed 3006306691) and `LEVEL_10` (seed 2331026852) were found by a throwaway Dijkstra search (not committed) with turn, hazard and patrol penalties that splits a leg at any coin it can't avoid. Level 9 starts with two coin legs, and its key-2 leg crosses two mummy spawn tiles (9,5 and 26,5). Level 10 has a coin leg between its keys. Their `hazards` lists are long, so walk them under `hazardsOff(true)`. `levels-5-8.spec.ts` (the name is kept) boots levels 9 and 10 pinned, with 6 and 7 slots drawn. **Expectations changed on purpose:** `generator.test.ts` › "generateLevel with a config list" used to append an extra config at index 9, which is now the real level 9. It now appends past `LEVEL_COUNT` and builds index `LEVEL_COUNT`. `level-stats.test.ts`'s targets test was renamed for 9–10 (same assertions). **Results:** `pnpm check` 729 passed / 2 skipped. `pnpm test:e2e` (through the lock): 74 passed / 11 skipped / 1 failed. The failure was `pickups-hud.spec.ts` › "under reduced motion › the pop scale stays 1", the same load flake as ticket 01, and it passed when re-run alone with `--workers=1`. No real-GPU pass: the ticket doesn't call for one, and ticket 18 owns the 7-mummy NFR.
- 2026-12-19: Resolved. Merged into `feat/m3` (689d1e3). On `feat/m3`: `pnpm check` (729 unit tests) and e2e (75/75, 11 skipped) pass; under machine load (load average ~11) `chamber.spec.ts` "a pinned seed builds v2’s level-0 map" (boot timeout) and `pickups-hud.spec.ts` "under reduced motion › the pop scale stays 1" failed in the full run, and "a coin landing pops the count" (boot timeout) in a two-spec re-run; each passed alone with `--workers=1` (load flakes).
- 2026-12-19 (agent): review fix on `fix/m3-review-01-05`: `levels-5-8.spec.ts`'s header now names tickets 01 and 02 and the run open to levels 0–10 (the file name is kept); the level-8 walk reads its count from `LEVEL_CONFIGS`. `pnpm check` 750 unit tests (2 skipped) and e2e through the lock (74 passed, 11 skipped; `pickups-hud.spec.ts` "the pop scale stays 1" failed on a context-teardown timeout and passed alone with `--workers=1`: the known load flake).
