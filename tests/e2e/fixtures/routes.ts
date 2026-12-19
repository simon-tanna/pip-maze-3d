/**
 * The shared e2e fixture's data: one pinned base seed and, for each level 0–10, a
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
  /** `key2` is the second key (levels 3 and up): hidden until key 1 is collected. */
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

/**
 * Level 5 of the pinned run (seed `levelSeed(42, 5)`): two keys and 2 mummies, patrolling
 * cols 7–10 of row 1; cols 22–25 of row 13. Found by a search that steers off hazards and
 * patrols; specs walk it under `hazardsOff(true)`.
 */
export const LEVEL_5: Route = {
  level: 5,
  seed: 3022023119,
  query: `?seed=3022023119&level=5`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'key',
      tile: { col: 17, row: 5 },
      moves: [
        ['east', 4],
        ['south', 2],
        ['east', 2],
        ['south', 2],
        ['east', 2],
        ['south', 2],
        ['east', 2],
        ['north', 2],
        ['east', 2],
        ['north', 4],
        ['east', 2],
        ['south', 4],
        ['east', 2],
      ],
      hazards: ['blade@4,1', 'flame@8,5', 'flame@13,2'],
    },
    {
      to: 'key2',
      tile: { col: 31, row: 1 },
      moves: [
        ['east', 8],
        ['north', 4],
        ['east', 2],
        ['south', 2],
        ['east', 2],
        ['north', 2],
        ['east', 2],
      ],
      hazards: [
        'flame@18,5',
        'wallSpike@23,5',
        'spike@25,4',
        'flame@25,1',
        'wallSpike@27,2',
        'flame@29,1',
      ],
    },
    {
      to: 'coin',
      tile: { col: 36, row: 11 },
      moves: [
        ['south', 4],
        ['east', 6],
        ['south', 6],
        ['west', 1],
      ],
      hazards: ['spike@31,2', 'spike@31,5', 'wallSpike@34,5', 'spike@37,10'],
    },
    {
      to: 'chest',
      tile: { col: 35, row: 8 },
      moves: [
        ['west', 1],
        ['north', 3],
      ],
      hazards: ['flame@35,10'],
    },
  ],
};

/**
 * Level 6 of the pinned run (seed `levelSeed(42, 6)`): two keys and 3 mummies, patrolling
 * cols 13–16 of row 7; cols 1–3 of row 11; cols 22–24 of row 3. Found by a search that
 * steers off hazards and patrols; specs walk it under `hazardsOff(true)`.
 */
export const LEVEL_6: Route = {
  level: 6,
  seed: 4147109576,
  query: `?seed=4147109576&level=6`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'key',
      tile: { col: 11, row: 13 },
      moves: [
        ['east', 4],
        ['south', 2],
        ['east', 2],
        ['south', 3],
        ['east', 2],
        ['south', 5],
        ['west', 2],
        ['south', 2],
        ['east', 4],
      ],
      hazards: ['spike@6,3', 'flame@9,10', 'spike@7,11', 'blade@9,13'],
    },
    {
      to: 'key2',
      tile: { col: 23, row: 9 },
      moves: [
        ['east', 2],
        ['north', 4],
        ['east', 2],
        ['north', 2],
        ['east', 8],
        ['south', 2],
      ],
      hazards: ['flame@13,11'],
    },
    {
      to: 'chest',
      tile: { col: 35, row: 1 },
      moves: [
        ['south', 4],
        ['east', 8],
        ['north', 8],
        ['east', 6],
        ['north', 4],
        ['west', 2],
      ],
      hazards: ['flame@23,11', 'flame@37,3'],
    },
  ],
};

/**
 * Level 7 of the pinned run (seed `levelSeed(42, 7)`): two keys and 4 mummies, patrolling
 * cols 31–33 of row 5; cols 33–37 of row 9; cols 7–9 of row 7; cols 7–11 of row 5. Found by
 * a search that steers off hazards and patrols; specs walk it under `hazardsOff(true)`.
 */
