# 09: The shell states and the dev bypass

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** Boot lands on a stand-in Player screen, then a stand-in Title, then the crane into play; the Final Win returns to the Title. `?shell=off` keeps every existing spec booting straight into play. See the spec's _State machine and director_, _Dev bypass and e2e boot_, _The shell_ and _The active player_.

- Add `player`, `title` and `descending`; `entersTo` (set before `go('entering')`); `confirmPlayer(commit)` and `descend()` with the director's Player and Title locks.
- `SimOptions.heroInPlay`, wired in `main.ts`, so `hero()` is null in the shell, with its unit test.
- `?shell=off` means something now; the dev guest (`createPlayerDb(memoryStorage(), { startingGold: 0 })`) and the active player; the HUD shows its balance; `balance()`.
- `data-ready` when the machine first reaches `player` (or the first `playing` under `?shell=off`).
- `bindShellKeys` for `player`, `title` and `descending`; the pure `hudVisible` over all eleven states.
- The shell frame (`src/ui/shell.css`: logo, scrims, prompt pulse from `look.shell`) and stand-in Player and Title screens.
- Director tests as the spec lists for ticket 09, including shell-on determinism. `shell.spec.ts` as the spec lists it.
- `__game.players` and `__game.shell`; `entersTo` in the dev snapshot; CLAUDE.md Dev tooling lines.
- L at the upper edge: the same stop-at-green-units rule as ticket 08.

**Blocked by:** 06, 08

**Status:** ready-for-agent

- [ ] Boot → Player (stand-in) → Title (stand-in) → crane → play, and Final Win → Title
- [ ] Every existing spec passes under `?shell=off`; `smoke.spec.ts` boots the shell
- [ ] `shell.spec.ts` and the director tests pass
- [ ] `pnpm check` and `pnpm test:e2e` pass

## Comments
