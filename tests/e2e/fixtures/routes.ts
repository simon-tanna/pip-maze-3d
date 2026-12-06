/**
 * The shared e2e fixture's data: one pinned base seed and, for each slice level 0–4, a
 * route start → key (→ key2) → chest as press sequences, with a coin leg wherever a coin
 * lies on the way (levels 0 and 1 start with one). Every e2e spec walks these.
 * Level i's seed is `levelSeed(42, i)`, so each route serves both a pinned
 * `?seed=<seed>&level=i` boot and an unpinned base-seed-42 run that reaches level i.
 * Kept free of Playwright imports so `tests/unit/e2e-routes.test.ts` can replay them on
 * the real generator and simulation (it fails if a route stops matching the level).
 *
 * Legs avoid other pickups. They avoid hazards where the maze allows; `hazards` lists
 * the ones a leg can't avoid, so specs written before a hazard is lethal call
 * `game.hazardsOff(true)` (or time the crossing) once tickets 07 and 08 land.
 */
import type { Dir } from '../../../src/core/grid-input';

export type Move = readonly [dir: Dir, tiles: number];

export interface Tile {
  col: number;
  row: number;
}

export interface Leg {
  /** `key2` is the second key (levels 3–4): hidden until key 1 is collected. */
  to: 'coin' | 'key' | 'key2' | 'chest';
  /** Where the leg ends: the pickup's tile. */
  tile: Tile;
  moves: readonly Move[];
  /** Hazard tiles the leg walks through, `type@col,row`. */
  hazards: readonly string[];
}

export interface Route {
  level: number;
  /** The level's own seed. `?seed=<seed>&level=<level>` reproduces it as-is. */
  seed: number;
  /** URL query that boots straight into this level. */
  query: string;
  start: Tile;
  /** A direction that is a wall from the start tile. */
  wallFromStart: Dir;
  legs: readonly Leg[];
  /** From the coin leg's end to the chest without the key (the locked-chest toast). */
  chestWithoutKey?: { moves: readonly Move[]; hazards: readonly string[] };
  /**
   * From the key leg's end to the tile beside `flame`, crossing no hazard or pickup;
   * one step `step` then lands on the flame (the dual-key death on level 3).
   */
  keyToFlame?: { moves: readonly Move[]; flame: Tile; step: Dir };
}

/** The run's pinned base seed. Level 1's seed is `levelSeed(BASE_SEED, 1)`. */
export const BASE_SEED = 42;

export const LEVEL_0: Route = {
  level: 0,
  seed: BASE_SEED,
  query: `?seed=${BASE_SEED}&level=0`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    { to: 'coin', tile: { col: 4, row: 1 }, moves: [['east', 3]], hazards: [] },
    {
      to: 'key',
      tile: { col: 15, row: 3 },
      moves: [
        ['west', 1],
        ['south', 8],
        ['west', 2],
        ['south', 2],
        ['east', 6],
        ['north', 2],
        ['east', 4],
        ['north', 2],
        ['east', 4],
        ['north', 4],
      ],
      hazards: [],
    },
    {
      to: 'chest',
      tile: { col: 35, row: 8 },
      moves: [
        ['south', 4],
        ['west', 4],
        ['south', 2],
        ['west', 2],
        ['south', 2],
        ['east', 12],
        ['north', 10],
        ['east', 14],
        ['south', 7],
      ],
      hazards: ['blade@24,1'],
    },
  ],
  chestWithoutKey: {
    moves: [
      ['west', 1],
      ['south', 8],
      ['west', 2],
      ['south', 2],
      ['east', 6],
      ['south', 2],
      ['east', 12],
      ['north', 2],
      ['east', 2],
      ['north', 10],
      ['east', 14],
      ['south', 7],
    ],
    hazards: ['blade@24,1'],
  },
};

