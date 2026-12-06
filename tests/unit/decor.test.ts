import { describe, expect, it } from 'vitest';
import {
  CURTAIN_STREAM,
  CURTAIN_VARIANTS,
  decorAvoid,
  DECOR_KINDS,
  DECOR_STREAM,
  planCurtains,
  planDecor,
  planProps,
  planSpans,
  SPAN_STREAM,
  SPAN_VARIANTS,
  spanAvoid,
} from '@core/decor';
import {
  criticalPath,
  generateLevel,
  MAP_COLS,
  MAP_ROWS,
  SPAWN_SAFE_RADIUS,
  tilesWithin,
} from '@core/generator';
import type { Level } from '@core/generator';
import { tileKey } from '@core/grid';
import { startTile } from '@core/level';
import v2 from '../fixtures/decor-baseline.json';

// v2's own seed set for property tests (tests/generator-coins.test.mjs).
const SEEDS = Array.from({ length: 60 }, (_, n) => n * 7919 + 1);
const key = (t: { col: number; row: number }) => tileKey(t.col, t.row);
const wall = (level: Level, col: number, row: number) => (level.map[row]?.[col] ?? 1) === 1;

/** Tiles no prop may use: the critical path, the spawn zone, pickups, the exit and hazards. */
function bannedTiles(level: Level): Set<string> {
  const start = startTile(level.map);
  const exit = { col: level.exitCol, row: level.exitRow };
  const banned = new Set([
    ...criticalPath(level.map, start, level.key, level.key2, exit),
    ...tilesWithin(level.map, start, SPAWN_SAFE_RADIUS),
    ...level.coins.map(key),
    key(level.key),
    ...(level.key2 ? [key(level.key2)] : []),
    key(exit),
  ]);
  for (const t of level.traps) {
    if (t.type === 'mummy') {
      for (let c = t.patrolCols[0]; c <= t.patrolCols[1]; c++) banned.add(tileKey(c, t.row));
    } else banned.add(key(t));
  }
  return banned;
}

describe('planDecor', () => {
  it('matches v2 tile for tile and kind for kind, outside the spawn zone and wall spikes', () => {
    // Fixture: v2's planDecor(map, levelSeed, avoid) with Game.js's avoid set. The spawn
    // zone and wall spikes (ADR 0003) are the 3D additions.
    for (const { index, seed, decor } of v2) {
      const level = generateLevel(index, seed);
      const spawn = tilesWithin(level.map, startTile(level.map), SPAWN_SAFE_RADIUS);
      for (const t of level.traps) if (t.type === 'wallSpike') spawn.add(key(t));
      const expected = decor.filter((d) => !spawn.has(key(d)));
      expect(expected.length, `level ${index} seed ${seed}`).toBeGreaterThan(10);
      const got = planDecor(level, seed).map(({ col, row, kind }) => ({ col, row, kind }));
      expect(got, `level ${index} seed ${seed}`).toEqual(expected);
    }
  });

  it('gives the same decor for the same seed, and different decor for another', () => {
    const level = generateLevel(1, 42);
    expect(planDecor(generateLevel(1, 42), 42)).toEqual(planDecor(level, 42));
    expect(planDecor(level, 43)).not.toEqual(planDecor(level, 42));
  });

  it('never touches a hazard, pickup, the critical path or the spawn zone', () => {
    for (const index of [0, 1, 3]) {
      for (const seed of SEEDS) {
        const level = generateLevel(index, seed);
        const banned = bannedTiles(level);
        for (const d of planDecor(level, seed)) {
          expect(banned.has(key(d)), `${index}/${seed} ${key(d)}`).toBe(false);
          expect(level.map[d.row]?.[d.col], `${key(d)} is plain floor`).toBe(0);
        }
      }
    }
  });

  it('hugs a wall: north if there is one, else west, else east; moss only under a north wall', () => {
    for (const seed of SEEDS) {
      const level = generateLevel(1, seed);
      for (const d of planDecor(level, seed)) {
        const n = wall(level, d.col, d.row - 1);
        const w = wall(level, d.col - 1, d.row);
        expect(d.side).toBe(n ? 'n' : w ? 'w' : 'e');
        if (d.side === 'e') expect(wall(level, d.col + 1, d.row)).toBe(true);
        if (d.kind === 'moss') expect(d.side).toBe('n');
      }
    }
  });

  it('is sparse, uses all four kinds, and keeps its jitter in [0, 1)', () => {
    const all = SEEDS.flatMap((seed) => planDecor(generateLevel(1, seed), seed));
    expect(new Set(all.map((d) => d.kind))).toEqual(new Set(DECOR_KINDS));
    expect(DECOR_KINDS).toEqual(['bones', 'rubble', 'moss', 'pot']);
    for (const seed of SEEDS.slice(0, 10)) {
      const level = generateLevel(1, seed);
      const floor = level.map.flat().filter((v) => v === 0).length;
      expect(planDecor(level, seed).length).toBeLessThan(floor * 0.12);
    }
    for (const d of all) {
      for (const v of [d.shift, d.turn]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(1);
      }
    }
  });

  it('leaves the level untouched (decor never feeds back into play)', () => {
    const level = generateLevel(1, 42);
    const before = JSON.stringify(level);
    planDecor(level, 42);
    expect(JSON.stringify(level)).toBe(before);
  });
});

