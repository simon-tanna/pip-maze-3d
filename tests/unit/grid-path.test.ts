import { describe, expect, it } from 'vitest';
import { createGridPathfinder, hasLineOfSight } from '@core/grid-path';
import type { TileMap } from '@core/generator';
import type { GridPos } from '@core/grid';
import generatorBaseline from '../fixtures/generator-baseline.json';
import gridPathBaseline from '../fixtures/grid-path-baseline.json';

// 0 floor, 1 wall. Rows are y (row), columns x (col).
const ROOM: TileMap = [
  [1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 1, 0, 1],
  [1, 0, 0, 0, 1, 0, 1],
  [1, 1, 1, 1, 1, 1, 1],
];

describe('path', () => {
  it('returns the tiles from `from` (exclusive) to `to` (inclusive), preferring same-row steps', () => {
    const pf = createGridPathfinder(ROOM);
    expect(pf.path({ col: 1, row: 1 }, { col: 5, row: 3 })).toEqual([
      { col: 2, row: 1 },
      { col: 3, row: 1 },
      { col: 4, row: 1 },
      { col: 5, row: 1 },
      { col: 5, row: 2 },
      { col: 5, row: 3 },
    ]);
  });

  it('returns [] when from and to are the same tile', () => {
    expect(createGridPathfinder(ROOM).path({ col: 1, row: 1 }, { col: 1, row: 1 })).toEqual([]);
  });

  it('returns null when the goal is walled off', () => {
    const pf = createGridPathfinder(ROOM);
    expect(pf.path({ col: 1, row: 1 }, { col: 3, row: 2 })).toBeNull(); // a wall tile
  });

  it('routes around tiles isBlocked vetoes', () => {
    const pf = createGridPathfinder(ROOM);
    // Blocking (3,1) cuts the top corridor; the only other way is none, so null.
    expect(
      pf.path({ col: 1, row: 1 }, { col: 5, row: 3 }, (c, r) => c === 3 && r === 1),
    ).toBeNull();
    // Blocking (1,2) leaves the top corridor: same route as unblocked.
    expect(pf.path({ col: 1, row: 1 }, { col: 5, row: 1 }, (c, r) => c === 1 && r === 2)).toEqual([
      { col: 2, row: 1 },
      { col: 3, row: 1 },
      { col: 4, row: 1 },
      { col: 5, row: 1 },
    ]);
  });

  it('never consults isBlocked for the goal (v2: the goal is exempt)', () => {
    const pf = createGridPathfinder(ROOM);
    const asked: string[] = [];
    const blockGoal = (c: number, r: number) => {
      asked.push(`${c},${r}`);
      return c === 3 && r === 1;
    };
    expect(pf.path({ col: 1, row: 1 }, { col: 3, row: 1 }, blockGoal)).toEqual([
      { col: 2, row: 1 },
      { col: 3, row: 1 },
    ]);
    expect(asked).not.toContain('3,1');
  });

  it('reuses its buffers across calls without leaking state', () => {
    const pf = createGridPathfinder(ROOM);
    expect(pf.path({ col: 1, row: 1 }, { col: 3, row: 1 }, () => true)).toBeNull();
    expect(pf.path({ col: 1, row: 1 }, { col: 3, row: 3 })).toEqual([
      { col: 1, row: 2 },
      { col: 1, row: 3 },
      { col: 2, row: 3 },
      { col: 3, row: 3 },
    ]);
  });
});

describe('distanceField', () => {
  it('gives BFS step counts from the origin, -1 for walls and unreachable tiles', () => {
    const map: TileMap = [
      [1, 1, 1, 1, 1, 1],
      [1, 0, 0, 1, 0, 1],
      [1, 0, 0, 1, 0, 1],
      [1, 1, 1, 1, 1, 1],
    ];
    const field = createGridPathfinder(map).distanceField({ col: 1, row: 1 });
    expect(field.at(1, 1)).toBe(0);
    expect(field.at(2, 1)).toBe(1);
    expect(field.at(1, 2)).toBe(1);
    expect(field.at(2, 2)).toBe(2);
    expect(field.at(0, 0)).toBe(-1); // wall
    expect(field.at(4, 1)).toBe(-1); // floor, sealed off
  });

  it('follows the maze, not the straight line', () => {
    const field = createGridPathfinder(ROOM).distanceField({ col: 1, row: 3 });
    expect(field.at(3, 3)).toBe(2);
    expect(field.at(5, 3)).toBe(8); // up, across the top, down
  });

  it('stays valid after later calls reuse the shared queue', () => {
    const pf = createGridPathfinder(ROOM);
    const field = pf.distanceField({ col: 1, row: 1 });
    pf.path({ col: 5, row: 3 }, { col: 1, row: 3 });
    pf.distanceField({ col: 5, row: 3 });
    expect(field.at(5, 3)).toBe(6);
  });
});

