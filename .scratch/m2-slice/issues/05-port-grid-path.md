# 05: Port grid-path

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Port v2's `lib/grid-path.js` to `src/core/grid-path.ts`, test-first. See the spec's _Mummies → grid-path_.

- BFS path with an `isBlocked` predicate (the goal is exempt, as in v2), a distance field, and Bresenham line of sight. Use typed arrays, as v2 does.
- The generator keeps its own `bfsPath`/`tilesWithin`. Don't merge them.
- Update `docs/v2-port-map.md`'s status.

**Blocked by:** –

**Status:** ready-for-agent

- [ ] Unit tests ported from or derived against v2's behaviour: path, the goal exemption, the distance field, LOS (clear, blocked, range)
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
