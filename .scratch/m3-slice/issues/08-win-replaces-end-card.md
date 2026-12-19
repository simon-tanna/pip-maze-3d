# 08: The Win replaces the end card

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** After every chest the machine goes to a `win` state that waits for a key, then closes the iris; after the last level it's the Final Win, which starts a new run. Boot is unchanged. See the spec's _State machine and director_, _Simulation_ (clock, run gold) and _Dev bypass and e2e boot_ (ticket 08's changed tests).

- Add `win` and `closing`; remove `ended`, `restart()`, `bindRestart` and the end card (`screens.ts`, `main.ts:405-416`).
- `continue()` with the director's Win locks (`winLockMs`, `finalLockMs` from `shellTiming`); `final` and `winLocked` exposed and in the dev snapshot.
- `onRunStart`, the run-tally reset and `hud.setCoins`.
- `bindShellKeys` for `win` and `closing`, exempting editable targets; its unit tests replace `keyboard.test.ts:64-139`.
- A stand-in Win screen (`data-screen="win"`).
- The clock test: `levelMs` frozen from `leaving` through `win` and `closing`, sampled in `onChange`. Don't add states to the sim's stop test.
- `game.continueWin()` (tick-advancing while paused) and `realtime.ts` pressing through each Win.
- Every changed test the spec lists for ticket 08, plus anything the listed greps find. `final-win.spec.ts` replaces `end-card.spec.ts`.
- A CLAUDE.md Dev tooling line for `continueWin`.
- This edits `realtime.ts`: run one short real-GPU pass under the lock and record it.
- L at the upper edge: if the session runs out, stop at a green unit suite, note where in Comments, and finish on the same branch before merging.

**Blocked by:** 01, 07

**Status:** ready-for-agent

- [ ] The machine, director and sim tests pass, locks stated in ticks
- [ ] No `ended`, end card or `bindRestart` remains
- [ ] `final-win.spec.ts` and every rewritten journey pass
- [ ] One short real-GPU pass recorded
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
