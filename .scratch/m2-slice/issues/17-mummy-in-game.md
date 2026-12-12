# 17: The mummy model in game

Spec: [Milestone 2, spikes, dual keys and the first mummy](../spec.md)

**What to build:** The skinned mummy replaces the capsule, with its gait, facing, eyes, rim and crumble. See the spec's _Render → Mummy (In game)_.

- `loadCharacter('characters/mummy')`, one mixer per instance.
- Clip time comes from step progress; `alert` is a one-shot; `search` loops; `idle` covers standing.
- Facing: `turnMs` 150, plus the alert turn to the hero over 200 ms.
- The eye ramps per state, the `CURSE_DARK` rim, the blob, shadows, and the crumble (300 ms, 14 motes).
- Re-supply the head and eye accessor for 12's pops from the skeleton. Re-run 11's programs e2e.

**Blocked by:** 11, 16

**Status:** resolved

- [x] Unit tests: clip time against step progress; shortest-arc facing and the alert turn; eye intensity per state over time; crumble timing, which pauses with sim time
- [x] 11's programs and memory e2e pass with the real model
- [x] `pnpm check` and `pnpm test:e2e` pass

## Comments

- 2026-12-12 (agent): done on `ticket/17-mummy-in-game` (reset onto `ticket/11-capsule-mummy`, which main had already merged, then merged `main` with 12 and 19). **View** (`src/render/mummies.ts`): `createMummiesView(characters, { truth })`, with one `loadCharacter(MUMMY_MODEL)` per `MUMMY_CAPACITY` slot (`main.ts`) and one `AnimationMixer` per slot. The contract is unchanged (`build`/`update`/`died`/`teardown`), plus `stateChanged(index, state, atMs)` (wired to `mummyState` for exact entry times; `update` falls back to the frame time), `anchors(index)` → `{ head, eyes }` (ticket 12's contract, now read off the `head` bone: the crown and the CURSE eyes' centre, carried in the bone's rest frame; null unless drawn alive), and `pose(index)` for tests and `__game`. `MummyFrame` gains `hero` (the alert turn's target). Everything runs on `levelAt(alpha)`. The mixer never free-runs: each frame sets every clip's time and weight, then `mixer.update(0)`.
  - **Gait:** `gaitTime(from, to, progress, D)`. Each half of `walk`/`chase` is one step, and the half is the parity of the tile the step leaves, so the stand holds the planted pose the step ended on, chained steps run on, and no per-instance counter is needed. Progress comes from the drawn position, not the tick-quantised `MummyNow.progress`. `clipFor(state, standingMs)`: patrol/return → walk, chase → chase, but a stand longer than the planted gap (`STAND_MS`: 200 walk, 150 chase, from `MUMMY_TIMING`) idles (the level start, a patrol bounce, home). `alert` is clamped at 350 ms, `search` loops, `idle` loops on level time. A clip change crossfades over the new `look.mummy.fadeMs` (100); a dead mummy holds its clip.
  - **Facing:** `turnTo`/`yawAt`, shortest arc over `turnMs` on the sim facing. On alert entry, it turns to `yawToward(mummy, hero)` over `alertTurnMs` from the entry time, captured once (the hero moving mid-alert doesn't re-aim it). The chase then turns to its step facing.
  - **Eyes:** `eyeGlow(state, msInState)` on the CURSE material only: patrol/return 1.85; alert ramping from patrol to 4.3 at 44% of 350 ms, then holding (my call: the spec doesn't say what follows the peak); chase 5.35; search fading chase → patrol over 1.2 s. **Shading:** a `mummy-rim` patch (Pip's fresnel minus the hit flash; its own patch so ticket 19's `hero-rim` changes don't touch it), roughness 0.9, every mesh casts, `INK` blob (`blobTexture` is now exported from `hero.ts` with a falloff argument).
  - **Crumble:** `crumbleAt(sinceMs)`: squash 1 → 0.4, sink 0 → 0.25 m, eyes 1 → 0 over 300 ms from the kill time, then hidden. The blob fades with it. **Dust:** `fx.mummyDust(at, atMs)`: 14 `LINEN`/`BONE` motes (0.15 m, 700 ms) rising off the body, fired from `main.ts` on `mummyDied` at `sim.timeAt(0)` (the FX clock).
  - **Warm:** no separate prototype. Each slot draws once at zero scale, never culled, then hides unless the level uses it. A prototype clone would leave the real skeleton's bone texture to upload on level 4, which would break the memory e2e. The skinned meshes stay `frustumCulled = false`, as the capsule was.
  - **Look:** `look/mummy.ts` gains `fadeMs`, `blobRadius` 0.5, `blobOpacity` 0.55 and `blobFalloff` 1.5, outside the prototype's preset. The human may want to tune them.
  - **Tests:** `mummies-view.test.ts` was rewritten for the model (26 tests): gait halves and continuity, planted stands, the idle threshold, drawn-position progress, alert/search clip time, the crossfade, shortest-arc and alert turns, eye glow per state plus only CURSE emissive, crumble timing that pauses and replays, warm and hide, mummiesOff, anchors (alive only, follow facing and position, null when dead, gone or torn down), the G circle and program keys. `fx.test.ts` +2 (mummy dust). **Changed expectations on purpose:** `look.test.ts`'s preset pin includes the four new keys; ticket 12's capsule anchors test (eyes 0.15 m under the crown) is replaced by the model's; `mummy.spec.ts`'s `capsule()` helper now reads `mummy_0` / `mummy_body` (count = shown, `scaleY` = body squash), and the contact test also checks the patrol eye glow (1.85), the clip and the skeleton eyes.
  - **Results:** `pnpm check` 694 unit tests pass (1 skipped) after the merge. Full `test:e2e` through the lock after the merge: 68 passed, 8 skipped, 0 failed, including 11's programs and memory e2e with the real model. The log has two `[rig-guard] programs 32 → 33` lines, both from `post-identity.spec.ts` building the legacy M1 chain on level 0 (`__game.legacyPost`), not from the mummy.
  - Not done: no visual look-dev pass in a real browser. The human should judge the gait, the fades and the blob in play (ticket 18 / 20).
- 2026-12-12: Resolved. Merged into `main` (f76b770). On `main`: `pnpm check` (694 unit tests) and `pnpm test:e2e` (68/76 passed, 8 skipped) pass.
