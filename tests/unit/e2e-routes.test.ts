/**
 * Proves the shared e2e fixture against the real generator and simulation: each route's
 * walk plan, replayed on a paused loop exactly as `__game.sim` would run it, visits its
 * pickups in order, lands on each leg's tile, collects one key (levels 0–2) or both keys
 * in order (levels 3 and up), and opens the chest. If the generator or step timing ever
 * changes, this fails here rather than as a confusing e2e timeout.
 */
import { describe, expect, it } from 'vitest';
import { DIR_DELTA } from '@core/grid-input';
import type { Dir } from '@core/grid-input';
import { generateLevel, levelSeed } from '@core/generator';
import type { Level } from '@core/generator';
import { startTile } from '@core/level';
import { LEVEL_COUNT } from '@core/run-seed';
import { createFixedLoop } from '@game/loop';
import type { FixedLoop } from '@game/loop';
import { createSim } from '@game/sim';
import type { Sim } from '@game/sim';
import { createGameState } from '@game/state';
import {
  BASE_SEED,
  chestLeg,
  LEVEL_0,
  LEVEL_3,
  ROUTES,
  routeMoves,
  walkOps,
  withLast,
  withShellOff,
} from '../e2e/fixtures/routes';
import type { Move, Route } from '../e2e/fixtures/routes';

/** The `settle` op, as `__game.sim.settle()` runs it: updates until any hit-stop is over. */
function settle(sim: Sim, loop: FixedLoop) {
  while (sim.snapshot().hitStop) loop.step(0.5);
}

const key = (t: { col: number; row: number }) => `${t.col},${t.row}`;

/** A playing sim on `level` (no hazards loaded) that logs every landing and pickup. */
function play(level: Level) {
  const machine = createGameState();
  const sim = createSim({ map: level.map, machine, pickups: level });
  machine.go('building');
  machine.go('entering');
  machine.go('playing');
  const loop = createFixedLoop({ update: () => sim.update(), render: () => {} });
  loop.paused = true;
  const visited: string[] = [];
  const events: string[] = [];
  sim.on('landed', ({ tile }) => visited.push(key(tile)));
  sim.on('coin', ({ tile }) => events.push(`coin@${key(tile)}`));
  sim.on('key', ({ tile, index }) => events.push(`key${index}@${key(tile)}`));
  sim.on('keyRevealed', ({ tile, index }) => events.push(`revealed${index}@${key(tile)}`));
  sim.on('chestLocked', () => events.push('chestLocked'));
  sim.on('chestOpened', () => events.push('chestOpened'));
  const hazards = new Map(level.traps.map((t) => [key(t), t.type]));
  const walk = (moves: readonly Move[]) => {
    const from = visited.length;
    for (const op of walkOps(moves)) {
      if (op.op === 'advance') loop.step(op.ms);
      else if (op.op === 'settle') settle(sim, loop);
      else sim.input[op.op](op.dir);
    }
    const steps = visited.slice(from);
    expect(steps.length).toBe(moves.reduce((n, [, tiles]) => n + tiles, 0));
    return steps.filter((t) => hazards.has(t)).map((t) => `${hazards.get(t)}@${t}`);
  };
  return { sim, visited, events, hazards, walk };
}

/** The pickup events a route's legs must produce, in order. */
function expectedEvents(route: Route, level: Level): string[] {
  return route.legs.flatMap((leg) => {
    const at = key(leg.tile);
    if (leg.to === 'coin') return [`coin@${at}`];
    if (leg.to === 'key') {
      return level.key2 ? [`key0@${at}`, `revealed1@${key(level.key2)}`] : [`key0@${at}`];
    }
    if (leg.to === 'key2') return [`key1@${at}`];
    return ['chestOpened'];
  });
}

