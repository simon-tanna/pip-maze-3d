/**
 * The wall spike post-pass (ADR 0003; spec: Simulation → Wall spike placement).
 */
import { describe, expect, it } from 'vitest';
import {
  addWallSpikes,
  generateLevel,
  isFair,
  REST_GAP,
  safeRoute,
  SPAWN_SAFE_RADIUS,
  tilesWithin,
} from '@core/generator';
import type { GeneratedLevel, Level, Trap, WallSpikeTrap } from '@core/generator';
import { tileKey } from '@core/grid';
import baseline from '../fixtures/generator-baseline.json';

// v2's own seed set for property tests (tests/generator-coins.test.mjs).
const SEEDS = Array.from({ length: 60 }, (_, n) => n * 7919 + 1);
const key = (t: { col: number; row: number }) => tileKey(t.col, t.row);
const wall = (l: GeneratedLevel, col: number, row: number) => (l.map[row]?.[col] ?? 1) === 1;
const isWallSpike = (t: Trap): t is WallSpikeTrap => t.type === 'wallSpike';

/** Level 2–4 (index, seed) pairs: the baseline's, then v2's property seeds. */
const CASES: [number, number][] = [
  ...baseline.filter((b) => b.i >= 2 && b.i <= 4).map((b): [number, number] => [b.i, b.seed]),
  ...[2, 3, 4].flatMap((i) => SEEDS.map((s): [number, number] => [i, s])),
];
const levels = new Map<string, GeneratedLevel>();
/** `generateLevel(i, seed)`, generated once per file. */
function level(i: number, seed: number): GeneratedLevel {
  const k = `${i}/${seed}`;
  const l = levels.get(k) ?? generateLevel(i, seed);
  levels.set(k, l);
  return l;
}

function patrolTiles(l: GeneratedLevel): Set<string> {
  const out = new Set<string>();
  for (const t of l.traps)
    if (t.type === 'mummy')
      for (let c = t.patrolCols[0]; c <= t.patrolCols[1]; c++) out.add(tileKey(c, t.row));
  return out;
}

function patrolMargins(l: GeneratedLevel): Set<string> {
  const out = new Set<string>();
  for (const t of l.traps)
    if (t.type === 'mummy')
      for (let r = t.row - 1; r <= t.row + 1; r++)
        for (let c = t.patrolCols[0] - 1; c <= t.patrolCols[1] + 1; c++) out.add(tileKey(c, r));
  return out;
}

function stops(l: GeneratedLevel) {
  return [
    { col: 1, row: 1 },
    l.key,
    ...(l.key2 ? [l.key2] : []),
    { col: l.exitCol, row: l.exitRow },
  ];
}

