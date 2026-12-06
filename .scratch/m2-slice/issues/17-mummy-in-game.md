# 17: The mummy model in game

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The skinned mummy replaces the capsule, with its gait, facing, eyes, rim and crumble. See the spec's _Render → Mummy (In game)_.

- `loadCharacter('characters/mummy')`, one mixer per instance.
- Clip time comes from step progress; `alert` is a one-shot; `search` loops; `idle` covers standing.
- Facing: `turnMs` 150, plus the alert turn to the hero over 200 ms.
- The eye ramps per state, the `CURSE_DARK` rim, the blob, shadows, and the crumble (300 ms, 14 motes).
- Re-supply the head and eye accessor for 12's pops from the skeleton. Re-run 11's programs e2e.

**Blocked by:** 11, 16

**Status:** ready-for-agent

- [ ] Unit tests: clip time against step progress; shortest-arc facing and the alert turn; eye intensity per state over time; crumble timing, which pauses with sim time
- [ ] 11's programs and memory e2e pass with the real model
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
