# 06: Port player-db

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** A typed, hardened port of v2's `lib/player-db.js`. See the spec's _`player-db`_.

- `src/game/player-db.ts`: `createPlayerDb(storage, { startingGold = 10 })` and `memoryStorage()`; v2's keys and shape.
- Reads go to storage on every call; a null-prototype parse with `Object.hasOwn`; `all()` in `Object.entries` order (pinned by a test).
- `validateName(raw, existing)`: trim, cut to 16 code points, trim; case-insensitive duplicates.
- Failure: corrupt, `null` or non-object data reads as empty; malformed entries read as 0 gold; a throwing storage falls back to memory with one warning.
- Every test the spec lists. Mark `docs/v2-port-map.md`'s `player-db` row done.

**Blocked by:** –

**Status:** ready-for-agent

- [ ] The API, validation and failure paths, with their tests
- [ ] The port map row marked done
- [ ] `pnpm check` passes

## Comments
