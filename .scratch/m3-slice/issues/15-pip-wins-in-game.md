# 15: Pip wins in game

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Pip faces south and plays `win` during the Win. See the spec's _Pip's `win` clip_ (in game).

- `HeroClip` gains `'win'`. In `win` and `closing` the hero view faces south (render only) and crossfades from `idle` over `winCrossfadeMs`; under reduced motion it holds frame 0.
- Unit tests: the clip per state, the facing, the reduced-motion hold. E2e: Pip plays `win` during the Win, facing south.

**Blocked by:** 12, 14 (sign-off)

**Status:** ready-for-human (agent-complete; awaiting the human sign-off)

- [x] The clip plays in game, with its tests
- [x] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the pose in game

## Comments

- 2026-12-19 (agent): done on `ticket/15-pip-wins-in-game`. **Hero view** (`src/render/hero.ts`): `HeroClip` gains `'win'`, and `HeroFrame` gains an optional `winning` (absent: false). While `winning`, the view turns Pip to face south by the usual shortest-arc turn over `look.hero.turnMs` (render only: the sim's facing is untouched) and crossfades from the current clip to `win` over `look.shell.winCrossfadeMs` (250) on simulation time. Under reduced motion it stops every action, plays `win` at weight 1 and holds frame 0 (the mixer gets dt 0 while held). When `winning` ends (the next level's `building`), it cuts straight to idle, like the respawn, so the new level never opens on a fade out of the Win. `HeroAnim` gains `winWeight` and `winTime` (s). **Wiring:** one line in `main.ts`'s `sync`: `h.winning = machine.state === 'win' || machine.state === 'closing'` before `hero.update(h)`, the same states as the push-in. **Unit tests** (`hero-view.test.ts`, 5 new): the crossfade (`win` at once, half weights at half the fade, all `win` after it); the facing (north in the sim, south on screen through the Win, the sim's facing again after); the clip running on sim time; the reduced-motion hold at frame 0 over 2 s; idle at once on the next level. **E2e** (`pip.spec.ts`, 1 new): level 0 walked to its chest under `hazardsOff`; no `win` clip through `leaving`; in `win` past the crossfade, the clip is `win` at weight 1 and playing (`winTime` > 0), with Pip's yaw at south; `win` through `closing`; idle on level 1. Both pinned routes (levels 0 and 1) enter their chest heading south, so the e2e only sees the yaw land on south; the override of another facing is proven in the unit test. **Expectations changed on purpose:** none. **Results:** `pnpm check` 877 passed / 2 skipped. `pnpm test:e2e` through the lock (`DEV_PORT=5215`, load average about 14): 75 passed / 3 failed / 11 skipped; the three were load timeouts (`death-fx` "particles replay pixel for pixel", `pickups-hud` "the pop scale stays 1", `render-foundation` "the light rig never changes") and all three pass with `--last-failed --workers=1`. **For the human sign-off:** the pose in game, seen in any Win (`?shell=off&seed=…&level=0` and walk to the chest, or play from the Title).
- 2026-12-19 (agent): merged the `feat/m3` tip (b4488c2, ticket 11) into `ticket/15-pip-wins-in-game` with no conflicts. `pnpm check`: typecheck, lint and format pass, and 886 of 887 unit tests pass (2 skipped). The one failure is `blade.test.ts`'s capsule test timing out at 5 s with the load average at 13–14 (other agents' suites were running; ticket 12 saw the same). It passes alone (`blade.test.ts` and `wall-spikes.test.ts`, 15/15).
- 2026-12-19 (agent): Merged into `feat/m3` (85b6ba8). `pnpm check` (887 unit tests) passes. The sign-off is batched into ticket 19.
