# 05: Port grid-path

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Port v2's `lib/grid-path.js` to `src/core/grid-path.ts`, test-first. See the spec's _Mummies → grid-path_.

- BFS path with an `isBlocked` predicate (the goal is exempt, as in v2), a distance field, and Bresenham line of sight. Use typed arrays, as v2 does.
- The generator keeps its own `bfsPath`/`tilesWithin`. Don't merge them.
- Update `docs/v2-port-map.md`'s status.

**Blocked by:** –

**Status:** resolved

- [x] Unit tests ported from or derived against v2's behaviour: path, the goal exemption, the distance field, LOS (clear, blocked, range)
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-06 (agent): done on `ticket/05-port-grid-path`. `src/core/grid-path.ts` exports `createGridPathfinder(map)` → `{ path(from, to, isBlocked?), distanceField(from) → { at(col, row) }, index(col, row) }`, plus `hasLineOfSight(map, a, b, range)` and the types `GridPathfinder`, `DistanceField`, `IsBlocked`. Behaviour matches v2 line for line: `path` excludes `from`, includes `to`, returns `[]` for the same tile and `null` when unreachable; `isBlocked` is never consulted for the goal; neighbours go E, W, S, N; LOS range is Euclidean and inclusive, walls at either end don't block, a tile never sees itself. One deviation in form, not behaviour: walls are read from a `Uint8Array` mask built once per map (the map must not change after construction). v2 has no grid-path tests, so beyond 15 hand-derived cases, `scripts/make-grid-path-fixtures.mjs` records v2's own module on the first generator-baseline chamber of each level index 0–8 (paths start→key, start→chest, start→chest with every trap tile and the chest blocked, key→key2; the distance field from start; LOS at range 5 from start, key and chest to every tile) → `tests/fixtures/grid-path-baseline.json`, and the test checks the port against it (25 tests). The generator's `bfsPath`/`tilesWithin` are untouched. `docs/v2-port-map.md` marks the row done. I also ran Prettier on `.scratch/m2-map/issues/08-mummy-readability.md` and `11-flame-pool-load.md`: they failed `format:check` at main. `pnpm check` passes (457 tests). e2e box left unticked: under load averages of 35–70 from parallel agents' SwiftShader runs, the full run went 54 passed, 3 failed, 5 skipped. The failures were timing-sensitive specs (flames-kill, pickups-hud, render-foundation's light bench), and 2 of them still failed on a 1-worker rerun. Nothing outside the unit test imports `grid-path`, so the app bundle matches main's. The merger should rerun e2e on a quiet machine.
- 2026-12-06: Resolved. Merged into `main` (d10e831). On `main`: `pnpm check` (457 unit tests) and `pnpm test:e2e` (57/62, 5 skipped) pass. Load flakes under a load average of about 75: 10 unit tests timed out in the full run and passed on a 2-worker rerun; 4 e2e specs (acceptance, blade-look, blades-kill x2) failed to boot in time and passed on a 1-worker rerun.