describe('curtain stream isolation', () => {
  it('leaves planDecor unchanged with or without planCurtains at chance 1', () => {
    for (const seed of SEEDS) {
      const level = generateLevel(1, seed);
      const before = JSON.stringify(planDecor(level, seed));
      planCurtains(level, seed, 1);
      expect(JSON.stringify(planDecor(level, seed))).toBe(before);
    }
  });
});

describe('planProps', () => {
  it('is planDecor, and planSpans then planCurtains, at the chances given', () => {
    const chances = { spanChance: 0.2, curtainChance: 0.4 };
    for (const seed of SEEDS.slice(0, 12)) {
      const level = generateLevel(1 + (seed % 5), seed);
      const spans = planSpans(level, seed, 0.2);
      expect(planProps(level, seed, chances)).toEqual({
        decor: planDecor(level, seed),
        spans,
        curtains: planCurtains(level, seed, 0.4, spanAvoid(level), spans),
      });
    }
  });

  it('both planners honour an avoid set passed in', () => {
    const level = generateLevel(1, 42);
    const everywhere = decorAvoid(level);
    level.map.forEach((cells, row) => cells.forEach((_, col) => everywhere.add(tileKey(col, row))));
    expect(planDecor(level, 42, 1, everywhere)).toEqual([]);
    expect(planCurtains(level, 42, 1, everywhere)).toEqual([]);
    expect(planDecor(level, 42, undefined, decorAvoid(level))).toEqual(planDecor(level, 42));
  });
});

/** Levels 2–4 with every prop rolled at chance 1, and their wall spikes. */
const WALL_SPIKE_LEVELS = [2, 3, 4].flatMap((index) =>
  SEEDS.slice(0, 10).map((seed) => {
    const level = generateLevel(index, seed);
    const wallSpikes = level.traps.filter((t) => t.type === 'wallSpike');
    return { index, seed, level, wallSpikes };
  }),
);

describe('props and wall spikes', () => {
  it('has wall spikes to check', () => {
    expect(WALL_SPIKE_LEVELS.every((l) => l.wallSpikes.length > 0)).toBe(true);
  });

  it('keeps decor, spans and curtains off every wall spike', () => {
    for (const { index, seed, level, wallSpikes } of WALL_SPIKE_LEVELS) {
      const props = [
        ...planDecor(level, seed, 1),
        ...planSpans(level, seed, 1),
        ...planCurtains(level, seed, 1),
      ].map(key);
      for (const w of wallSpikes) {
        expect(props.includes(key(w)), `${index}/${seed} ${key(w)}`).toBe(false);
      }
    }
  });

  it('keeps spans and curtains off the tile south of every wall spike', () => {
    for (const { index, seed, level, wallSpikes } of WALL_SPIKE_LEVELS) {
      const vines = [...planSpans(level, seed, 1), ...planCurtains(level, seed, 1)].map(key);
      for (const w of wallSpikes) {
        const south = tileKey(w.col, w.row + 1);
        expect(vines.includes(south), `${index}/${seed} south of ${key(w)}`).toBe(false);
      }
    }
  });
});

