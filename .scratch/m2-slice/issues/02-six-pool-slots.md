# 02: Six flame-pool slots

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Raise the flame-pool light slots from 4 to 6, keeping the allocator. See the spec's _Render → Lights_ and map ticket 11. This waits for 01 so that 01's pixel baseline predates this intended visual change.

- `look.lights.poolSlots: 6`. `poolsAtPeak` gains the two diagonal positions, two tiles out.
- Update the "confirmed at 4" comment (`src/render/flame-pools.ts:3`), CLAUDE.md's light-rig line, the M1 spec's light-rig wording, and `docs/perf/frame-budget.md` (6 slots, +0.24 ms).
- Expectations changed on purpose: `tests/unit/look.test.ts` (`poolSlots` 4 → 6), and the light count in `tests/e2e/render-foundation.spec.ts` (7 → 9).
- Recapture `docs/art/m1/12-*`, and leave a dated note on M1 ticket 12 that its sign-off judges 6 slots.
- Delete the `prototype/flame-pools` branch.

**Blocked by:** 01 (merged or closed wontfix)

**Status:** ready-for-agent

- [ ] The rig guard's light and program baselines hold with 6 slots
- [ ] `poolsAtPeak` lights all 6 slots
- [ ] The docs, comment and M1 ticket 12 note are done
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
