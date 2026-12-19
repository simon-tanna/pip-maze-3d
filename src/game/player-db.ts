/**
 * Saved players: v2's `lib/player-db.js`, typed, without Phaser's registry.
 * `doom-maze-players` holds `{ [name]: { coin_balance } }`.
 */

export type PlayerStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface PlayerRecord {
  name: string;
  coins: number;
}

const PLAYERS_KEY = 'doom-maze-players';
const ACTIVE_KEY = 'doom-maze-active-player';

type Players = Record<string, { coin_balance: number }>;

export interface PlayerDb {
  /** Every player, in `Object.entries` order: integer-like names first, then insertion order. */
  all(): PlayerRecord[];
  get(name: string): PlayerRecord | null;
  /** A new player with `startingGold`; a no-op if the name exists. */
  add(name: string): void;
  /** Adds `delta` (clamped at 0) and returns the balance; 0 and no write for an unknown name. */
  addCoins(name: string, delta: number): number;
  setActive(name: string): void;
  /** Ported but unused (v2 parity). */
  active(): string | null;
}

const entryOf = (data: Players, name: string) => (Object.hasOwn(data, name) ? data[name] : null);

/**
 * Parses the stored players into a null-prototype object, so names like
 * `constructor` or `__proto__` are ordinary names. Corrupt JSON, `null` or a
 * non-object reads as no players; a missing or non-finite `coin_balance` as 0.
 */
function parsePlayers(raw: string | null): Players {
  const players = Object.create(null) as Players;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? '{}');
  } catch {
    return players;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return players;
  for (const [name, entry] of Object.entries(parsed)) {
    const balance: unknown = (entry as { coin_balance?: unknown } | null)?.coin_balance;
    players[name] = {
      coin_balance: typeof balance === 'number' && Number.isFinite(balance) ? balance : 0,
    };
  }
  return players;
}

/** A `Storage` over a plain map: for tests and the dev guest. */
export function memoryStorage(): PlayerStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  };
}

/**
 * The site's storage, read through `get` (`() => window.localStorage`, whose getter
 * itself throws when site storage is blocked). On a throw: `memoryStorage()` and one
 * warning, so boot never fails over storage (M3 spec: The active player).
 */
export function siteStorage(
  get: () => PlayerStorage,
  warn: (message: string) => void = (m) => console.warn(m),
): PlayerStorage {
  try {
    return get();
  } catch (error) {
    warn(`[player-db] site storage unavailable; players won't persist (${String(error)})`);
    return memoryStorage();
  }
}

/**
 * `storage` until it throws on a read or a write (blocked, or a full
 * `localStorage`), then memory for the rest of the session, seeded with what it
 * last read, and one console warning. The failed call is retried on memory.
 */
function guarded(storage: PlayerStorage): PlayerStorage {
  let current = storage;
  const lastRead = new Map<string, string | null>();
  const fallBack = (error: unknown) => {
    const memory = memoryStorage();
    for (const [key, value] of lastRead) if (value !== null) memory.setItem(key, value);
    current = memory;
    console.warn('player-db: storage failed, keeping players in memory for this session', error);
  };
  return {
    getItem(key) {
      try {
        const value = current.getItem(key);
        lastRead.set(key, value);
        return value;
      } catch (error) {
        fallBack(error);
        return current.getItem(key);
      }
    },
    setItem(key, value) {
      try {
        current.setItem(key, value);
      } catch (error) {
        fallBack(error);
        current.setItem(key, value);
      }
    },
  };
}

/**
 * The saved players over `raw` (`localStorage` in the game, `memoryStorage()`
 * in tests and for the dev guest). Every call reads storage afresh, as v2 does,
 * so two tabs don't overwrite each other's players or gold.
 */
export function createPlayerDb(raw: PlayerStorage, { startingGold = 10 } = {}): PlayerDb {
  const storage = guarded(raw);
  const load = (): Players => parsePlayers(storage.getItem(PLAYERS_KEY));
  const save = (data: Players) => storage.setItem(PLAYERS_KEY, JSON.stringify(data));

  return {
    all: () => Object.entries(load()).map(([name, v]) => ({ name, coins: v.coin_balance })),
    get(name) {
      const entry = entryOf(load(), name);
      return entry ? { name, coins: entry.coin_balance } : null;
    },
    add(name) {
      const data = load();
      if (Object.hasOwn(data, name)) return;
      data[name] = { coin_balance: startingGold };
      save(data);
    },
    addCoins(name, delta) {
      const data = load();
      const entry = entryOf(data, name);
      if (!entry) return 0;
      entry.coin_balance = Math.max(0, entry.coin_balance + delta);
      save(data);
      return entry.coin_balance;
    },
    setActive: (name) => storage.setItem(ACTIVE_KEY, name),
    active: () => storage.getItem(ACTIVE_KEY) || null,
  };
}

/** The longest name, in code points. */
export const NAME_MAX = 16;

export type NameCheck = { ok: true; name: string } | { ok: false; error: 'empty' | 'taken' };

/**
 * A new player's name: trimmed, cut to `NAME_MAX` code points (so an emoji is
 * never split) and trimmed again. Refused if empty, or if it matches an
 * `existing` name case-insensitively.
 */
export function validateName(raw: string, existing: readonly string[]): NameCheck {
  const name = Array.from(raw.trim()).slice(0, NAME_MAX).join('').trim();
  if (name === '') return { ok: false, error: 'empty' };
  const lower = name.toLowerCase();
  if (existing.some((other) => other.toLowerCase() === lower)) return { ok: false, error: 'taken' };
  return { ok: true, name };
}