describe('wall spike placement on levels 2–4', () => {
  it('places one wall spike per floor spike, each a walled corridor tile of its axis', () => {
    for (const [i, seed] of CASES) {
      const l = level(i, seed);
      const where = `level ${i} seed ${seed}`;
      const wallSpikes = l.traps.filter(isWallSpike);
      const floorSpikes = l.traps.filter((t) => t.type === 'spike');
      expect(l.wallSpikesDropped, where).toBe(false);
      expect(floorSpikes.length, where).toBeGreaterThan(0);
      expect(wallSpikes.length, where).toBe(floorSpikes.length);
      for (const w of wallSpikes) {
        expect(l.map[w.row]?.[w.col], `${where} ${key(w)}`).toBe(0);
        const ns = wall(l, w.col, w.row - 1) && wall(l, w.col, w.row + 1);
        const ew = wall(l, w.col - 1, w.row) && wall(l, w.col + 1, w.row);
        expect(w.axis === 'ns' ? ns : ew, `${where} ${key(w)} ${w.axis}`).toBe(true);
      }
    }
  });

  it('keeps every wall spike off other hazards, pickups, the spawn zone and mummy patrols', () => {
    for (const [i, seed] of CASES) {
      const l = level(i, seed);
      const where = `level ${i} seed ${seed}`;
      const statics = l.traps.filter((t) => t.type !== 'mummy');
      const tiles = statics.map(key);
      expect(new Set(tiles).size, `${where}: two hazards on one tile`).toBe(tiles.length);
      const spawn = tilesWithin(l.map, { col: 1, row: 1 }, SPAWN_SAFE_RADIUS);
      const pickups = new Set([...stops(l), ...l.coins].map(key));
      const margins = patrolMargins(l);
      const others = (w: WallSpikeTrap) => new Set(statics.filter((t) => t !== w).map(key));
      for (const w of l.traps.filter(isWallSpike)) {
        const at = `${where} ${key(w)}`;
        expect(spawn.has(key(w)), `${at}: in the spawn zone`).toBe(false);
        expect(pickups.has(key(w)), `${at}: on a key, coin, start or chest`).toBe(false);
        expect(margins.has(key(w)), `${at}: in a patrol margin`).toBe(false);
        const near = others(w);
        for (const [dc, dr] of [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ] as const) {
          expect(near.has(tileKey(w.col + dc, w.row + dr)), `${at}: next to a hazard`).toBe(false);
        }
      }
    }
  });

  it('puts Math.round(0.6 · count) on the route when room allows, keeps REST_GAP and stays fair', () => {
    let full = 0;
    for (const [i, seed] of CASES) {
      const l = level(i, seed);
      const where = `level ${i} seed ${seed}`;
      const fair = isFair(l);
      if (!fair.fair) throw new Error(`${where}: ${fair.reason}`);
      const route = safeRoute(l.map, stops(l), patrolTiles(l)) ?? [];
      const onRoute = new Set(route.map(([c, r]) => tileKey(c, r)));
      const wallSpikes = l.traps.filter(isWallSpike);
      const placed = wallSpikes.filter((w) => onRoute.has(key(w))).length;
      const target = Math.round(0.6 * wallSpikes.length);
      expect(placed, where).toBeLessThanOrEqual(wallSpikes.length);
      expect(placed, where).toBeGreaterThanOrEqual(Math.min(target, 1));
      if (placed === target) full++;
      // REST_GAP, measured as hasRest does: through route-visit indices.
      const hazards = new Set(l.traps.filter((t) => t.type !== 'mummy').map(key));
      let last = -1;
      route.forEach((t, n) => {
        const k = tileKey(t[0], t[1]);
        if (!hazards.has(k)) return;
        const prev = route[last];
        if (last >= 0 && prev && tileKey(prev[0], prev[1]) !== k)
          expect(n - last - 1, `${where}: rest before ${k}`).toBeGreaterThanOrEqual(REST_GAP);
        last = n;
      });
    }
    // "When room allows": on-route room runs out only on crowded routes.
    expect(full / CASES.length).toBeGreaterThan(0.9);
  });
});

describe('addWallSpikes', () => {
  // An open room whose only tiles walled on one axis are two one-tile dead ends,
  // (4,4) and (9,4), with five floor spikes asking for five wall spikes.
  const ROOM: Level = {
    map: [
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 1],
      [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      [1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ],
    key: { col: 6, row: 1 },
    key2: null,
    traps: [
      { type: 'spike', col: 2, row: 3 },
      { type: 'spike', col: 6, row: 3 },
      { type: 'spike', col: 11, row: 3 },
      { type: 'spike', col: 7, row: 3 },
      { type: 'spike', col: 11, row: 2 },
    ],
    coins: [],
    exitCol: 11,
    exitRow: 1,
  };

  it('places as many as fit when fewer tiles are eligible than the count', () => {
    expect(isFair(ROOM).fair).toBe(true);
    const l = addWallSpikes(ROOM, 7);
    expect(l.wallSpikesDropped).toBe(false);
    expect(l.traps.slice(0, ROOM.traps.length)).toEqual(ROOM.traps);
    expect(l.traps.filter(isWallSpike).sort((a, b) => a.col - b.col)).toEqual([
      { type: 'wallSpike', col: 4, row: 4, axis: 'ew' },
      { type: 'wallSpike', col: 9, row: 4, axis: 'ew' },
    ]);
  });

  it('places none on a level without floor spikes', () => {
    const l = addWallSpikes({ ...ROOM, traps: [] }, 7);
    expect(l.traps).toEqual([]);
    expect(l.wallSpikesDropped).toBe(false);
  });

  it('leaves levels 0–1 exactly as v2 builds them', () => {
    for (const [i, seed] of [0, 1].flatMap((i) => SEEDS.slice(0, 10).map((s) => [i, s] as const))) {
      expect(generateLevel(i, seed).traps.some(isWallSpike), `level ${i} seed ${seed}`).toBe(false);
    }
  });
});
