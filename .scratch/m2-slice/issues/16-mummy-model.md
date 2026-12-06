# 16: Mummy v1 model

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** Agents build the mummy in bpy against the character contract, from the settled shape and preset. See the spec's _Render → Mummy (The model)_, map ticket 04 (amended) and map ticket 10.

- `build_mummy.py` → `characters/mummy.glb`, with `profile="skinned"` and clips `idle, walk, chase, alert, search` (`alert` exactly 350 ms). 17 `snake_case` bones, rigidly weighted. Slots are `LINEN`, `LINEN_DARK`, `CURSE`, `CURSE_DARK`, `INK`, `BONE`.
- 2.1 m tall; spine hunch 18°, head lifted 23°; 0.38 m chest; hand tips 0.54 m ahead; the ribs, jaw, claws, spiral wraps and loose strip as settled.
- Add contract-violation cases for the mummy to `pnpm assets:test`.
- **The human reviews the pair shot before 18 starts** (17 can proceed once this is agent-complete).

**Blocked by:** 15

**Status:** ready-for-agent

- [ ] `mummy-glb.test.ts`: one armature, 17 bones, the clips exactly as listed, the slots palette keys, 2.0–2.2 m tall, within 0.8 m across the body
- [ ] The pair shot and turnaround are rendered and linked here
- [ ] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass
- [ ] Human sign-off on the v1 pair shot (gates 18)

## Comments
