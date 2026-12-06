import { describe, expect, it } from 'vitest';
import { createMummy } from '@core/mummy-ai';
import type { Mummy, MummyContext, MummyState } from '@core/mummy-ai';
import { createGridPathfinder } from '@core/grid-path';
import type { MummyTrap, TileMap } from '@core/generator';
import { SPAWN_SAFE_RADIUS, tilesWithin } from '@core/generator';
import type { GridPos } from '@core/grid';
import generatorBaseline from '../fixtures/generator-baseline.json';
import mummyBaseline from '../fixtures/mummy-baseline.json';

const TICK_MS = 1000 / 60;

// A ring: row 1 and row 3 joined by cols 1 and 11, with a long dead-end corridor on row 5.
// prettier-ignore
const RING: TileMap = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

const trap = (col: number, row: number, patrolCols: [number, number]): MummyTrap => ({
  type: 'mummy',
  col,
  row,
  patrolCols,
});

interface Harness {
  mummy: Mummy;
  /** Ticks until `ms` (inclusive), one 1/60 s tick at a time. */
  runTo(ms: number): void;
  ms(): number;
  /** Every state change: `[atMs rounded, state]`. */
  states: [number, MummyState][];
  /** Every step start: `[atMs rounded, col, row]`. */
  steps: [number, number, number][];
  landings: number[];
}

function harness(
  map: TileMap,
  t: MummyTrap,
  opts: {
    hero?: (ms: number) => GridPos | null;
    live?: (col: number, row: number, ms: number) => boolean;
    safeZone?: Set<string>;
  } = {},
): Harness {
  let tick = 0;
  const now = () => tick * TICK_MS;
  const states: [number, MummyState][] = [];
  const steps: [number, number, number][] = [];
  const landings: number[] = [];
  const ctx: MummyContext = {
    map,
    pathfinder: createGridPathfinder(map),
    hero: () => opts.hero?.(now()) ?? null,
    isLiveForMummy: (c, r) => opts.live?.(c, r, now()) ?? false,
    safeZone: opts.safeZone ?? new Set(),
    onState: (state, atMs) => states.push([Math.round(atMs), state]),
    onLand: (_m, atMs) => landings.push(Math.round(atMs)),
  };
  const mummy = createMummy(t, ctx);
  return {
    mummy,
    states,
    steps,
    landings,
    ms: () => Math.round(now()),
    runTo(ms) {
      while ((tick + 1) * TICK_MS <= ms + 1e-6) {
        tick++;
        const before = mummy.step;
        mummy.tick(now());
        const s = mummy.step;
        if (s && s !== before) steps.push([Math.round(s.startMs), s.to.col, s.to.row]);
      }
    },
  };
}

describe('patrol', () => {
  it('takes its first step one patrol tick (600 ms) after level start, heading east', () => {
    const h = harness(RING, trap(6, 1, [6, 10]));
    h.runTo(599);
    expect(h.steps).toEqual([]);
    h.runTo(600);
    expect(h.steps).toEqual([[600, 7, 1]]);
    expect(h.mummy.step).toMatchObject({
      from: { col: 6, row: 1 },
      to: { col: 7, row: 1 },
      durationMs: 400,
    });
    expect(h.mummy.facing).toBe('east');
    expect(h.mummy).toMatchObject({ col: 7, row: 1, state: 'patrol' });
  });
});

// v2's own controller, run under Phaser's real Clock by scripts/make-mummy-fixtures.mjs.
describe('parity with v2 (tests/fixtures/mummy-baseline.json)', () => {
  const { frames, lethal: schedule, scenarios } = mummyBaseline;
  for (const sc of scenarios) {
    it(`level ${sc.i} seed ${sc.seed}, ${sc.scenario}: every mummy's trace matches`, () => {
      const level = generatorBaseline.find((e) => e.i === sc.i && e.seed === sc.seed)!;
      const map = level.map as TileMap;
      const startRow = map.findIndex((r) => r.includes(2));
      const start = { col: map[startRow]!.indexOf(2), row: startRow };
      const pathfinder = createGridPathfinder(map);
      const safeZone = tilesWithin(map, start, SPAWN_SAFE_RADIUS);
      let frame = 0;
      const hero = (): GridPos | null => {
        let cur = sc.heroTrack[0]!;
        for (const p of sc.heroTrack) if (p[0]! <= frame) cur = p;
        return cur[1]! < 0 ? null : { col: cur[1]!, row: cur[2]! };
      };
      const live = (c: number, r: number) =>
        sc.lethal.some(
          ([lc, lr, ph]) => lc === c && lr === r && (frame + ph!) % schedule.period < schedule.on,
        );
      const mummies = (level.traps as { type: string }[])
        .filter((t): t is MummyTrap => t.type === 'mummy')
        .map((t) =>
          createMummy(t, {
            map,
            pathfinder,
            hero,
            isLiveForMummy: live,
            safeZone,
            onLand: (m) => {
              if (live(m.col, m.row)) m.kill();
            },
          }),
        );
      const traces = mummies.map((): string[] => []);
      const last = mummies.map(() => '');
      for (frame = 1; frame <= frames; frame++) {
        mummies.forEach((m, n) => {
          m.tick(frame * TICK_MS);
          const key = `${m.state} ${m.col},${m.row} ${m.step ? 'm' : '-'}${m.dead ? ' x' : ''}`;
          if (key !== last[n]) traces[n]!.push(`${frame} ${key}`);
          last[n] = key;
        });
      }
      expect(traces).toEqual(sc.traces);
    });
  }
});
