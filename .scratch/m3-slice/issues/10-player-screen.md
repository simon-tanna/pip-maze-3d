# 10: The Player screen and persistent gold

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** The real Player screen over the live chamber, backed by `player-db` in `localStorage`, so gold persists per player across reloads. See the spec's _Player screen_ and _The active player_.

- Replace the stand-in: the list, name entry, the errors in `FIRE_HOT` for 1500 ms, the hints, ↑/↓ and W/S wrapping, Esc back to the list; inert until `player`.
- `confirmPlayer(commit)`: the commit adds the player (10 gold), makes it active and gives the HUD the name and balance.
- `main.ts` reads `window.localStorage` in `try`/`catch`, falling back to `memoryStorage()` with one warning.
- The HUD's name tag (body font, `CREAM`).
- `player-screen.spec.ts` as the spec lists it, including the movement-key letters and the throwing getter.
- The glossary entries, through `/domain-modeling` (the saved record's term must not collide with "the player").

**Blocked by:** 09

**Status:** ready-for-agent

- [ ] The Player screen replaces the stand-in, which is removed
- [ ] Gold persists across reloads; storage failure never blocks boot
- [ ] `player-screen.spec.ts` passes
- [ ] The glossary entries added
- [ ] `pnpm check` and `pnpm test:e2e` pass
- [ ] Human sign-off: the screen against the prototype

## Comments
