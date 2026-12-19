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

**Status:** ready-for-agent

- [ ] `look/shell.ts`, `shellTiming`, `stateSinceMs` and the no-op shell camera in place
- [ ] `RunTally` renamed
- [ ] Every direct-`goto` spec boots through `withShellOff`
- [ ] The colour amendment recorded in all three places
- [ ] One short real-GPU pass recorded
- [ ] `pnpm check` and `pnpm test:e2e` pass, with no behaviour changed

## Comments