/** Level 1 of the pinned run (seed `levelSeed(42, 1)`). */
export const LEVEL_1: Route = {
  level: 1,
  seed: 2067236868,
  query: `?seed=2067236868&level=1`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'coin',
      tile: { col: 17, row: 1 },
      moves: [
        ['south', 2],
        ['east', 4],
        ['north', 2],
        ['east', 12],
      ],
      hazards: ['blade@4,3', 'flame@5,1', 'flame@8,1', 'flame@13,1'],
    },
    {
      to: 'key',
      tile: { col: 18, row: 3 },
      moves: [
        ['south', 2],
        ['east', 1],
      ],
      hazards: [],
    },
    {
      to: 'chest',
      tile: { col: 37, row: 10 },
      moves: [
        ['east', 1],
        ['south', 2],
        ['west', 4],
        ['south', 4],
        ['east', 4],
        ['south', 2],
        ['east', 4],
        ['north', 6],
        ['east', 2],
        ['north', 2],
        ['east', 4],
        ['south', 2],
        ['east', 2],
        ['north', 4],
        ['east', 2],
        ['south', 2],
        ['east', 4],
        ['south', 7],
      ],
      hazards: [],
    },
  ],
};

/**
 * Level 2 of the pinned run (seed `levelSeed(42, 2)`): the first level with floor spikes
 * (spike@25,9 and spike@33,10, neither on this route).
 */
export const LEVEL_2: Route = {
  level: 2,
  seed: 4231632130,
  query: `?seed=4231632130&level=2`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'key',
      tile: { col: 17, row: 5 },
      moves: [
        ['south', 2],
        ['east', 12],
        ['north', 2],
        ['east', 2],
        ['south', 4],
        ['east', 2],
      ],
      hazards: ['flame@3,3', 'flame@15,1', 'flame@15,4'],
    },
    {
      to: 'chest',
      tile: { col: 35, row: 2 },
      moves: [
        ['west', 2],
        ['north', 4],
        ['east', 4],
        ['south', 4],
        ['east', 2],
        ['north', 4],
        ['east', 2],
        ['south', 10],
        ['east', 2],
        ['south', 2],
        ['east', 4],
        ['north', 2],
        ['east', 2],
        ['north', 2],
        ['east', 1],
        ['north', 1],
        ['east', 2],
        ['north', 1],
        ['east', 1],
        ['north', 2],
        ['east', 2],
        ['north', 4],
        ['west', 2],
        ['south', 1],
      ],
      hazards: ['flame@15,4', 'flame@15,1', 'wallSpike@35,6'],
    },
  ],
};

/** Level 3 of the pinned run (seed `levelSeed(42, 3)`): the first with two keys. */
export const LEVEL_3: Route = {
  level: 3,
  seed: 3169330198,
  query: `?seed=3169330198&level=3`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'key',
      tile: { col: 16, row: 13 },
      moves: [
        ['east', 4],
        ['south', 2],
        ['west', 2],
        ['south', 2],
        ['east', 14],
        ['north', 2],
        ['east', 2],
        ['south', 4],
        ['west', 2],
        ['south', 6],
        ['west', 1],
      ],
      hazards: ['wallSpike@4,5', 'spike@7,5'],
    },
    {
      to: 'key2',
      tile: { col: 32, row: 13 },
      moves: [
        ['east', 1],
        ['north', 6],
        ['east', 2],
        ['north', 4],
        ['east', 8],
        ['south', 2],
        ['east', 2],
        ['south', 8],
        ['east', 3],
      ],
      hazards: [],
    },
    {
      to: 'coin',
      tile: { col: 37, row: 9 },
      moves: [
        ['west', 3],
        ['north', 6],
        ['east', 4],
        ['south', 4],
        ['east', 2],
        ['south', 2],
        ['east', 2],
        ['north', 4],
      ],
      hazards: ['wallSpike@36,13', 'flame@37,10'],
    },
    {
      to: 'chest',
      tile: { col: 36, row: 1 },
      moves: [
        ['north', 2],
        ['west', 2],
        ['north', 4],
        ['east', 2],
        ['north', 2],
        ['west', 1],
      ],
      hazards: ['blade@36,7', 'wallSpike@35,5'],
    },
  ],
  keyToFlame: {
    moves: [
      ['west', 1],
      ['north', 3],
    ],
    flame: { col: 15, row: 9 },
    step: 'north',
  },
};

/**
 * Level 4 of the pinned run (seed `levelSeed(42, 4)`): two keys and the mummy, whose
 * patrol (cols 14–17 of row 1) this route never enters. Its coin legs are coins the way
 * to key 2 can't avoid.
 */
