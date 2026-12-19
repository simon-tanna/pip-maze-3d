# 06: Port player-db

Spec: [Milestone 3, levels 5–10, the mummy pack and the run shell](../spec.md)

**What to build:** A typed, hardened port of v2's `lib/player-db.js`. See the spec's _`player-db`_.

- `src/game/player-db.ts`: `createPlayerDb(storage, { startingGold = 10 })` and `memoryStorage()`; v2's keys and shape.
- Reads go to storage on every call; a null-prototype parse with `Object.hasOwn`; `all()` in `Object.entries` order (pinned by a test).
- `validateName(raw, existing)`: trim, cut to 16 code points, trim; case-insensitive duplicates.
- Failure: corrupt, `null` or non-object data reads as empty; malformed entries read as 0 gold; a throwing storage falls back to memory with one warning.
- Every test the spec lists. Mark `docs/v2-port-map.md`'s `player-db` row done.

**Blocked by:** –

**Status:** resolved

- [x] The API, validation and failure paths, with their tests
- [x] The port map row marked done
- [x] `pnpm check` passes

## Comments

- 2026-12-19 (agent): done on `ticket/06-player-db`. New `src/game/player-db.ts`: `createPlayerDb(storage, { startingGold = 10 }): PlayerDb` with `all`, `get`, `add`, `addCoins`, `setActive`, `active`, plus `memoryStorage()`, `validateName(raw, existing)` and `NAME_MAX` (16); v2's keys (`doom-maze-players`, `doom-maze-active-player`) and `{ [name]: { coin_balance } }` shape; records come out as `{ name, coins }`. Every call reads storage; `parsePlayers` copies into a null-prototype object and normalises every entry, so lookups use `Object.hasOwn` and `constructor`/`toString`/`__proto__`/`hasOwnProperty` are ordinary names. **Calls made:** `addCoins` on an unknown name returns 0 and writes nothing (v2 returned nothing); a malformed entry (`null`, `7`, `{}`, a non-finite `coin_balance`) still exists as a name at 0 gold, so `add` stays a no-op for it and `addCoins` repairs it; an array at the top level reads as no players, like `null` and other non-objects; the first write after any read rewrites malformed entries in the normalised shape. The throwing-storage fallback is a private `guarded()` wrapper: on the first throw from `getItem` or `setItem` it switches to a `memoryStorage()` seeded with the raw values it last read per key, logs one `console.warn`, and retries the failed call on memory, so the write that hit a full `localStorage` still lands for the session. `validateName` takes `existing` as `readonly string[]` (callers pass `all().map(p => p.name)`) and compares the cut name. Nothing wires it into `main.ts` yet (ticket 09). `docs/v2-port-map.md`'s row is marked done. **Tests:** `tests/unit/player-db.test.ts` (30): every API path, the clamp, unknown names, `startingGold`, the stored keys and shape, prototype-named and integer-like names (`all()` order pinned: `3, 7, Pip, Ana, Zed`), two dbs over one storage, corrupt JSON / `null` / number / string / array, malformed entries, a full storage (setItem throws; one warning; the backing store keeps its last good write) and a blocked storage (getItem and setItem throw), and `validateName`'s trim, empty, 16-code-point cut and re-trim, an emoji at code point 16 kept whole and at 17 dropped whole, and case-insensitive duplicates. **Results:** `pnpm check` 780 passed / 2 skipped; `pnpm test:e2e` through the lock (`DEV_PORT=5206`) 72 passed / 3 failed / 11 skipped, the three (`chamber.spec.ts` "a pinned seed builds v2's level-0 map…", `pickups-hud.spec.ts` "the pop scale stays 1…", `render-foundation.spec.ts` "the light rig never changes after boot…") timed out under load and passed alone with `--workers=1` (3/3): load flakes, nothing here touches the runtime.
- 2026-12-19: Resolved. Merged into `feat/m3` (cb3514d). `pnpm check` (780 unit tests) passes.