const SPAN_LEVELS = [42, 1, 7, 123, 999].flatMap((seed) =>
  [0, 1].map((index) => ({ seed, index, level: generateLevel(index, seed) })),
);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('planSpans and planCurtains', () => {
  it('gives the same spans and curtains for the same level and seed', () => {
    for (const { level, seed } of SPAN_LEVELS) {
      expect(planSpans(level, seed)).toEqual(planSpans(level, seed));
      expect(planCurtains(level, seed)).toEqual(planCurtains(level, seed));
    }
  });

  it('puts spans only on plain floor with walls on two opposite sides', () => {
    for (const { level, seed } of SPAN_LEVELS) {
      for (const s of planSpans(level, seed)) {
        expect(level.map[s.row]?.[s.col]).toBe(0);
        if (s.axis === 'ns') {
          expect(wall(level, s.col, s.row - 1) && wall(level, s.col, s.row + 1)).toBe(true);
        } else {
          expect(wall(level, s.col - 1, s.row) && wall(level, s.col + 1, s.row)).toBe(true);
        }
      }
    }
  });

  it('never puts two spans on 4-neighbour tiles', () => {
    for (const { level, seed } of SPAN_LEVELS) {
      const tiles = new Set(planSpans(level, seed, 1).map(key));
      for (const s of planSpans(level, seed, 1)) {
        expect(tiles.has(tileKey(s.col + 1, s.row))).toBe(false);
        expect(tiles.has(tileKey(s.col, s.row + 1))).toBe(false);
      }
    }
  });

  it('keeps the overgrown density: 15-25 spans on average, 12-28 on every level', () => {
    const counts = SPAN_LEVELS.map(({ level, seed }) => planSpans(level, seed).length);
    expect(mean(counts), counts.join()).toBeGreaterThanOrEqual(15);
    expect(mean(counts), counts.join()).toBeLessThanOrEqual(25);
    for (const n of counts) {
      expect(n, counts.join()).toBeGreaterThanOrEqual(12);
      expect(n, counts.join()).toBeLessThanOrEqual(28);
    }
  });

  it('makes curtains common: 15-40 on average, at least the north-south span count', () => {
    const counts = SPAN_LEVELS.map(({ level, seed }) => {
      const n = planCurtains(level, seed).length;
      const ns = planSpans(level, seed).filter((s) => s.axis === 'ns').length;
      expect(n).toBeGreaterThanOrEqual(ns);
      return n;
    });
    expect(mean(counts), counts.join()).toBeGreaterThanOrEqual(15);
    expect(mean(counts), counts.join()).toBeLessThanOrEqual(40);
  });

  it('drops a curtain on the tile of every north-south span', () => {
    for (const { level, seed } of SPAN_LEVELS) {
      const curtains = new Set(planCurtains(level, seed).map(key));
      for (const s of planSpans(level, seed)) {
        if (s.axis === 'ns') expect(curtains.has(key(s)), key(s)).toBe(true);
      }
    }
  });

  it('puts curtains only on plain floor with a wall to the north', () => {
    for (const { level, seed } of SPAN_LEVELS) {
      for (const c of planCurtains(level, seed)) {
        expect(level.map[c.row]?.[c.col]).toBe(0);
        expect(wall(level, c.col, c.row - 1)).toBe(true);
      }
    }
  });

  it('keeps variants in range and jitter and shift in [0, 1)', () => {
    for (const { level, seed } of SPAN_LEVELS) {
      for (const s of planSpans(level, seed, 1)) {
        expect(Number.isInteger(s.variant)).toBe(true);
        expect(s.variant).toBeGreaterThanOrEqual(0);
        expect(s.variant).toBeLessThan(SPAN_VARIANTS);
        expect(s.jitter).toBeGreaterThanOrEqual(0);
        expect(s.jitter).toBeLessThan(1);
      }
      for (const c of planCurtains(level, seed, 1)) {
        expect(Number.isInteger(c.variant)).toBe(true);
        expect(c.variant).toBeGreaterThanOrEqual(0);
        expect(c.variant).toBeLessThan(CURTAIN_VARIANTS);
        for (const v of [c.jitter, c.shift]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThan(1);
        }
      }
    }
  });

  it('spanAvoid holds every hazard and pickup, and not the route or spawn', () => {
    const level = generateLevel(4, 42);
    const avoid = spanAvoid(level);
    for (const t of level.traps) {
      if (t.type === 'mummy') {
        for (let c = t.patrolCols[0]; c <= t.patrolCols[1]; c++) {
          expect(avoid.has(tileKey(c, t.row))).toBe(true);
        }
      } else expect(avoid.has(key(t))).toBe(true);
    }
    expect(level.key2).not.toBeNull();
    for (const k of [level.key, level.key2, ...level.coins]) {
      if (k) expect(avoid.has(key(k))).toBe(true);
    }
    expect(avoid.has(tileKey(level.exitCol, level.exitRow))).toBe(true);

    const start = startTile(level.map);
    const exit = { col: level.exitCol, row: level.exitRow };
    const route = criticalPath(level.map, start, level.key, level.key2, exit);
    expect([...route].some((k) => !avoid.has(k))).toBe(true);
    expect(avoid.has(key(start))).toBe(false);
  });

  it('at chance 1, no span or curtain touches an avoided tile', () => {
    const levels = [
      { level: generateLevel(4, 42), seed: 42 },
      ...SPAN_LEVELS.map(({ level, seed }) => ({ level, seed })),
    ];
    for (const { level, seed } of levels) {
      const avoid = spanAvoid(level);
      for (const p of [...planSpans(level, seed, 1), ...planCurtains(level, seed, 1)]) {
        expect(avoid.has(key(p)), key(p)).toBe(false);
      }
    }
  });

  it('contains every static trap type on the synthetic hazard-dense level', () => {
    const types = new Set(generateLevel(4, 42).traps.map((t) => t.type));
    for (const type of ['spike', 'flame', 'blade'] as const)
      expect(types.has(type), type).toBe(true);
  });

  it('keeps spans off the tile south of every avoided tile', () => {
    const levels = [
      { level: generateLevel(4, 42), seed: 42 },
      ...SPAN_LEVELS.map(({ level, seed }) => ({ level, seed })),
      ...SEEDS.slice(0, 10).map((seed) => ({ level: generateLevel(4, seed), seed })),
    ];
    for (const { level, seed } of levels) {
      const spans = new Set(planSpans(level, seed, 1).map(key));
      const held: string[] = [key({ col: level.exitCol, row: level.exitRow })];
      for (const t of level.traps) {
        if (t.type === 'mummy') {
          for (let c = t.patrolCols[0]; c <= t.patrolCols[1]; c++) held.push(tileKey(c, t.row));
        } else held.push(key(t));
      }
      for (const k of [level.key, level.key2, ...level.coins]) if (k) held.push(key(k));
      for (const k of held) {
        const [c, r] = k.split(',').map(Number) as [number, number];
        expect(spans.has(tileKey(c, r + 1)), `${k} south`).toBe(false);
      }
    }
  });

  it('lets spans cross the critical path', () => {
    const onRoute = SPAN_LEVELS.some(({ level, seed }) => {
      const start = startTile(level.map);
      const exit = { col: level.exitCol, row: level.exitRow };
      const route = criticalPath(level.map, start, level.key, level.key2, exit);
      return planSpans(level, seed).some((s) => route.has(key(s)));
    });
    expect(onRoute).toBe(true);
  });

  it('gives a dead end at most one span, on its open axis', () => {
    // (1, 2) is a dead end running east; (2, 1) is a one-tile stub north of (2, 2).
    const map = [
      [1, 1, 1, 1, 1],
      [1, 1, 0, 1, 1],
      [1, 0, 0, 1, 1],
      [1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1],
    ];
    const level: Level = {
      map,
      key: { col: 2, row: 2 },
      key2: null,
      traps: [],
      coins: [],
      exitCol: 2,
      exitRow: 2,
    };
    const spans = planSpans(level, 7, 1, new Set());
    // (1, 2) has walls north and south; (2, 1) has walls west and east; (2, 2) has neither pair.
    expect(spans.map((s) => `${key(s)}:${s.axis}`)).toEqual(['2,1:ew', '1,2:ns']);
    for (const s of spans) {
      if (s.axis === 'ns') {
        expect(wall(level, s.col, s.row - 1) && wall(level, s.col, s.row + 1)).toBe(true);
      } else {
        expect(wall(level, s.col - 1, s.row) && wall(level, s.col + 1, s.row)).toBe(true);
      }
    }
  });

  it('keeps the rng streams separate', () => {
    const streams = [DECOR_STREAM, CURTAIN_STREAM, SPAN_STREAM, 1000];
    for (const a of streams) {
      for (const b of streams) {
        if (a !== b) expect(Math.abs(a - b)).toBeGreaterThanOrEqual(MAP_COLS + MAP_ROWS);
      }
    }
    const level = generateLevel(1, 42);
    const seed = 42;
    const before = planDecor(level, seed);
    planSpans(level, seed, 1);
    planCurtains(level, seed, 1);
    expect(planDecor(level, seed)).toEqual(before);
    // The curtain chance never reaches the span stream.
    const spans = planSpans(level, seed);
    planCurtains(level, seed, 1, undefined, spans);
    expect(planSpans(level, seed)).toEqual(spans);
  });
});
