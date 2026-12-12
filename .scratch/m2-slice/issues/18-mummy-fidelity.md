# 18: Mummy fidelity pass and level-4 bench

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The mummy's fidelity pass, and its frame cost measured against the 0.5 ms budget. See the spec's _Render → Mummy_ and _Non-functional requirements_.

- Fidelity pass on `build_mummy.py` (greyscale normal detail only, per map ticket 04). Add a `MUMMY_*` palette key only if a needed colour is missing.
- Add a level-4 pass to the bench. Measure the mummy ABBA and record it in `docs/perf/frame-budget.md`. An overrun is recorded on 20 with a follow-up.
- Delete the `prototype/mummy-in-3d` branch.

**Blocked by:** 16 (human sign-off), 17

**Status:** resolved

- [x] The bench figure is recorded
- [x] `pnpm check`, `pnpm test:e2e` and `pnpm assets:test` pass
- [x] Human sign-off on the fidelity pass

## Comments

- 2026-12-12 (agent): done on `ticket/18-mummy-fidelity`. **Fidelity pass** (`build_mummy.py`): greyscale normal detail only. One 1024² tangent-space normal map, baked in Cycles (CPU, seed 0) from procedural object-space bump: linen weave (threads about 6 mm apart), creases pulled round the body, layered bandage edges about 5 cm apart on the `LINEN` body (the wraps and rib bands are already layers in geometry, so `LINEN_DARK` gets creases and weave only), pitted `BONE`. It's wired into `LINEN`, `LINEN_DARK` and `BONE`; `CURSE`, `CURSE_DARK` and `INK` stay smooth. No colour texture of any kind, so `export_glb` still sets every Base Color from the palette; no `MUMMY_*` key was needed. Shape, bones, clips and slots are v1's (the signed-off pair shot). The bake mechanics are a new shared helper, `lib/character.normal_detail` (smart-UV unwrap, bake, wire in); it caches the pixels per process, so `assets:test`'s 32 contract builds bake once. The GLB grows from 0.45 to 2.6 MB (the PNG). The build isn't byte-deterministic, but v1 wasn't either (the export's normals and sampled clips vary in the last bits run to run); the map follows those normals. Look-dev renders: [pair](../../../docs/art/m2/mummy-fidelity-pair.png), [pair zoom](../../../docs/art/m2/mummy-fidelity-pair-zoom.png), [front](../../../docs/art/m2/mummy-fidelity-front.png), [three-quarter](../../../docs/art/m2/mummy-fidelity-three-quarter.png), [side](../../../docs/art/m2/mummy-fidelity-side.png), [back](../../../docs/art/m2/mummy-fidelity-back.png), [walk](../../../docs/art/m2/mummy-fidelity-walk.png), [game](../../../docs/art/m2/mummy-fidelity-game.png), [game zoom](../../../docs/art/m2/mummy-fidelity-game-zoom.png). At the game camera the mummy is 67 px tall, so the detail barely reads in play: it shows in the turnaround and as texture in the rim. **Bench** (`tests/e2e/bench.spec.ts`): each pass adds a level-4 boot, parked at (13,1) beside the patrol with the mummy in view (checked by projecting its eyes), reporting `fencedL4Ms` and `mummyMs` (the mummy group shown against hidden, ABBA in page). ABBA against the v1 GLB, 5 kept pairs: Δ `fencedL4Ms` **−0.06 ms** (noise); the whole mummy costs **0.09 ms** of its 0.5 ms budget, so no overrun goes on 20. Recorded in `docs/perf/frame-budget.md` ("The mummy's fidelity mesh"); CLAUDE.md's bench and character lines follow. **Tests:** `mummy-glb.test.ts` +5 (one shared normal map on the linen and bone slots, no colour/ORM/occlusion/emissive texture, smooth eyes, a ≤1024 power-of-two map that is mostly +Z with relief, UVs); `mummy-glb` and `mummies-view` now parse with `skipTextures` (Node can't decode the PNG). **Results:** `pnpm check` 699 unit tests pass (1 skipped); `pnpm assets:test` passes (32 cases); full `test:e2e` through the lock: 68 passed, 8 skipped, 0 failed. The programs baseline is one higher (33) from the normal-map variant, compiled at boot; the only `[rig-guard]` lines are `post-identity.spec.ts`'s legacy chain (33 → 34), as on 17. **Not done:** `prototype/mummy-in-3d` is checked out in another worktree (`.claude/worktrees/mummy-readability`), so I couldn't delete it without touching that worktree; the merger should remove that worktree and the branch. The human sign-off box is left for the human.
- 2026-12-12: Merged into `main` (50707d3). On `main`: `pnpm check` (699 unit tests), `pnpm test:e2e` (68/76 passed, 8 skipped) and `pnpm assets:test` pass.
- 2026-12-12: Human sign-off given by the user on the fidelity renders (`docs/art/m2/mummy-fidelity-*.png`). Resolved.