describe('hasLineOfSight', () => {
  const OPEN: TileMap = Array.from({ length: 9 }, () => Array<number>(9).fill(0));
  const at = (col: number, row: number) => ({ col, row });
  const withWalls = (...walls: [number, number][]): TileMap =>
    OPEN.map((row, r) =>
      row.map((v, c) => (walls.some(([wc, wr]) => wc === c && wr === r) ? 1 : v)),
    );

  it('sees along a clear row, column and diagonal', () => {
    expect(hasLineOfSight(OPEN, at(0, 4), at(5, 4), 5)).toBe(true);
    expect(hasLineOfSight(OPEN, at(4, 0), at(4, 5), 5)).toBe(true);
    expect(hasLineOfSight(OPEN, at(1, 1), at(4, 4), 5)).toBe(true);
  });

  it('never sees its own tile', () => {
    expect(hasLineOfSight(OPEN, at(3, 3), at(3, 3), 5)).toBe(false);
  });

  it('limits range by Euclidean distance, inclusive', () => {
    expect(hasLineOfSight(OPEN, at(0, 0), at(5, 0), 5)).toBe(true);
    expect(hasLineOfSight(OPEN, at(0, 0), at(6, 0), 5)).toBe(false);
    expect(hasLineOfSight(OPEN, at(0, 0), at(3, 4), 5)).toBe(true); // exactly 5
    expect(hasLineOfSight(OPEN, at(0, 0), at(4, 4), 5)).toBe(false); // ~5.66
  });

  it('is blocked by a wall between the two tiles', () => {
    const map = withWalls([2, 4]);
    expect(hasLineOfSight(map, at(0, 4), at(4, 4), 5)).toBe(false);
    expect(hasLineOfSight(map, at(0, 4), at(4, 2), 5)).toBe(true); // leaves row 4 before (2,4)
  });

  it('ignores walls at either end', () => {
    const map = withWalls([4, 4]);
    expect(hasLineOfSight(map, at(0, 4), at(4, 4), 5)).toBe(true);
  });

  it('cannot squeeze diagonally between two wall corners', () => {
    expect(hasLineOfSight(withWalls([2, 1], [1, 2]), at(1, 1), at(2, 2), 5)).toBe(false);
    // One corner open: the gap is passable.
    expect(hasLineOfSight(withWalls([2, 1]), at(1, 1), at(2, 2), 5)).toBe(true);
  });
});

// Recorded from v2's own grid-path.js on generator-baseline chambers
// (scripts/make-grid-path-fixtures.mjs). v2 ships no grid-path tests of its own.
describe('v2 parity on real chambers', () => {
  interface Entry {
    i: number;
    seed: number;
    paths: { from: GridPos; to: GridPos; blockTraps: boolean; route: GridPos[] | null }[];
    dist: number[];
    los: { from: GridPos; seen: string }[];
  }
  const maps = new Map(
    (
      generatorBaseline as {
        i: number;
        seed: number;
        map: TileMap;
        traps: GridPos[];
        exitCol: number;
        exitRow: number;
      }[]
    ).map((e) => [`${e.i}:${e.seed}`, e]),
  );

  it.each((gridPathBaseline as Entry[]).map((e) => [e.i, e.seed, e] as const))(
    'level %i seed %i: paths, distance field and LOS match v2',
    (_i, _seed, entry) => {
      const level = maps.get(`${entry.i}:${entry.seed}`);
      if (!level) throw new Error(`no generator-baseline map for ${entry.i}:${entry.seed}`);
      const { map } = level;
      const blocked = new Set(level.traps.map((t) => `${t.col},${t.row}`));
      blocked.add(`${level.exitCol},${level.exitRow}`);
      const onTrap = (c: number, r: number) => blocked.has(`${c},${r}`);
      const pf = createGridPathfinder(map);

      for (const p of entry.paths)
        expect(pf.path(p.from, p.to, p.blockTraps ? onTrap : null)).toEqual(p.route);

      const start = map.flatMap((row, r) =>
        row.flatMap((v, c) => (v === 2 ? [{ col: c, row: r }] : [])),
      );
      expect(start).toHaveLength(1);
      expect(start[0]).toEqual(entry.los[0]?.from); // the fixture's first LOS origin is start
      const field = pf.distanceField(entry.los[0]?.from ?? { col: 0, row: 0 });
      const dist: number[] = [];
      map.forEach((row, r) => row.forEach((_, c) => dist.push(field.at(c, r))));
      expect(dist).toEqual(entry.dist);

      for (const { from, seen } of entry.los) {
        let ours = '';
        map.forEach((row, r) =>
          row.forEach(
            (_, c) => (ours += hasLineOfSight(map, from, { col: c, row: r }, 5) ? '1' : '0'),
          ),
        );
        expect(ours).toBe(seen);
      }
    },
  );
});

describe('index', () => {
  it('flattens (col, row) row-major, matching v2', () => {
    const pf = createGridPathfinder(ROOM);
    expect(pf.index(0, 0)).toBe(0);
    expect(pf.index(6, 0)).toBe(6);
    expect(pf.index(0, 1)).toBe(7);
    expect(pf.index(3, 2)).toBe(17);
  });
});