export const LEVEL_4: Route = {
  level: 4,
  seed: 2633099776,
  query: `?seed=2633099776&level=4`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'key',
      tile: { col: 13, row: 10 },
      moves: [
        ['south', 2],
        ['east', 8],
        ['south', 2],
        ['west', 2],
        ['south', 4],
        ['east', 2],
        ['north', 2],
        ['east', 2],
        ['south', 2],
        ['east', 2],
        ['south', 1],
      ],
      hazards: ['blade@3,3', 'blade@7,3', 'spike@7,5', 'flame@13,9'],
    },
    { to: 'coin', tile: { col: 13, row: 11 }, moves: [['south', 1]], hazards: [] },
    {
      to: 'coin',
      tile: { col: 19, row: 13 },
      moves: [
        ['south', 2],
        ['east', 6],
      ],
      hazards: ['flame@13,12', 'flame@15,13', 'wallSpike@18,13'],
    },
    {
      to: 'key2',
      tile: { col: 25, row: 13 },
      moves: [
        ['north', 2],
        ['east', 4],
        ['south', 2],
        ['east', 2],
      ],
      hazards: ['flame@19,11', 'wallSpike@22,11', 'flame@23,13'],
    },
    {
      to: 'chest',
      tile: { col: 37, row: 11 },
      moves: [
        ['east', 2],
        ['north', 4],
        ['east', 4],
        ['north', 2],
        ['east', 2],
        ['north', 2],
        ['east', 4],
        ['south', 2],
        ['west', 2],
        ['south', 4],
        ['east', 2],
      ],
      hazards: ['blade@26,13', 'flame@36,7'],
    },
  ],
};

export const ROUTES = [LEVEL_0, LEVEL_1, LEVEL_2, LEVEL_3, LEVEL_4] as const;

/** The leg that ends on the chest (always the last). */
export function chestLeg(route: Route): Leg {
  const leg = route.legs.at(-1);
  if (leg?.to !== 'chest') throw new Error(`level ${route.level}: the last leg isn't the chest`);
  return leg;
}

/**
 * `query` (a route's, or `''` for an unpinned run) plus the dev-only `?last=N`, so the
 * end card follows level N instead of level 4: `game.boot(withLast(LEVEL_1, 1))`.
 */
export function withLast(route: Route | string, last: number): string {
  const query = typeof route === 'string' ? route : route.query;
  return `${query}${query.includes('?') ? '&' : '?'}last=${last}`;
}

/**
 * Every move of a route, up to and including the (first) leg that ends at `upTo`.
 * `'key'` stops on key 1; `'key2'` on key 2.
 */
export function routeMoves(route: Route, upTo: Leg['to'] = 'chest'): Move[] {
  const end = route.legs.findIndex((l) => l.to === upTo);
  if (end < 0) throw new Error(`level ${route.level} has no ${upTo} leg`);
  return route.legs.slice(0, end + 1).flatMap((l) => l.moves);
}

export type WalkOp =
  | { op: 'press' | 'release'; dir: Dir }
  | { op: 'advance'; ms: number }
  /** Run updates until any hit-stop (a key pickup's skipped ticks) is over. */
  | { op: 'settle' };

/** v2's 120 ms step (`STEP_MS` in src/core/step.ts). */
const STEP_MS = 120;

/**
 * The press/advance plan that walks `moves` exactly, from an idle hero on the paused sim.
 * Hold-to-walk: the press starts step 1 at once; steps chain every 120 ms, so after
 * `120 (n − 1) + 1` ms step n has started and step n + 1 hasn't (a tick is 16.7 ms).
 * Release, then 120 ms more lands it. Two renders per run, however long. Each move starts
 * with `settle`: a leg that ended on a key leaves a hit-stop, and a press inside it waits.
 */
export function walkOps(moves: readonly Move[]): WalkOp[] {
  return moves.flatMap(([dir, n]): WalkOp[] => [
    { op: 'settle' },
    { op: 'press', dir },
    { op: 'advance', ms: STEP_MS * (n - 1) + 1 },
    { op: 'release', dir },
    { op: 'advance', ms: STEP_MS },
  ]);
}
