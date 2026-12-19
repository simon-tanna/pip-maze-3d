# 15: Pip wins in game

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Pip faces south and plays `win` during the Win. See the spec's _Pip's `win` clip_ (in game).

- `HeroClip` gains `'win'`. In `win` and `closing` the hero view faces south (render only) and crossfades from `idle` over `winCrossfadeMs`; under reduced motion it holds frame 0.
- Unit tests: the clip per state, the facing, the reduced-motion hold. E2e: Pip plays `win` during the Win, facing south.

**Blocked by:** 12, 14 (sign-off)

**Status:** ready-for-agent

- [ ] The clip plays in game, with its tests
- [ ] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the pose in game

## Comments
