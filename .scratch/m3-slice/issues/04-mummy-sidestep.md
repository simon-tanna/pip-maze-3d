# 04: The mummy sidestep

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Mummies that meet step aside in render only, by rank, as the mummies-meet ticket settled. See the spec's _The mummy pack_ (sidestep) and _Look_.

- A pure `src/render/mummy-sidestep.ts` (no three.js): offsets and yaws from positions, states and travel, with its tunables passed in from `look.mummy`.
- `look/mummy.ts` gains `sidestepReach` 2, `sidestepTouch` 0.8, `sidestepMax` 0.6, `sidestepChaseMax` 0.3 and `sidestepYaw` 0.2. `tests/unit/look.test.ts:73-110` follows.
- The view adds the offset and yaw to each slot's drawn transform; the sim, the kill and the overlay keep the sim position; `anchors(i)` follow the drawn body.
- Unit tests as the spec lists them, plus the Node view test in `mummies-view.test.ts`.
- Merge order on `mummies.ts`: after 03 and 05 if they've landed; rebase otherwise.

**Blocked by:** 01, 03

**Status:** ready-for-agent

- [ ] The pure module and its unit tests
- [ ] The view test: drawn centres apart, the chaser within 0.3 m, anchors on the drawn body
- [ ] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the sidestep reads (including `sidestepYaw`)

## Comments
