import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlayerDb, memoryStorage, siteStorage, validateName } from '@game/player-db';

describe('createPlayerDb', () => {
  it('adds a player with 10 gold by default and reads it back', () => {
    const db = createPlayerDb(memoryStorage());
    db.add('Pip');
    expect(db.get('Pip')).toEqual({ name: 'Pip', coins: 10 });
    expect(db.all()).toEqual([{ name: 'Pip', coins: 10 }]);
  });

  it('add is a no-op for a name that exists', () => {
    const db = createPlayerDb(memoryStorage());
    db.add('Pip');
    db.addCoins('Pip', 5);
    db.add('Pip');
    expect(db.get('Pip')?.coins).toBe(15);
    expect(db.all()).toHaveLength(1);
  });

  it('new players start with startingGold', () => {
    const db = createPlayerDb(memoryStorage(), { startingGold: 0 });
    db.add('DEV');
    expect(db.get('DEV')?.coins).toBe(0);
  });

  it("stores v2's keys and shape", () => {
    const storage = memoryStorage();
    const db = createPlayerDb(storage);
    db.add('Pip');
    db.setActive('Pip');
    expect(JSON.parse(storage.getItem('doom-maze-players') ?? '')).toEqual({
      Pip: { coin_balance: 10 },
    });
    expect(storage.getItem('doom-maze-active-player')).toBe('Pip');
  });

  it('get is null for an unknown name', () => {
    expect(createPlayerDb(memoryStorage()).get('Nobody')).toBeNull();
  });
});

describe('addCoins', () => {
  it('adds the delta and returns the balance', () => {
    const db = createPlayerDb(memoryStorage());
    db.add('Pip');
    expect(db.addCoins('Pip', 3)).toBe(13);
    expect(db.get('Pip')?.coins).toBe(13);
  });

  it('clamps the balance at 0', () => {
    const db = createPlayerDb(memoryStorage());
    db.add('Pip');
    expect(db.addCoins('Pip', -25)).toBe(0);
    expect(db.get('Pip')?.coins).toBe(0);
  });

  it('is a no-op for an unknown name', () => {
    const storage = memoryStorage();
    const db = createPlayerDb(storage);
    expect(db.addCoins('Nobody', 5)).toBe(0);
    expect(db.all()).toEqual([]);
    expect(db.get('Nobody')).toBeNull();
  });
});

describe('active player', () => {
  it('is null until set, then the name', () => {
    const db = createPlayerDb(memoryStorage());
    expect(db.active()).toBeNull();
    db.setActive('Pip');
    expect(db.active()).toBe('Pip');
  });
});

describe('names', () => {
  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'treats %s as an ordinary name',
    (name) => {
      const db = createPlayerDb(memoryStorage());
      expect(db.get(name)).toBeNull();
      expect(db.addCoins(name, 5)).toBe(0);
      db.add(name);
      expect(db.get(name)).toEqual({ name, coins: 10 });
      expect(db.addCoins(name, 2)).toBe(12);
      expect(db.all()).toEqual([{ name, coins: 12 }]);
    },
  );

  it('all() is in Object.entries order: integer-like names first, then insertion order', () => {
    const db = createPlayerDb(memoryStorage());
    for (const name of ['Pip', '7', 'Ana', '3', 'Zed']) db.add(name);
    expect(db.all().map((p) => p.name)).toEqual(['3', '7', 'Pip', 'Ana', 'Zed']);
  });
});

describe('two dbs over one storage (two tabs)', () => {
  it("reads storage on every call, so neither overwrites the other's players or gold", () => {
    const storage = memoryStorage();
    const a = createPlayerDb(storage);
    const b = createPlayerDb(storage);
    a.add('Pip');
    b.add('Ana');
    expect(a.addCoins('Pip', 1)).toBe(11);
    expect(b.addCoins('Pip', 1)).toBe(12);
    a.addCoins('Ana', 4);
    expect(b.all()).toEqual([
      { name: 'Pip', coins: 12 },
      { name: 'Ana', coins: 14 },
    ]);
    b.setActive('Ana');
    expect(a.active()).toBe('Ana');
  });
});

