/**
 * Mummy behaviour: a port of v2's `createMummyController` (`lib/mummy-ai.js`) as a pure
 * state machine on the level's hazard clock (spec: Mummies → mummy-ai, tick-driven).
 *
 *   PATROL ──sees hero──▶ ALERT ──350ms──▶ CHASE ──lost sight at last-seen──▶ SEARCH
 *     ▲                     ▲                │ leash / no path                  │ 1.2s
 *     │                     └──sees hero─────┼──────────────────────────────────┤
 *     └───────at home─────── RETURN ◀────────┴──────────────────────────────────┘
 *
 * Timing follows Phaser's `TimerEvent` semantics, which v2 ran on:
 * - Each state owns one period. Entering a state restarts it at that tick, so its first
 *   boundary falls one full period later. A looping period carries its overshoot.
 * - A boundary that falls while the mummy is mid-step does nothing (v2's `m.moving` bail).
 * - ALERT is one-shot: its boundary enters CHASE, whose first boundary (the first chase
 *   step) is 350 + 450 = 800 ms after the spot.
 * - A step takes its destination tile at step start and lands on the first tick at or after
 *   `startMs + durationMs`. Every step is shorter than its state's period and no state is
 *   entered mid-step, so a landing never shares a tick with a boundary.
 *
 * Call `tick(levelMs)` once per fixed tick, in order. `levelMs` must not skip whole periods.
 *
 * `avoid` is v2's minus the blade clause (ADR 0004): it vetoes intermediate path tiles that
 * are in the spawn safe zone or live for a mummy now. The goal tile is exempt (grid-path's
 * rule) and patrol steps never consult it. Blade tiles are ordinary floor.
 *
 * Pure game logic: no three.js, no DOM.
 */
import type { TileMap, MummyTrap } from './generator';
import type { GridPathfinder } from './grid-path';
import { hasLineOfSight } from './grid-path';
import { tileKey } from './grid';
import type { GridPos, WorldXZ } from './grid';
import type { Dir } from './grid-input';
import { stepPosition } from './step';

/** v2's mummy timings, ms. Each is a whole number of 1/60 s ticks. */
export const MUMMY_TIMING = {
  patrolTick: 600,
  patrolStep: 400,
  alert: 350,
  chaseTick: 450,
  chaseStep: 300,
  searchTick: 150,
  search: 1200,
} as const;

/** Sight range in tiles, Bresenham line of sight. */
export const MUMMY_SIGHT = 5;
/** BFS steps from home beyond which a chase gives up. */
export const MUMMY_LEASH = 10;

export type MummyState = 'patrol' | 'alert' | 'chase' | 'search' | 'return';

/** One grid step: `to` is the mummy's logical tile from `startMs`. */
export interface MummyStep {
  from: GridPos;
  to: GridPos;
  startMs: number;
  durationMs: number;
}

export interface MummyContext {
  map: TileMap;
  /** `createGridPathfinder(map)`, shared by the level's mummies. */
  pathfinder: GridPathfinder;
  /** The hero's logical tile, or null while the hero can't be targeted (dying). */
  hero(): GridPos | null;
  /** A whole-tile hazard is live on the tile now (a flame `on`, a spike `up`); never a blade. */
  isLiveForMummy(col: number, row: number): boolean;
  /** `tileKey` tiles a mummy never enters: `tilesWithin(map, start, SPAWN_SAFE_RADIUS)`. */
  safeZone: ReadonlySet<string>;
  /** Called on every landing, inside `tick` (v2's `onStep`). It may `kill(atMs)` the mummy. */
  onLand?(mummy: Mummy, atMs: number): void;
  /** Called on every state entry after creation (the mummy starts in `patrol`). */
  onState?(state: MummyState, atMs: number): void;
}

export interface Mummy {
  /** Logical tile: the current step's destination from its start. */
  readonly col: number;
  readonly row: number;
  readonly home: GridPos;
  readonly state: MummyState;
  /** The last step's direction; `east` (the first patrol heading) before any step. */
  readonly facing: Dir;
  /** The step in progress, or null between steps. */
  readonly step: MummyStep | null;
  readonly dead: boolean;
  /** Advance to `levelMs`: a landing (if due), then the state's period (if due). */
  tick(levelMs: number): void;
  /**
   * World XZ centre at `levelMs`, mid-step included (the same `stepPosition` as the hero).
   * Once dead, the spot where it died, whatever `levelMs`.
   */
  position(levelMs: number): WorldXZ;
  /**
   * Stop for good at `atMs`: a dead mummy never ticks, lands, changes state or moves again
   * (`position` freezes at `position(atMs)`, mid-step included).
   */
  kill(atMs: number): void;
}

const TIME_EPSILON = 1e-6;

const PERIOD: Record<MummyState, number> = {
  patrol: MUMMY_TIMING.patrolTick,
  alert: MUMMY_TIMING.alert,
  chase: MUMMY_TIMING.chaseTick,
  search: MUMMY_TIMING.searchTick,
  return: MUMMY_TIMING.patrolTick,
};

const facingOf = (dCol: number, dRow: number): Dir =>
  dCol > 0 ? 'east' : dCol < 0 ? 'west' : dRow > 0 ? 'south' : 'north';

