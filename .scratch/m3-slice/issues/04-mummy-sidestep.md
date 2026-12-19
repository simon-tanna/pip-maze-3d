# 04: The mummy sidestep

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Mummies that meet step aside in render only, by rank, as the mummies-meet ticket settled. See the spec's _The mummy pack_ (sidestep) and _Look_.

- A pure `src/render/mummy-sidestep.ts` (no three.js): offsets and yaws from positions, states and travel, with its tunables passed in from `look.mummy`.
- `look/mummy.ts` gains `sidestepReach` 2, `sidestepTouch` 0.8, `sidestepMax` 0.6, `sidestepChaseMax` 0.3 and `sidestepYaw` 0.2. `tests/unit/look.test.ts:73-110` follows.
- The view adds the offset and yaw to each slot's drawn transform; the sim, the kill and the overlay keep the sim position; `anchors(i)` follow the drawn body.
- Unit tests as the spec lists them, plus the Node view test in `mummies-view.test.ts`.
- Merge order on `mummies.ts`: after 03 and 05 if they've landed; rebase otherwise.

**Blocked by:** 01, 03

**Status:** ready-for-human (agent-complete; awaiting the human sign-off)

- [x] The pure module and its unit tests
- [x] The view test: drawn centres apart, the chaser within 0.3 m, anchors on the drawn body
- [x] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the sidestep reads (including `sidestepYaw`)

## Comments

- 2026-12-19 (agent): done on `ticket/04-mummy-sidestep`. `src/render/mummy-sidestep.ts` (pure, no three.js) takes each mummy's interpolated sim XZ, state, unit direction of travel (the step's, else its facing) and `live`, and returns an XZ offset and yaw per mummy; `look.mummy` gains `sidestepReach` 2, `sidestepTouch` 0.8, `sidestepMax` 0.6, `sidestepChaseMax` 0.3 and `sidestepYaw` 0.2 (`look.test.ts`'s literal follows). The view adds the offset to each slot's holder and the yaw to the body; the gait, the alert turn, the contact kill and the `G` overlay keep the sim position; the blob shadow and `anchors(i)` ride the drawn body; `pose(i).yaw` is now the drawn yaw (shoulder turn included). Unit tests: `tests/unit/mummy-sidestep.test.ts` (14: rank over every pair of states both ways, equal split, side incl. head-on → right, weight at 2 / 1.4 / 0.8 m, both clamps, yaw, crumbling and out-of-reach untouched, determinism) and one view test in `mummies-view.test.ts`. Calls I made: (1) **in-line tie-break**: two equal ranks exactly in line one behind the other (e.g. two chasers on one corridor) would both go to their own right, the same side, and never part, so the second of the pair (by index) takes the other side; head-on is unchanged (each to its own right). (2) **Yaw**: turns towards the side it steps (shoulder away from the other leads), `sidestepYaw · lateral offset / sidestepMax` after the clamp, so a clamped chaser turns at most 0.1 rad. (3) "Exactly in line" is a lateral distance under 1e-9 m (sim positions are grid-exact). `pnpm check` green after merging feat/m3 (74 files, 744 tests, 2 skipped); `level-stats.test.ts`'s seed-identity sweep (ticket 02's, ~2.3 s alone) timed out at the 5 s default under load, so it gets a 60 s timeout like `generator.test.ts`'s sweep. E2e through the lock: 72 passed, 11 skipped, 1 failed (`pickups-hud.spec.ts:153` reduced-motion pop, a context-teardown timeout), which passed re-run alone with `--workers=1`: a load flake (load average 7–12 at the time). Nothing deliberately left undone; human sign-off (the sidestep reads, `sidestepYaw` included) pending.
- 2026-12-19: Merged into `feat/m3` (0ce03a4), resolving a `src/render/mummies.ts` conflict with ticket 05 (`drawSlot` takes the sidestep and returns its `EyeDraw`; the drawn yaw keeps the shoulder turn, the eye glow is set by `drawEyes`). On `feat/m3`: `pnpm check` (749 unit tests, 2 skipped) and e2e (75/75, 11 skipped) pass. Awaiting the human sign-off.
- 2026-12-19 (agent): review fix on `fix/m3-review-01-05`: the sidestep's panel ranges are capped at the mummies-meet limits (`sidestepMax` up to `TILE_SIZE / 2 − BODY_CAPSULE.radius` = 0.6, `sidestepChaseMax` up to `BODY_CAPSULE.radius − 0.01` = 0.39; values unchanged; new `look.test.ts` test), and `mummy-sidestep.ts`'s `SidestepMummy`, `Sidestep` and `Side` extend `WorldXZ` from `@core/grid` (type-only) instead of re-spelling x/z. `pnpm check` 750 unit tests (2 skipped) and e2e through the lock (74 passed, 11 skipped; `pickups-hud.spec.ts` "the pop scale stays 1" failed on a context-teardown timeout and passed alone with `--workers=1`: the known load flake).