describe('bad stored data', () => {
  const over = (raw: string) => {
    const storage = memoryStorage();
    storage.setItem('doom-maze-players', raw);
    return createPlayerDb(storage);
  };

  it.each([
    ['corrupt JSON', '{not json'],
    ['null', 'null'],
    ['a number', '42'],
    ['a string', '"Pip"'],
    ['an array', '["Pip"]'],
  ])('%s reads as no players, and add still works', (_, raw) => {
    const db = over(raw);
    expect(db.all()).toEqual([]);
    expect(db.get('Pip')).toBeNull();
    db.add('Pip');
    expect(db.all()).toEqual([{ name: 'Pip', coins: 10 }]);
  });

  it('an entry with a missing or non-finite coin_balance reads as 0 gold', () => {
    const db = over(
      JSON.stringify({
        a: {},
        b: { coin_balance: 'lots' },
        c: null,
        d: 7,
        e: { coin_balance: null },
        f: { coin_balance: 5 },
      }),
    );
    expect(db.all()).toEqual([
      { name: 'a', coins: 0 },
      { name: 'b', coins: 0 },
      { name: 'c', coins: 0 },
      { name: 'd', coins: 0 },
      { name: 'e', coins: 0 },
      { name: 'f', coins: 5 },
    ]);
    expect(db.addCoins('b', 3)).toBe(3);
    expect(db.addCoins('c', 2)).toBe(2);
    expect(db.get('c')).toEqual({ name: 'c', coins: 2 });
  });

  it('a malformed entry still counts as an existing name for add', () => {
    const db = over(JSON.stringify({ Pip: null }));
    db.add('Pip');
    expect(db.get('Pip')?.coins).toBe(0);
  });
});

describe('a throwing storage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('a full storage (setItem throws) switches to memory, seeded with the last read, with one warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const backing = memoryStorage();
    const before = createPlayerDb(backing);
    before.add('Ana');
    before.setActive('Ana');
    let full = false;
    const storage = {
      getItem: (key: string) => backing.getItem(key),
      setItem: (key: string, value: string) => {
        if (full) throw new DOMException('quota', 'QuotaExceededError');
        backing.setItem(key, value);
      },
    };
    const db = createPlayerDb(storage);
    expect(db.all()).toEqual([{ name: 'Ana', coins: 10 }]);
    expect(db.active()).toBe('Ana');
    full = true;
    db.add('Pip');
    expect(db.addCoins('Pip', 2)).toBe(12);
    db.setActive('Pip');
    expect(db.all()).toEqual([
      { name: 'Ana', coins: 10 },
      { name: 'Pip', coins: 12 },
    ]);
    expect(db.active()).toBe('Pip');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(backing.getItem('doom-maze-players')).toBe(
      JSON.stringify({ Ana: { coin_balance: 10 } }),
    );
  });

  it('a storage that throws on read reads as empty and still works, with one warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const storage = {
      getItem: (): string | null => {
        throw new DOMException('blocked', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    };
    const db = createPlayerDb(storage);
    expect(db.all()).toEqual([]);
    expect(db.active()).toBeNull();
    db.add('Pip');
    expect(db.addCoins('Pip', 1)).toBe(11);
    db.setActive('Pip');
    expect(db.active()).toBe('Pip');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('validateName', () => {
  it('trims the name', () => {
    expect(validateName('  Pip  ', [])).toEqual({ ok: true, name: 'Pip' });
  });

  it('refuses an empty or blank name', () => {
    expect(validateName('', [])).toEqual({ ok: false, error: 'empty' });
    expect(validateName('   \t ', [])).toEqual({ ok: false, error: 'empty' });
  });

  it('cuts to 16 code points, then trims again', () => {
    expect(validateName('abcdefghijklmnopqrstu', [])).toEqual({
      ok: true,
      name: 'abcdefghijklmnop',
    });
    expect(validateName('  abcdefghijklmno xyz', [])).toEqual({
      ok: true,
      name: 'abcdefghijklmno',
    });
  });

  it('never splits an emoji: one at code point 16 is kept whole, one at 17 dropped whole', () => {
    const fifteen = 'abcdefghijklmno';
    expect(validateName(`${fifteen}😀zz`, [])).toEqual({ ok: true, name: `${fifteen}😀` });
    expect(validateName(`${fifteen}p😀`, [])).toEqual({ ok: true, name: `${fifteen}p` });
  });

  it('refuses a name that exists, compared case-insensitively', () => {
    expect(validateName('pip', ['Ana', 'Pip'])).toEqual({ ok: false, error: 'taken' });
    expect(validateName(' ANA ', ['Ana', 'Pip'])).toEqual({ ok: false, error: 'taken' });
    expect(validateName('Pipa', ['Ana', 'Pip'])).toEqual({ ok: true, name: 'Pipa' });
  });

  it('compares the cut name, not the raw input', () => {
    expect(validateName('abcdefghijklmnopEXTRA', ['ABCDEFGHIJKLMNOP'])).toEqual({
      ok: false,
      error: 'taken',
    });
  });
});

describe('siteStorage (the guarded localStorage getter)', () => {
  it('returns the storage the getter gives, with no warning', () => {
    const storage = memoryStorage();
    const warn = vi.fn();
    expect(siteStorage(() => storage, warn)).toBe(storage);
    expect(warn).not.toHaveBeenCalled();
  });

  it('falls back to a working memory storage, with one warning, when the getter throws', () => {
    const warn = vi.fn();
    const storage = siteStorage(() => {
      throw new DOMException('blocked', 'SecurityError');
    }, warn);
    expect(warn).toHaveBeenCalledTimes(1);
    const db = createPlayerDb(storage);
    db.add('Bo');
    expect(db.get('Bo')).toEqual({ name: 'Bo', coins: 10 });
  });
});