export const LEVEL_7: Route = {
  level: 7,
  seed: 2389943594,
  query: `?seed=2389943594&level=7`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'key',
      tile: { col: 7, row: 9 },
      moves: [
        ['east', 4],
        ['south', 4],
        ['west', 2],
        ['north', 2],
        ['west', 2],
        ['south', 4],
        ['east', 2],
        ['south', 6],
        ['east', 4],
        ['north', 4],
      ],
      hazards: [
        'blade@4,1',
        'flame@5,4',
        'spike@2,3',
        'flame@1,5',
        'spike@2,7',
        'flame@3,11',
        'wallSpike@4,13',
        'flame@7,13',
      ],
    },
    {
      to: 'coin',
      tile: { col: 13, row: 7 },
      moves: [
        ['south', 2],
        ['east', 4],
        ['south', 2],
        ['east', 4],
        ['north', 4],
        ['west', 2],
        ['north', 2],
      ],
      hazards: [],
    },
    {
      to: 'key2',
      tile: { col: 16, row: 1 },
      moves: [
        ['east', 4],
        ['south', 2],
        ['east', 2],
        ['north', 4],
        ['west', 4],
        ['north', 2],
        ['west', 2],
        ['north', 2],
        ['east', 3],
      ],
      hazards: ['wallSpike@14,7', 'spike@15,5', 'wallSpike@14,3', 'blade@14,1'],
    },
    { to: 'coin', tile: { col: 17, row: 1 }, moves: [['east', 1]], hazards: [] },
    {
      to: 'chest',
      tile: { col: 37, row: 1 },
      moves: [
        ['south', 2],
        ['east', 2],
        ['north', 2],
        ['east', 14],
        ['south', 2],
        ['east', 2],
        ['south', 4],
        ['east', 2],
        ['north', 6],
      ],
      hazards: ['spike@18,3', 'spike@21,1', 'flame@24,1', 'wallSpike@28,1', 'blade@31,1'],
    },
  ],
};

/**
 * Level 8 of the pinned run (seed `levelSeed(42, 8)`): two keys and 5 mummies, patrolling
 * cols 17–21 of row 5; cols 35–37 of row 13; cols 10–15 of row 3; cols 1–5 of row 11; cols
 * 25–27 of row 6. Found by a search that steers off hazards and patrols; specs walk it
 * under `hazardsOff(true)`.
 */
export const LEVEL_8: Route = {
  level: 8,
  seed: 2865258943,
  query: `?seed=2865258943&level=8`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'key',
      tile: { col: 8, row: 1 },
      moves: [
        ['south', 4],
        ['east', 2],
        ['south', 4],
        ['east', 2],
        ['north', 4],
        ['east', 2],
        ['north', 2],
        ['west', 4],
        ['north', 2],
        ['east', 5],
      ],
      hazards: [
        'wallSpike@1,4',
        'flame@3,6',
        'flame@3,9',
        'flame@5,7',
        'wallSpike@6,5',
        'spike@5,3',
        'flame@3,2',
        'flame@5,1',
      ],
    },
    {
      to: 'key2',
      tile: { col: 31, row: 1 },
      moves: [
        ['east', 5],
        ['south', 2],
        ['east', 2],
        ['south', 4],
        ['west', 4],
        ['south', 2],
        ['west', 2],
        ['north', 2],
        ['west', 2],
        ['south', 4],
        ['east', 2],
        ['south', 2],
        ['east', 2],
        ['north', 2],
        ['east', 4],
        ['south', 2],
        ['east', 2],
        ['north', 2],
        ['east', 6],
        ['north', 2],
        ['east', 10],
        ['north', 2],
        ['west', 2],
        ['north', 2],
        ['east', 2],
        ['north', 4],
        ['west', 2],
      ],
      hazards: [
        'flame@11,1',
        'mummy@13,3',
        'flame@7,10',
        'wallSpike@28,9',
        'spike@31,6',
        'spike@33,4',
      ],
    },
    {
      to: 'chest',
      tile: { col: 36, row: 1 },
      moves: [
        ['east', 2],
        ['south', 4],
        ['west', 2],
        ['south', 2],
        ['east', 2],
        ['south', 2],
        ['east', 4],
        ['north', 8],
        ['west', 1],
      ],
      hazards: ['spike@33,4', 'spike@31,6', 'spike@37,7', 'wallSpike@37,4', 'flame@37,1'],
    },
  ],
};

export const LEVEL_9: Route = {
  level: 9,
  seed: 3006306691,
  query: `?seed=3006306691&level=9`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'coin',
      tile: { col: 3, row: 7 },
      moves: [
        ['south', 2],
        ['east', 2],
        ['south', 4],
      ],
      hazards: ['spike@2,3', 'flame@3,6'],
    },
    {
      to: 'coin',
      tile: { col: 7, row: 8 },
      moves: [
        ['east', 4],
        ['south', 1],
      ],
      hazards: ['flame@6,7'],
    },
    {
      to: 'key',
      tile: { col: 7, row: 11 },
      moves: [
        ['south', 1],
        ['west', 6],
        ['south', 4],
        ['east', 4],
        ['north', 2],
        ['east', 2],
      ],
      hazards: ['flame@7,9', 'spike@4,9', 'spike@1,9', 'blade@2,13', 'wallSpike@5,12'],
    },
    {
      to: 'key2',
      tile: { col: 22, row: 5 },
      moves: [
        ['east', 4],
        ['north', 2],
        ['west', 2],
        ['north', 5],
        ['east', 2],
        ['south', 1],
        ['east', 2],
        ['north', 2],
        ['east', 4],
        ['north', 2],
        ['east', 8],
        ['south', 4],
        ['east', 2],
        ['north', 2],
        ['east', 2],
        ['north', 2],
        ['east', 4],
        ['south', 6],
        ['west', 6],
        ['south', 2],
        ['west', 4],
        ['north', 4],
        ['west', 1],
      ],
      hazards: [
        'flame@8,11',
        'wallSpike@9,8',
        'mummy@9,5',
        'wallSpike@19,1',
        'spike@23,1',
        'mummy@26,5',
        'spike@29,3',
        'flame@33,3',
        'flame@27,8',
        'spike@23,9',
        'spike@23,5',
      ],
    },
    {
      to: 'chest',
      tile: { col: 37, row: 4 },
      moves: [
        ['east', 1],
        ['south', 4],
        ['east', 4],
        ['north', 2],
        ['east', 6],
        ['north', 2],
        ['east', 4],
        ['north', 1],
      ],
      hazards: ['spike@23,5', 'spike@23,9', 'flame@27,8', 'flame@35,5'],
    },
  ],
};

