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

  it('lands patrolStep (400 ms) after the step starts, at the destination', () => {
    const h = harness(RING, trap(6, 1, [6, 10]));
    h.runTo(999);
    expect(h.landings).toEqual([]);
    expect(h.mummy.position(800)).toEqual({ x: 14, z: 3 }); // halfway from (6,1) to (7,1)
    h.runTo(1000);
    expect(h.landings).toEqual([1000]);
    expect(h.mummy.step).toBeNull();
    expect(h.mummy.position(1000)).toEqual({ x: 15, z: 3 });
  });

  it('bounces at the patrol ends: the bounce tick reverses and takes no step', () => {
    const h = harness(RING, trap(6, 1, [6, 10]));
    h.runTo(3600);
    expect(h.steps).toEqual([
      [600, 7, 1],
      [1200, 8, 1],
      [1800, 9, 1],
      [2400, 10, 1],
      // 3000: bounce at col 10
      [3600, 9, 1],
    ]);
    expect(h.mummy.facing).toBe('west');
  });

  it('spawned at the east end of its patrol, takes its first step at 1200 ms', () => {
    const h = harness(RING, trap(10, 1, [6, 10]));
    h.runTo(1199);
    expect(h.steps).toEqual([]);
    h.runTo(1200);
    expect(h.steps).toEqual([[1200, 9, 1]]);
    expect(h.states).toEqual([]);
  });
});

const hereAt = (col: number, row: number) => () => ({ col, row });
/** The hero on (col, row) until `untilMs`, then gone (null). */
const seenUntil = (col: number, row: number, untilMs: number) => (ms: number) =>
  ms <= untilMs + 1e-6 ? { col, row } : null;