/** A mummy at its trap's spawn tile, in `patrol`, whose period started at `startMs` (default 0). */
export function createMummy(trap: MummyTrap, ctx: MummyContext, startMs = 0): Mummy {
  const { map, pathfinder, safeZone } = ctx;
  const home: GridPos = { col: trap.col, row: trap.row };
  const homeDist = pathfinder.distanceField(home);
  const avoid = (c: number, r: number): boolean =>
    safeZone.has(tileKey(c, r)) || ctx.isLiveForMummy(c, r);

  let col = trap.col;
  let row = trap.row;
  let state: MummyState = 'patrol';
  let facing: Dir = 'east';
  let direction = 1;
  let step: MummyStep | null = null;
  let dead = false;
  let lastSeen: GridPos = { ...home };
  let route: GridPos[] = [];
  let routeGoal = -1;
  let searchLeft = 0;
  let nextMs = startMs + PERIOD.patrol;

  const sees = (): GridPos | null => {
    const h = ctx.hero();
    return h && hasLineOfSight(map, { col, row }, h, MUMMY_SIGHT) ? h : null;
  };

  const enter = (next: MummyState, atMs: number): void => {
    state = next;
    route = [];
    routeGoal = -1;
    nextMs = atMs + PERIOD[next];
    if (next === 'search') searchLeft = MUMMY_TIMING.search;
    ctx.onState?.(next, atMs);
  };

  const startStep = (to: GridPos, durationMs: number, atMs: number): void => {
    facing = facingOf(to.col - col, to.row - row);
    step = { from: { col, row }, to: { col: to.col, row: to.row }, startMs: atMs, durationMs };
    col = to.col;
    row = to.row;
  };

  // Follow a cached BFS route to `goal`; repath when the goal changed or the next step
  // turned unsafe (unless it is the goal itself). False when there's no way through.
  const walkTowards = (goal: GridPos, durationMs: number, atMs: number): boolean => {
    const goalIdx = pathfinder.index(goal.col, goal.row);
    const next = route[0];
    if (goalIdx !== routeGoal || !next || (avoid(next.col, next.row) && route.length > 1)) {
      route = pathfinder.path({ col, row }, goal, avoid) ?? [];
      routeGoal = goalIdx;
    }
    const to = route.shift();
    if (!to) return false;
    startStep(to, durationMs, atMs);
    return true;
  };

  const inLeash = (): boolean => homeDist.at(col, row) <= MUMMY_LEASH;

  const spot = (h: GridPos, atMs: number): void => {
    lastSeen = { col: h.col, row: h.row };
    enter('alert', atMs);
  };

  // One period boundary of a looping state (v2's `tick`).
  const boundary = (atMs: number): void => {
    const seen = sees();

    if (state === 'patrol') {
      if (seen) return spot(seen, atMs);
      const nextCol = col + direction;
      if (
        nextCol < trap.patrolCols[0] ||
        nextCol > trap.patrolCols[1] ||
        map[row]?.[nextCol] === 1
      ) {
        direction = -direction; // a bounce tick takes no step
        return;
      }
      return startStep({ col: nextCol, row }, MUMMY_TIMING.patrolStep, atMs);
    }

    if (state === 'chase') {
      if (seen) lastSeen = { col: seen.col, row: seen.row };
      const goal = lastSeen;
      const atGoal = col === goal.col && row === goal.row;
      if (!inLeash() || safeZone.has(tileKey(goal.col, goal.row)) || (atGoal && !seen)) {
        return enter('search', atMs);
      }
      if (!atGoal && !walkTowards(goal, MUMMY_TIMING.chaseStep, atMs)) enter('search', atMs);
      return;
    }

    if (state === 'search') {
      if (seen && inLeash()) return spot(seen, atMs);
      searchLeft -= MUMMY_TIMING.searchTick;
      if (searchLeft <= 0) enter('return', atMs);
      return;
    }

    if (state === 'return') {
      if (seen && inLeash()) return spot(seen, atMs);
      if (col === home.col && row === home.row) {
        direction = 1;
        return enter('patrol', atMs);
      }
      walkTowards(home, MUMMY_TIMING.patrolStep, atMs);
    }
  };

  let deathSpot: WorldXZ | null = null;

  const self: Mummy = {
    get col() {
      return col;
    },
    get row() {
      return row;
    },
    home,
    get state() {
      return state;
    },
    get facing() {
      return facing;
    },
    get step() {
      return step;
    },
    get dead() {
      return dead;
    },
    tick(levelMs) {
      if (dead) return;
      if (step && levelMs + TIME_EPSILON >= step.startMs + step.durationMs) {
        step = null;
        ctx.onLand?.(self, levelMs);
        if (dead) return;
      }
      if (levelMs + TIME_EPSILON < nextMs) return;
      if (state === 'alert') return enter('chase', levelMs); // one-shot
      nextMs += PERIOD[state];
      if (!step) boundary(levelMs);
    },
    position(levelMs) {
      if (deathSpot) return { ...deathSpot };
      if (!step) return stepPosition({ col, row }, { col, row }, 1);
      return stepPosition(step.from, step.to, (levelMs - step.startMs) / step.durationMs);
    },
    kill(atMs) {
      if (dead) return;
      deathSpot = self.position(atMs);
      dead = true;
    },
  };
  return self;
}