export const LEVEL_10: Route = {
  level: 10,
  seed: 2331026852,
  query: `?seed=2331026852&level=10`,
  start: { col: 1, row: 1 },
  wallFromStart: 'north',
  legs: [
    {
      to: 'key',
      tile: { col: 7, row: 13 },
      moves: [
        ['south', 2],
        ['east', 8],
        ['south', 2],
        ['west', 8],
        ['south', 8],
        ['east', 2],
        ['north', 2],
        ['east', 2],
        ['south', 2],
        ['east', 2],
      ],
      hazards: [
        'spike@3,3',
        'wallSpike@6,3',
        'flame@9,3',
        'blade@6,5',
        'wallSpike@3,5',
        'wallSpike@1,6',
        'flame@1,10',
        'flame@1,13',
        'flame@3,12',
        'spike@5,11',
      ],
    },
    {
      to: 'coin',
      tile: { col: 13, row: 9 },
      moves: [
        ['north', 3],
        ['east', 4],
        ['north', 1],
        ['east', 2],
      ],
      hazards: ['blade@12,9'],
    },
    {
      to: 'key2',
      tile: { col: 21, row: 11 },
      moves: [
        ['south', 4],
        ['east', 2],
        ['north', 2],
        ['east', 2],
        ['south', 2],
        ['east', 2],
        ['north', 2],
        ['east', 2],
      ],
      hazards: ['flame@13,13', 'spike@17,11', 'spike@19,11'],
    },
    {
      to: 'chest',
      tile: { col: 37, row: 11 },
      moves: [
        ['south', 2],
        ['east', 2],
        ['north', 2],
        ['east', 2],
        ['south', 2],
        ['east', 8],
        ['north', 2],
        ['east', 2],
        ['south', 2],
        ['east', 2],
        ['north', 2],
      ],
      hazards: [
        'flame@23,13',
        'flame@25,11',
        'wallSpike@26,13',
        'spike@33,11',
        'spike@35,13',
        'flame@37,12',
      ],
    },
  ],
};

export const ROUTES = [
  LEVEL_0,
  LEVEL_1,
  LEVEL_2,
  LEVEL_3,
  LEVEL_4,
  LEVEL_5,
  LEVEL_6,
  LEVEL_7,
  LEVEL_8,
  LEVEL_9,
  LEVEL_10,
] as const;

/** The leg that ends on the chest (always the last). */
export function chestLeg(route: Route): Leg {
  const leg = route.legs.at(-1);
  if (leg?.to !== 'chest') throw new Error(`level ${route.level}: the last leg isn't the chest`);
  return leg;
}

/**
 * `query` (a route's, or `''` for an unpinned run) plus the dev-only `?last=N`, so the
 * Final Win follows level N instead of the last level: `game.boot(withLast(LEVEL_1, 1))`.
 */
export function withLast(route: Route | string, last: number): string {
  const query = typeof route === 'string' ? route : route.query;
  return `${query}${query.includes('?') ? '&' : '?'}last=${last}`;
}

/**
 * `query` (a route's, a raw one, or `''` for an unpinned run) plus the dev-only `?shell=off`,
 * once, so the boot skips the Player and Title screens and goes straight into play
 * (spec: Dev bypass and e2e boot; inert until ticket 09). `game.boot` adds it itself
 * unless `{ shell: true }`; a spec that calls `page.goto` itself passes its query through
 * this. `smoke.spec.ts` stays shell-on on purpose: it proves the shell boots.
 */
export function withShellOff(route: Route | string): string {
  const query = typeof route === 'string' ? route : route.query;
  if (new URLSearchParams(query).get('shell') === 'off') return query;
  return `${query}${query.includes('?') ? '&' : '?'}shell=off`;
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