describe('sight and chase', () => {
  it('alerts on a patrol tick when the hero is within 5 tiles in line of sight', () => {
    const h = harness(RING, trap(6, 1, [6, 8]), { hero: hereAt(11, 1) });
    h.runTo(600);
    expect(h.states).toEqual([[600, 'alert']]);
    expect(h.steps).toEqual([]);
  });

  it("doesn't alert beyond 5 tiles or through a wall", () => {
    for (const hero of [hereAt(1, 3), hereAt(6, 3)]) {
      const h = harness(RING, trap(6, 1, [6, 8]), { hero });
      h.runTo(2000);
      expect(h.states).toEqual([]);
    }
  });

  it('takes the first chase step 800 ms after the spot (alert 350, then one chase tick)', () => {
    const h = harness(RING, trap(6, 1, [6, 8]), { hero: hereAt(11, 1) });
    h.runTo(1399);
    expect(h.states).toEqual([
      [600, 'alert'],
      [950, 'chase'],
    ]);
    expect(h.steps).toEqual([]);
    h.runTo(1400);
    expect(h.steps).toEqual([[1400, 7, 1]]);
    expect(h.mummy.step?.durationMs).toBe(300);
  });

  it('chases to the last-seen tile, searches 1200 ms, returns home, then patrols 600 ms later', () => {
    const h = harness(RING, trap(6, 1, [6, 8]), { hero: seenUntil(9, 1, 600) });
    h.runTo(7000);
    expect(h.states).toEqual([
      [600, 'alert'],
      [950, 'chase'],
      [2750, 'search'], // the chase tick after landing on (9,1), with nothing in sight
      [3950, 'return'],
      [6350, 'patrol'], // the return tick that finds it home
    ]);
    expect(h.steps).toEqual([
      [1400, 7, 1],
      [1850, 8, 1],
      [2300, 9, 1],
      [4550, 8, 1], // first return step: 600 ms after search ends
      [5150, 7, 1],
      [5750, 6, 1],
      [6950, 7, 1], // first patrol tick after arriving home, heading east again
    ]);
  });

  it('gives up the chase past the leash (10 steps from home) and searches', () => {
    // prettier-ignore
    const HALL: TileMap = [
      Array(22).fill(1),
      [1, ...Array(20).fill(0), 1],
      Array(22).fill(1),
    ];
    let h: Harness | undefined = undefined;
    const ahead = () => {
      const m = h?.mummy;
      if (!m) return null;
      // Once it gives up, the hero waits at col 16: in sight, but outside the leash.
      if (m.state === 'search' || m.state === 'return') return { col: 16, row: 1 };
      return { col: Math.min(m.col + 4, 20), row: 1 };
    };
    h = harness(HALL, trap(1, 1, [1, 3]), { hero: ahead });
    h.runTo(12000);
    const n = h.states.findIndex(([, s]) => s === 'search');
    expect(n).toBeGreaterThan(-1);
    const [searchMs] = h.states[n] ?? [NaN];
    // Out of the leash, the hero in sight doesn't re-alert it: the full search runs.
    expect(h.states[n + 1]).toEqual([searchMs + 1200, 'return']);
    const maxCol = Math.max(...h.steps.map(([, c]) => c));
    expect(maxCol).toBe(12); // 11 steps from home: the step from 10 is allowed, then it stops
    expect(h.steps.filter(([ms]) => ms < searchMs).at(-1)?.[1]).toBe(12);
  });

  it('searches when no route is left, then returns (already home: patrols on the first return tick)', () => {
    const live = (c: number, r: number) => (c === 8 && r === 1) || (c === 5 && r === 3);
    const h = harness(RING, trap(6, 1, [6, 8]), { hero: seenUntil(9, 1, 600), live });
    h.runTo(3200);
    expect(h.states).toEqual([
      [600, 'alert'],
      [950, 'chase'],
      [1400, 'search'],
      [2600, 'return'],
      [3200, 'patrol'],
    ]);
    expect(h.steps).toEqual([]);
  });

  it('is held off by the safe zone: a goal inside it ends the chase', () => {
    const safeZone = new Set(['9,1', '10,1', '11,1']);
    const h = harness(RING, trap(6, 1, [6, 8]), { hero: hereAt(10, 1), safeZone });
    h.runTo(1400);
    expect(h.states.at(-1)).toEqual([1400, 'search']);
    expect(h.steps).toEqual([]);
  });

  it('routes around a safe-zone tile in the way', () => {
    const h = harness(RING, trap(6, 1, [6, 8]), {
      hero: seenUntil(9, 1, 600),
      safeZone: new Set(['8,1']),
    });
    h.runTo(6000);
    expect(h.steps[0]).toEqual([1400, 5, 1]);
    expect(h.steps.some(([, c, r]) => c === 8 && r === 1)).toBe(false);
  });

  it('refuses a live intermediate tile and routes around it', () => {
    const live = (c: number, r: number) => c === 8 && r === 1;
    const h = harness(RING, trap(6, 1, [6, 8]), { hero: seenUntil(9, 1, 600), live });
    h.runTo(6000);
    expect(h.steps[0]).toEqual([1400, 5, 1]);
    expect(h.steps.some(([, c, r]) => c === 8 && r === 1)).toBe(false);
  });

  it('walks onto a live goal tile (the goal is exempt)', () => {
    const live = (c: number, r: number) => c === 8 && r === 1;
    const h = harness(RING, trap(6, 1, [6, 8]), { hero: seenUntil(8, 1, 600), live });
    h.runTo(2150);
    expect(h.steps).toEqual([
      [1400, 7, 1],
      [1850, 8, 1],
    ]);
    expect(h.landings.at(-1)).toBe(2150);
    expect(h.mummy).toMatchObject({ col: 8, row: 1 });
  });

  it('repaths when its cached next step turns live', () => {
    const live = (c: number, r: number, ms: number) => c === 8 && r === 1 && ms >= 1500;
    const h = harness(RING, trap(6, 1, [6, 8]), { hero: seenUntil(10, 1, 600), live });
    h.runTo(1850);
    expect(h.steps).toEqual([
      [1400, 7, 1], // the route was 7, 8, 9, 10
      [1850, 6, 1], // (8,1) went live: back round the ring
    ]);
  });

  it('keeps targeting a hero who is back in sight after a kill (it has no notion of grace)', () => {
    // The hero dies at (8,1) at 2000 and respawns at (11,1) at 2270, in sight.
    const hero = (ms: number) =>
      ms < 2000 ? { col: 8, row: 1 } : ms < 2270 ? null : { col: 11, row: 1 };
    const h = harness(RING, trap(6, 1, [6, 8]), { hero });
    h.runTo(2300);
    expect(h.steps.at(-1)).toEqual([2300, 9, 1]);
    expect(h.mummy.state).toBe('chase');
  });

  it('searches at the kill spot when the hero respawns out of sight', () => {
    const hero = (ms: number) =>
      ms < 2000 ? { col: 8, row: 1 } : ms < 2270 ? null : { col: 1, row: 3 };
    const h = harness(RING, trap(6, 1, [6, 8]), { hero });
    h.runTo(2300);
    expect(h.states.at(-1)).toEqual([2300, 'search']);
    expect(h.mummy).toMatchObject({ col: 8, row: 1 });
  });
});

