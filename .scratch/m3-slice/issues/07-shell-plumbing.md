# 07: Shell plumbing

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Everything the shell needs that changes no behaviour, so the L tickets after it stay within a session. The suite is green with nothing visible changed. See the spec's _State machine and director_, _Dev bypass and e2e boot_, _Camera_, _Look_ and the colour amendment.

- `look/shell.ts` with every value the spec lists, registered in `look/index.ts`.
- `DirectorOptions.shellTiming()` (read from ticket 08 on) and `stateSinceMs` (the sim time of each transition, generalising `phaseAt`), with a unit test; `stateSinceMs` in the dev snapshot.
- `src/render/shell-camera.ts` and its call site in `sync`, right after `cameraRig.update`, calling `camera.updateMatrixWorld()` when it writes; every move returns "no override" for now.
- Rename `Session` → `RunTally` (`createRunTally`) everywhere.
- `boot(route, { shell })` and `withShellOff(query)` in the fixture; apply `withShellOff` to every direct-`goto` spec the spec lists (not `smoke.spec.ts`). The parameter is inert until 09.
- The colour-reservation amendment, docs only: `palette.json`'s `$comment`, CLAUDE.md's Art direction and `GLOSSARY.md`'s gold line.
- CLAUDE.md Dev tooling lines for `withShellOff` and `stateSinceMs`.
- This edits `nfr.spec.ts` and `bench.spec.ts`: run one short real-GPU pass under the lock and record it.

**Blocked by:** –

**Status:** resolved

- [x] `look/shell.ts`, `shellTiming`, `stateSinceMs` and the no-op shell camera in place
- [x] `RunTally` renamed
- [x] Every direct-`goto` spec boots through `withShellOff`
- [x] The colour amendment recorded in all three places
- [x] One short real-GPU pass recorded
- [x] `pnpm check` and `pnpm test:e2e` pass, with no behaviour changed

## Comments

- 2026-12-19 (agent): done on `ticket/07-shell-plumbing`. No behaviour changed. `look/shell.ts` registers the spec's 26 values whole (the section `shell`, ranges for the panel); `look.test.ts` pins them. `DirectorOptions.shellTiming()` is required (`main.ts` passes `() => look.shell`; nothing reads it until 08). `Director.stateSinceMs` is stamped by the director's own `onChange` listener, registered at creation, so every listener `main.ts` adds after it reads the new state's stamp (one registered before the director, such as the sim's, would read the old one; documented on the field). It replaces `phaseAt`: `entering` and `leaving`'s chest delay measure from it, and `leaving`'s iris from a separate `closingAt`. New director tests: 0 in `loading`; the stamp equals the sim time at every transition of a run (`building → entering → playing → leaving → ended → building → entering → failed`); the phases in ticks (iris 26, chest delay + iris 21 + 26); `shellTiming` taken but unread. `src/render/shell-camera.ts`: a pure `shellPose(shot)` dispatching on the state to a per-state move table (empty, so every state is "no override") and `createShellCamera(camera, moves?)`, which writes a pose, aims it and calls `updateMatrixWorld()`; `sync` calls it right after `cameraRig.update` with sim time (`timeMs`) and `director.stateSinceMs`. Unit tests: no state overrides; the rig's pose and matrices untouched; an injected move's pose is written with the world matrix fresh; the move gets the shot. `__game.shellCamera` added. `Session` → `RunTally` (`createRunTally`), and the sim's option `session` → `tally` (call made: "runTally" reads twice). The dev snapshot gains `stateSinceMs` (new `dev-sim.test.ts`). E2e: `game.boot(route, { shell })` adds `?shell=off` unless `shell: true`; `withShellOff(query)` lives in `fixtures/routes.ts` (re-exported by `game.ts`; idempotent; unit-tested in `e2e-routes.test.ts`) and is applied to `chamber.spec.ts` (its local `boot`), `render-foundation.spec.ts`, `chest-transition.spec.ts` (both direct gotos), `nfr.spec.ts` (all three) and `bench.spec.ts`; `smoke.spec.ts` stays shell-on, with a comment saying why. The colour amendment is in `palette.json`'s `$comment`, CLAUDE.md's Art direction (a new bullet under the reservations) and `GLOSSARY.md`'s _Pickup_ line. CLAUDE.md's Dev tooling gains the `stateSinceMs`/`shellCamera` line and the `withShellOff` line. **Expectations changed on purpose:** none (the rename touches `sim.test.ts`, `sim-death.test.ts`, `pickups.test.ts`, `sim-spikes.test.ts`, `hero-death.test.ts`, `death-camera.test.ts`, `hero-mummy-death.test.ts`, `fx.test.ts`, `hit-stop.test.ts` and `director.test.ts` by name only). **Results:** `pnpm check` 761 passed / 2 skipped (one earlier run failed `blade.test.ts`'s capsule test at load average 19; it passes alone and on the re-run). `pnpm test:e2e` through the lock (`DEV_PORT=5207`): 73 passed / 2 failed / 11 skipped; both failures were boot timeouts under load (`chamber.spec.ts` "a pinned seed builds v2's level-0 map…" waiting on `data-ready`, and the known `pickups-hud.spec.ts` "the pop scale stays 1" flake) and both pass alone with `--workers=1`. **Real-GPU pass** (Apple M3, uncapped, under the lock; the machine fairly quiet at the time but not idle: load averages 2.26 / 8.24 / 10.65 before, 2.94 / 6.71 / 9.77 after, other agents had just finished). `BENCH=1 BENCH_PASSES=1`: mean 11.17 ms, p95 13.3, worst 715.5, over33 1, fencedMs 10.78, fencedL4Ms 10.91, mummyMs 0.11. `NFR=1 FIRST_COIN_PASSES=1 … nfr -g "frame time"` (levels 0–4, `?last=4`, now with `shell=off`): 5255 frames, mean 11.87 ms, p95 16.4, worst 34.2 (at tile 6,3), over33 7, programs 33 = baseline, 0 violations.
- 2026-12-19 (agent): merged the `feat/m3` tip (tickets 06 and 14) into `ticket/07-shell-plumbing` with no conflicts; `pnpm check` 794 passed / 2 skipped.
- 2026-12-19 (agent): Resolved. Merged into `feat/m3` (324dc16). `pnpm check` (794 unit tests) passes.
