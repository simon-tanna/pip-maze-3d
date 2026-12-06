# 03: Play levels 0–4 to the end card

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Open the run to levels 0–4, so the end card comes after level 4, and extend the e2e route fixture to the new levels. Spikes and the mummy stay inert until 04, 07 and 10 (the sim loads only flames and blades), as flames were in M1 until its ticket 07. See the spec's _Scope and run_ and _Acceptance_.

- `SLICE_LEVELS` = 5, and `?level=` accepts 0–4. The director's `lastLevel` follows it.
- Add a dev-only `?last=N` (0–4) that overrides `lastLevel` through `createGameState({ lastLevel })`, stripped from production.
- In the route fixture (`tests/e2e/fixtures/routes.ts`), add a `key2` leg type, and add level 2–4 routes (pinned seeds, plus base-seed 42's unpinned levels 2–4 where a spec walks them) with their `hazards` lists. Rewrite `tests/unit/e2e-routes.test.ts` so it proves one-key and two-key routes.
- Expectations changed on purpose: `tests/unit/run-seed.test.ts` (`level=2` is now valid) and `tests/unit/director.test.ts` (the default end is index 4).
- Move M1's end-card, unpinned-restart and memory journeys (`chest-transition.spec.ts`, `acceptance.spec.ts`) to `?last=1`.
- Add a spec that pins `?level=4`: walk to the chest (under `hazardsOff`), reach the end card, and restart.
- Add the level-3 dual-key e2e: two key slots; key 2 revealed after key 1; die on a flame while holding key 1, then key 1 is back on its tile and key 2 is hidden; collect both keys; open the chest.

**Blocked by:** –

**Status:** resolved

- [x] `?last=N` works in dev and is absent from the production build
- [x] The route fixture holds level 2–4 routes with `key2` legs, proven by `e2e-routes.test.ts`
- [x] The level-4 end-card spec and the level-3 dual-key spec pass
- [x] The M1 journeys pass under `?last=1`
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-06 (agent): done on `ticket/03-open-levels`. `SLICE_LEVELS` = 5 (`?level=` takes 0–4; the director's default `lastLevel` is 4). Dev `?last=N` is `resolveLastLevel(params)` in `@core/run-seed` (invalid → console warning, default kept), read in `main.ts` only under `import.meta.env.DEV`; `build-output.test.ts` checks its warning text is absent from the production bundle. Call made: the override goes through `createDirector({ lastLevel })`, which already owned that option, not `createGameState` (the machine has no level notion). **Route fixture for 04/06 and later** (`tests/e2e/fixtures/routes.ts`): `LEVEL_2`..`LEVEL_4`, seeds `levelSeed(42, i)` (4231632130, 3169330198, 2633099776), so each serves a pinned `route.query` boot and an unpinned base-42 run. Legs are key → (key2) → chest, with a `coin` leg wherever a coin can't be avoided (level 3 before the chest; level 4 two before key 2); `hazards` lists every trap a leg crosses (`type@col,row`, spikes included). Level 2's spikes (25,9 and 33,10) are off its route, so ticket 04 needs its own detour. Level 4's route never enters the mummy's patrol (row 1, cols 14–17). Generator wall spikes (ticket 06) aren't in these lists yet: if 06 adds traps, `e2e-routes.test.ts` will flag the changed `hazards`. New helpers: `chestLeg(route)` (use it, not `legs[2]`), `withLast(route | query, n)`, `routeMoves(route, 'key2')` (now throws on a leg the route lacks), and `LEVEL_3.keyToFlame` (key 1 → beside flame@15,9, then one step north). New specs: `end-card.spec.ts` (pinned level 4 → end card → restart, under `hazardsOff`) and `dual-keys.spec.ts`. Expectations changed on purpose: `run-seed.test.ts` (`level=2` valid, `level=7` the bad-level case), `director.test.ts` (new default-ends-at-4 test; the end, pinned-restart and unpinned-restart tests pass `lastLevel: 1`), `e2e-routes.test.ts` (rewritten), and `chest-transition.spec.ts` / `acceptance.spec.ts` (end-card, unpinned-restart, memory and acceptance journeys boot with `?last=1`). Not touched: `bench.spec.ts` still walks levels 0–1 only (ticket 18 adds level 4).
- 2026-12-06: Resolved. Merged into `main` (5d73932). On `main`: `pnpm check` (475 unit tests) and `pnpm test:e2e` (59/64, 5 skipped) pass.