describe('ADR 0004: mummies are blind to blades', () => {
  it('paths straight across a blade tile, with no veto and no repath', () => {
    // isLiveForMummy is flames and spikes only. A blade trap on (8,1) changes nothing.
    const traps = [{ type: 'blade', col: 8, row: 1 }];
    const live = (c: number, r: number) =>
      traps.some((t) => t.type !== 'blade' && t.col === c && t.row === r);
    const withBlade = harness(RING, trap(6, 1, [6, 8]), { hero: seenUntil(10, 1, 600), live });
    const without = harness(RING, trap(6, 1, [6, 8]), { hero: seenUntil(10, 1, 600) });
    withBlade.runTo(4000);
    without.runTo(4000);
    expect(withBlade.steps).toEqual(without.steps);
    expect(withBlade.steps.slice(0, 4)).toEqual([
      [1400, 7, 1],
      [1850, 8, 1],
      [2300, 9, 1],
      [2750, 10, 1],
    ]);
  });
});

describe('lifecycle', () => {
  it('stops for good when killed: no landing, no state change, no step', () => {
    const h = harness(RING, trap(6, 1, [6, 10]));
    h.runTo(700);
    h.mummy.kill(700);
    h.runTo(5000);
    expect(h.mummy.dead).toBe(true);
    expect(h.landings).toEqual([]);
    expect(h.steps).toEqual([[600, 7, 1]]);
  });

  it('stays where it died when killed mid-step', () => {
    // The first patrol step (6,1) → (7,1) runs 600–1000 ms; kill it 50 ms in.
    const h = harness(RING, trap(6, 1, [6, 10]));
    h.runTo(650);
    const deathSpot = h.mummy.position(650);
    expect(deathSpot.x).toBeGreaterThan(h.mummy.position(600).x); // mid-step, off the tile centre
    h.mummy.kill(650);
    expect(h.mummy.position(650)).toEqual(deathSpot);
    expect(h.mummy.position(750)).toEqual(deathSpot);
    expect(h.mummy.position(1200)).toEqual(deathSpot);
    h.runTo(2000);
    expect(h.mummy.position(2000)).toEqual(deathSpot);
  });

  it('can be killed from onLand, before its period fires', () => {
    let killedAt = -1;
    const pathfinder = createGridPathfinder(RING);
    let ms = 0;
    const m = createMummy(trap(6, 1, [6, 10]), {
      map: RING,
      pathfinder,
      hero: () => null,
      isLiveForMummy: () => false,
      safeZone: new Set(),
      onLand: (self, at) => {
        killedAt = at;
        self.kill(at);
      },
    });
    for (let k = 1; k <= 300; k++) m.tick((ms = k * TICK_MS));
    expect(Math.round(killedAt)).toBe(1000);
    expect(m).toMatchObject({ col: 7, row: 1, dead: true, step: null });
    expect(ms).toBeGreaterThan(1000);
  });
});

// v2's own controller, run under Phaser's real Clock by scripts/make-mummy-fixtures.mjs.
describe('parity with v2 (tests/fixtures/mummy-baseline.json)', () => {
  const { frames, lethal: schedule, scenarios } = mummyBaseline;
  for (const sc of scenarios) {
    it(`level ${sc.i} seed ${sc.seed}, ${sc.scenario}: every mummy's trace matches`, () => {
      const level = generatorBaseline.find((e) => e.i === sc.i && e.seed === sc.seed);
      if (!level) throw new Error(`no generator-baseline chamber for ${sc.i}/${sc.seed}`);
      const map = level.map as TileMap;
      const startRow = map.findIndex((r) => r.includes(2));
      const start = { col: map[startRow]?.indexOf(2) ?? -1, row: startRow };
      const pathfinder = createGridPathfinder(map);
      const safeZone = tilesWithin(map, start, SPAWN_SAFE_RADIUS);
      let frame = 0;
      // Change points [frame, col, row]; col −1 is a null hero (dying).
      const track = sc.heroTrack as [number, number, number][];
      const hero = (): GridPos | null => {
        let cur: [number, number, number] = [0, -1, -1];
        for (const p of track) if (p[0] <= frame) cur = p;
        return cur[1] < 0 ? null : { col: cur[1], row: cur[2] };
      };
      // [col, row, phase]: live while (frame + phase) % period < on.
      const lethal = sc.lethal as [number, number, number][];
      const live = (c: number, r: number) =>
        lethal.some(
          ([lc, lr, ph]) => lc === c && lr === r && (frame + ph) % schedule.period < schedule.on,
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
            onLand: (m, at) => {
              if (live(m.col, m.row)) m.kill(at);
            },
          }),
        );
      const traces = mummies.map((): string[] => []);
      const last = mummies.map(() => '');
      for (frame = 1; frame <= frames; frame++) {
        mummies.forEach((m, n) => {
          m.tick(frame * TICK_MS);
          const key = `${m.state} ${m.col},${m.row} ${m.step ? 'm' : '-'}${m.dead ? ' x' : ''}`;
          if (key !== last[n]) traces[n]?.push(`${frame} ${key}`);
          last[n] = key;
        });
      }
      expect(traces).toEqual(sc.traces);
    });
  }
});
