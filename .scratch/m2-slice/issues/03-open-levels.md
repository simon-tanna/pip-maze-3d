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

**Status:** ready-for-agent

- [ ] `?last=N` works in dev and is absent from the production build
- [ ] The route fixture holds level 2–4 routes with `key2` legs, proven by `e2e-routes.test.ts`
- [ ] The level-4 end-card spec and the level-3 dual-key spec pass
- [ ] The M1 journeys pass under `?last=1`
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