describe('shared e2e routes', () => {
  it('every level 0 … LEVEL_COUNT − 1 has a route: the pinned run’s level i (seed levelSeed(42, i))', () => {
    expect(ROUTES.map((r) => r.level)).toEqual(Array.from({ length: LEVEL_COUNT }, (_, i) => i));
    for (const route of ROUTES) {
      expect(route.seed).toBe(levelSeed(BASE_SEED, route.level));
      expect(route.query).toBe(`?seed=${route.seed}&level=${route.level}`);
    }
  });

  for (const route of ROUTES) {
    it(`level ${route.level}: the walk plan visits its legs in order on the real sim and opens the chest`, () => {
      const level = generateLevel(route.level, route.seed);
      expect(startTile(level.map)).toEqual(route.start);
      const wall = DIR_DELTA[route.wallFromStart];
      expect(level.map[route.start.row + wall.dRow]?.[route.start.col + wall.dCol]).toBe(1);

      // Leg targets: one key leg, a key2 leg exactly when the level has key 2, the chest last.
      const tos = route.legs.map((l) => l.to);
      expect(tos.filter((t) => t === 'key')).toHaveLength(1);
      expect(tos.filter((t) => t === 'key2')).toHaveLength(level.key2 ? 1 : 0);
      expect(tos.indexOf('key')).toBeLessThan(level.key2 ? tos.indexOf('key2') : Infinity);
      expect(chestLeg(route).tile).toEqual({ col: level.exitCol, row: level.exitRow });
      for (const leg of route.legs) {
        if (leg.to === 'key') expect(leg.tile).toEqual(level.key);
        if (leg.to === 'key2') expect(leg.tile).toEqual(level.key2);
        if (leg.to === 'coin') expect(level.coins.map(key)).toContain(key(leg.tile));
      }

      const g = play(level);
      for (const leg of route.legs) {
        expect(g.walk(leg.moves)).toEqual(leg.hazards);
        expect(g.sim.snapshot()).toMatchObject({ tile: leg.tile, moving: false });
      }
      // Every pickup happened at its own leg's end, in order: none stepped on early, and
      // the chest was never tried locked.
      expect(g.events).toEqual(expectedEvents(route, level));
      expect(g.sim.snapshot().keys).toBe(level.key2 ? 2 : 1);
    });
  }

  it('levels 0–2 are one-key routes; levels 3 and up two-key', () => {
    for (const route of ROUTES) {
      const twoKeys = route.legs.some((l) => l.to === 'key2');
      expect([route.level, twoKeys]).toEqual([route.level, route.level >= 3]);
    }
  });

  it('routeMoves stops on key 1 or key 2, and refuses a leg the route lacks', () => {
    // Level 3: the key leg is 11 moves ending west 1; the key-2 leg 9 more, ending east 3.
    expect(routeMoves(LEVEL_3, 'key')).toHaveLength(11);
    expect(routeMoves(LEVEL_3, 'key').at(-1)).toEqual(['west', 1]);
    expect(routeMoves(LEVEL_3, 'key2')).toHaveLength(20);
    expect(routeMoves(LEVEL_3, 'key2').at(-1)).toEqual(['east', 3]);
    expect(() => routeMoves(LEVEL_0, 'key2')).toThrow();
  });

  it('withLast adds the dev ?last=N to a route’s query or an unpinned one', () => {
    expect(withLast(LEVEL_0, 1)).toBe('?seed=42&level=0&last=1');
    expect(withLast('', 1)).toBe('?last=1');
  });

  it('withShellOff adds the dev ?shell=off to a route’s query, a raw one or an unpinned one, once', () => {
    expect(withShellOff(LEVEL_0)).toBe('?seed=42&level=0&shell=off');
    expect(withShellOff('')).toBe('?shell=off');
    expect(withShellOff(withLast(LEVEL_0, 4))).toBe('?seed=42&level=0&last=4&shell=off');
    expect(withShellOff(withShellOff(LEVEL_0))).toBe('?seed=42&level=0&shell=off');
  });

  it('level 3: keyToFlame walks from key 1 to beside a flame, crossing nothing, and its step lands on it', () => {
    const detour = LEVEL_3.keyToFlame;
    if (!detour) throw new Error('LEVEL_3 has no keyToFlame');
    const level = generateLevel(3, LEVEL_3.seed);
    const g = play(level);
    expect(g.walk(routeMoves(LEVEL_3, 'key'))).toEqual(['wallSpike@4,5', 'spike@7,5']);
    const before = g.events.length;
    expect(g.walk(detour.moves)).toEqual([]);
    expect(g.events.slice(before)).toEqual([]); // no pickup on the way
    const d = DIR_DELTA[detour.step as Dir];
    const { tile } = g.sim.snapshot();
    expect({ col: tile.col + d.dCol, row: tile.row + d.dRow }).toEqual(detour.flame);
    expect(g.hazards.get(key(detour.flame))).toBe('flame');
  });

  it('level 0: chestWithoutKey walks from the coin to the locked chest, missing the key', () => {
    const level = generateLevel(0, LEVEL_0.seed);
    const g = play(level);
    const coinLeg = LEVEL_0.legs[0]?.moves ?? [];
    const detour = LEVEL_0.chestWithoutKey;
    const crossed = g.walk([...coinLeg, ...(detour?.moves ?? [])]);
    expect(g.sim.snapshot()).toMatchObject({
      tile: { col: level.exitCol, row: level.exitRow },
      keys: 0,
    });
    expect(g.events.filter((e) => e === 'chestLocked')).toHaveLength(1);
    expect(g.visited).not.toContain(key(level.key));
    expect(crossed).toEqual(detour?.hazards);
  });
});
