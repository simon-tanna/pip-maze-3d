/**
 * Mummies in the simulation (spec: Mummies; ADRs 0004–0005): controllers built from the
 * level's `MummyTrap`s, ticked in step 3, their deaths, the landing re-check, hero–mummy
 * contact, and the events and read-outs the views use.
 */
import { describe, expect, it } from 'vitest';
import { bladeAngle, bladeTouches, bodiesTouch, levelBlades } from '@core/blade';
import type { Blade } from '@core/blade';
import { stepPosition } from '@core/step';
import type { Flame, Spike } from '@core/hazards';
import type { MummyTrap, TileMap } from '@core/generator';
import { tileToWorld } from '@core/grid';
import type { GridPos, WorldXZ } from '@core/grid';
import { createSim, TICK_MS } from '@game/sim';
import type { SimEvents } from '@game/sim';
import { createGameState } from '@game/state';
import { levelRun } from './support/level-sim';

// 0 floor, 1 wall, 2 start, 3 chest. Row 1 is a corridor (cols 1–14). The start (1,3) sits
// below it behind a wall, so a mummy on row 1 never sees the hero there. The safe zone
// (2 steps from the start) is (1,1), (1,2), (1,3), (1,4).
// prettier-ignore
const MAP: TileMap = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];
const START = { col: 1, row: 3 };

const mummy = (col: number, patrolCols: [number, number], row = 1): MummyTrap => ({
  type: 'mummy',
  col,
  row,
  patrolCols,
});

interface Setup {
  map?: TileMap;
  mummies?: MummyTrap[];
  flames?: Flame[];
  spikes?: Spike[];
  blades?: Blade[];
  key?: GridPos;
}

type Dir = 'east' | 'west' | 'south' | 'north';

function setup({
  map = MAP,
  mummies = [],
  flames = [],
  spikes = [],
  blades = [],
  key = { col: -1, row: -1 },
}: Setup = {}) {
  const machine = createGameState();
  const sim = createSim({ machine });
  machine.go('building');
  sim.load({ map, coins: [], key, key2: null, flames, spikes, blades, mummies });
  machine.go('entering');
  machine.go('playing');
  const log: { type: keyof SimEvents; tick: number; ms: number; e: unknown }[] = [];
  let ticks = 0;
  const types = [
    'died',
    'respawned',
    'landed',
    'step',
    'key',
    'chestOpened',
    'chestLocked',
    'mummyState',
    'mummyDied',
  ] as const;
  for (const type of types) {
    sim.on(type, (e) => log.push({ type, tick: ticks, ms: sim.snapshot().levelMs, e }));
  }
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      ticks++;
      sim.update();
    }
  };
  /** Tick until the level clock reaches `ms` (to the nearest tick). */
  const runTo = (ms: number) => {
    while (sim.snapshot().levelMs + TICK_MS / 2 <= ms) tick();
  };
  const stepTo = (dir: Dir) => {
    while (sim.snapshot().hitStop) tick();
    sim.input.press(dir);
    sim.input.release(dir);
    tick();
    while (sim.snapshot().moving) tick();
  };
  const of = <K extends keyof SimEvents>(type: K) =>
    log
      .filter((l) => l.type === type)
      .map((l) => ({ tick: l.tick, ms: l.ms, e: l.e as SimEvents[K] }));
  return { sim, machine, log, tick, runTo, stepTo, of, ticks: () => ticks };
}

const centre = (col: number, row: number) => tileToWorld(col, row);

describe('mummy controllers in the sim', () => {
  it('builds a mummy per trap and ticks it on the level clock', () => {
    const g = setup({ mummies: [mummy(10, [10, 13])] });
    expect(g.sim.mummies()).toHaveLength(1);
    g.runTo(600);
    expect(g.sim.mummies()[0]).toMatchObject({
      index: 0,
      state: 'patrol',
      from: { col: 10, row: 1 },
      to: { col: 11, row: 1 },
      facing: 'east',
      alive: true,
    });
    g.runTo(800);
    expect(g.sim.mummyPosition(0, 0)).toEqual({ x: 22, z: 3 }); // halfway from (10,1) to (11,1)
    expect(g.sim.mummies()[0]?.progress).toBeCloseTo(0.5, 6);
    g.runTo(1000);
    expect(g.sim.mummyPosition(0, 0)).toEqual(centre(11, 1));
  });
});

describe('mummy deaths', () => {
  it('dies landing on a live whole-tile hazard (a patrol step onto a live flame)', () => {
    // The flame is on 500–2500; the patrol step (which never checks) starts at 600.
    const g = setup({
      mummies: [mummy(10, [10, 13])],
      flames: [{ tile: { col: 11, row: 1 }, phase: 0 }],
    });
    g.runTo(985);
    expect(g.of('mummyDied')).toEqual([]);
    g.runTo(1000);
    expect(g.of('mummyDied').map((d) => d.e)).toEqual([
      { index: 0, atMs: expect.closeTo(1000, 6), position: centre(11, 1), cause: 'flame' },
    ]);
    expect(g.sim.mummies()[0]?.alive).toBe(false);
  });

  it('dies when a hazard goes live on its logical tile mid-step (a floor spike up at 800)', () => {
    // Up from phase + 650. The step to (11,1) runs 600–1000, so the mummy holds (11,1).
    const g = setup({
      mummies: [mummy(10, [10, 13])],
      spikes: [{ kind: 'floorSpike', tile: { col: 11, row: 1 }, phase: 150 }],
    });
    g.runTo(2000);
    const [d] = g.of('mummyDied');
    expect(d?.e).toMatchObject({ index: 0, cause: 'floorSpike', atMs: expect.closeTo(800, 6) });
    expect(d?.e.position.x).toBeCloseTo(22, 6); // halfway from (10,1) to (11,1)
    // It crumbles where it died: the drawn position never slides on to (11,1).
    expect(g.sim.mummyPosition(0, 0)).toEqual(d?.e.position);
  });

  it('a dead mummy stops: no more states or steps, and its position stays put', () => {
    const g = setup({
      mummies: [mummy(10, [10, 13])],
      flames: [{ tile: { col: 11, row: 1 }, phase: 0 }],
    });
    g.runTo(1000);
    const states = g.of('mummyState').length;
    g.runTo(10_000);
    expect(g.of('mummyState')).toHaveLength(states);
    expect(g.sim.mummies()[0]).toMatchObject({ alive: false, from: { col: 11 }, to: { col: 11 } });
    expect(g.sim.mummyPosition(0, 0.5)).toEqual(centre(11, 1));
  });

  it('dies on blade contact mid-step, and indices stay stable', () => {
    // A second mummy far east keeps index 1 whatever happens to index 0.
    const run = (phase: number) => {
      const g = setup({
        mummies: [mummy(10, [10, 12]), mummy(14, [13, 14])],
        blades: [{ tile: { col: 11, row: 1 }, phase }],
      });
      g.runTo(4000);
      return g;
    };
    // A phase whose contact kills the mummy mid-step (away from every tile centre).
    let found: ReturnType<typeof run> | null = null;
    for (let phase = 0; phase < 1600 && !found; phase += 20) {
      const g = run(phase);
      const d = g.of('mummyDied').find((x) => x.e.index === 0);
      if (d && Math.abs(((d.e.position.x - 1) / 2) % 1) > 0.05) found = g;
    }
    const d = found?.of('mummyDied').find((x) => x.e.index === 0);
    expect(d?.e.cause).toBe('blade');
    expect(Math.abs((d?.e.position.x ?? 0) - centre(11, 1).x)).toBeLessThan(2);
    expect(found?.sim.mummies().map((m) => [m.index, m.alive])).toEqual([
      [0, false],
      [1, true],
    ]);
  });

  it('dies on a go-live during the hero dying window', () => {
    // A flame on the start kills the hero at 700 (dying until 1230); the mummy's spike comes
    // up under it at 800.
    const g = setup({
      mummies: [mummy(10, [10, 13])],
      flames: [{ tile: START, phase: 200 }],
      spikes: [{ kind: 'floorSpike', tile: { col: 11, row: 1 }, phase: 150 }],
    });
    g.runTo(2000);
    const [died] = g.of('died');
    const [md] = g.of('mummyDied');
    expect(died?.ms).toBeCloseTo(700, 6);
    expect(md?.ms).toBeCloseTo(800, 6);
    expect(md?.e.cause).toBe('floorSpike');
  });
});

describe('the landing re-check (flames only, strict v2 parity)', () => {
  // A flame (or spike) on the start kills the hero; it respawns into it under grace, and
  // grace ending re-checks nothing. The mummy lands at 1000, 1600 and 2200.
  const patrol = () => mummy(10, [10, 14]);

  it('a surviving mummy landing kills a hero standing in a live flame after grace', () => {
    const g = setup({ mummies: [patrol()], flames: [{ tile: START, phase: 0 }] }); // on 500–2500
    g.runTo(2500);
    expect(g.of('died').map((d) => Math.round(d.ms))).toEqual([500, 2200]);
    expect(g.of('died')[1]?.e.cause).toEqual({ kind: 'flame' });
  });

  it('skips spikes: a hero standing on a live spike is not re-checked', () => {
    const g = setup({
      mummies: [patrol()],
      spikes: [{ kind: 'floorSpike', tile: START, phase: 0 }], // up 650–2650
    });
    g.runTo(2600);
    expect(g.of('died').map((d) => Math.round(d.ms))).toEqual([650]);
  });

  it('a dying landing does not re-check', () => {
    const g = setup({
      mummies: [patrol()],
      flames: [
        { tile: START, phase: 0 },
        { tile: { col: 13, row: 1 }, phase: 0 }, // live before the 1800 step onto it
      ],
    });
    g.runTo(2400);
    expect(g.of('mummyDied').map((d) => [Math.round(d.ms), d.e.cause])).toEqual([[2200, 'flame']]);
    expect(g.of('died').map((d) => Math.round(d.ms))).toEqual([500]);
  });
});

describe('body contact', () => {
  it('neighbouring bodies never touch, mid-step included (ADR 0005)', () => {
    // Each body stands on a tile or steps to a neighbour. Bodies whose tiles (from and to)
    // all differ never come within 0.8 m.
    const tiles: GridPos[] = [];
    for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) tiles.push({ col, row });
    const moves: [GridPos, GridPos][] = [];
    for (const a of tiles) {
      moves.push([a, a]);
      for (const b of tiles) {
        if (Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1) moves.push([a, b]);
      }
    }
    const key = (t: GridPos) => `${t.col},${t.row}`;
    const ps = [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1];
    let checked = 0;
    for (const [a0, a1] of moves) {
      for (const [b0, b1] of moves) {
        const as = new Set([key(a0), key(a1)]);
        if (as.has(key(b0)) || as.has(key(b1))) continue;
        for (const p of ps) {
          for (const q of ps) {
            checked++;
            if (bodiesTouch(stepPosition(a0, a1, p), stepPosition(b0, b1, q))) {
              throw new Error(`touch: ${key(a0)}→${key(a1)}@${p} vs ${key(b0)}→${key(b1)}@${q}`);
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(bodiesTouch(centre(3, 3), { x: 7.79, z: 7 })).toBe(true);
    expect(bodiesTouch(centre(3, 3), { x: 7.81, z: 7 })).toBe(false);
  });
});

const same = (a: GridPos, b: GridPos) => a.col === b.col && a.row === b.row;
/** How far `x` (world) is from the nearest tile centre, in tiles. */
const offCentre = (x: number) => {
  const t = (x - 1) / 2;
  return Math.abs(t - Math.round(t));
};

/** From the start up to row 1, then east to `col` (stops early if the hero dies). */
function walkEast(g: ReturnType<typeof setup>, col: number) {
  g.stepTo('north');
  g.stepTo('north');
  while (g.sim.snapshot().tile.col < col && g.of('died').length === 0) g.stepTo('east');
}

describe('hero–mummy contact (ADR 0005)', () => {
  /**
   * The hero waits on (7,1) for `wait` ticks while the mummy chases in from the east, then
   * steps east once. Records whether the two swap tiles mid-step, and the deaths after.
   */
  function headOn(wait: number) {
    const g = setup({ mummies: [mummy(12, [11, 13])] });
    walkEast(g, 7);
    g.tick(wait);
    let heroStep: { from: GridPos; to: GridPos } | null = null;
    let swapAtDeath = false;
    let swapped = false;
    const swapping = () => {
      const m = g.sim.mummies()[0];
      return (
        heroStep !== null &&
        m !== undefined &&
        m.alive &&
        m.progress < 1 &&
        same(m.from, heroStep.to) &&
        same(m.to, heroStep.from)
      );
    };
    g.sim.on('step', (e) => (heroStep = { from: e.from, to: e.to }));
    g.sim.on('landed', () => (heroStep = null));
    /** The mummy's position on the kill tick. */
    let mummyAtDeath: WorldXZ | null = null;
    g.sim.on('died', () => {
      swapAtDeath = swapping();
      mummyAtDeath = g.sim.mummyPosition(0, 0);
      heroStep = null;
    });
    const diedBefore = g.of('died').length;
    g.sim.input.press('east');
    g.sim.input.release('east');
    for (let i = 0; i < 40; i++) {
      g.tick();
      swapped ||= swapping();
    }
    const deaths = g.of('died').slice(diedBefore);
    return { g, swapped: swapped || swapAtDeath, swapAtDeath, deaths, mummyAtDeath };
  }

  it('catches a head-on swap (v2 tile occupancy missed it)', () => {
    let swaps = 0;
    for (let wait = 150; wait < 300; wait++) {
      const r = headOn(wait);
      if (!r.swapped) continue;
      swaps++;
      // Every swap kills, during the swap, by the mummy.
      expect(r.swapAtDeath).toBe(true);
      expect(r.deaths.map((d) => d.e.cause.kind)).toEqual(['mummy']);
    }
    expect(swaps).toBeGreaterThan(0);
  });

  it('a mummy kill records the mummy mid-step position as from', () => {
    let checked = 0;
    for (let wait = 150; wait < 300 && checked === 0; wait++) {
      const r = headOn(wait);
      const [d] = r.deaths;
      const from = d?.e.cause.from;
      // The first kill with the mummy well into its step.
      if (!r.swapAtDeath || !from || offCentre(from.x) < 0.1) continue;
      checked++;
      expect(from).toEqual(r.mummyAtDeath);
      expect(from.z).toBe(centre(0, 1).z);
      expect(r.g.sim.heroDeathCause()).toEqual({ kind: 'mummy', from });
    }
    expect(checked).toBe(1);
  });

  it('grace blocks contact; once grace ends, contact kills again', () => {
    // A flame on the start kills the hero at 700: respawn 970, unlock 1230, grace to 1970.
    // The hero walks to (4,1) under grace; the patrolling mummy walks through it at 1800.
    const g = setup({ mummies: [mummy(3, [3, 4])], flames: [{ tile: START, phase: 200 }] });
    g.runTo(1240);
    expect(g.of('died').map((d) => Math.round(d.ms))).toEqual([700]);
    let touchedInGrace = 0;
    const watch = () => {
      const s = g.sim.snapshot();
      if (s.grace && bodiesTouch(g.sim.heroPosition(0), g.sim.mummyPosition(0, 0)))
        touchedInGrace++;
    };
    for (const d of ['north', 'north', 'east', 'east', 'east'] as const) {
      while (g.sim.snapshot().hitStop) g.tick();
      g.sim.input.press(d);
      g.sim.input.release(d);
      do {
        g.tick();
        watch();
      } while (g.sim.snapshot().moving);
    }
    while (g.sim.snapshot().grace) {
      g.tick();
      watch();
    }
    expect(touchedInGrace).toBeGreaterThan(0);
    expect(g.of('died')).toHaveLength(1);
    // After grace, stepping back into the mummy kills.
    g.sim.input.press('west');
    g.sim.input.release('west');
    g.tick(30);
    const deaths = g.of('died');
    expect(deaths).toHaveLength(2);
    expect(deaths[1]?.ms).toBeGreaterThan(1970);
    expect(deaths[1]?.e.cause.kind).toBe('mummy');
  });

  it('hazardsOff stops mummy kills; mummiesOff takes the mummies out', () => {
    const g = setup({ mummies: [mummy(12, [11, 13])] });
    g.sim.ignoreHazards = true;
    walkEast(g, 7);
    let touched = 0;
    for (let i = 0; i < 600; i++) {
      g.tick();
      if (bodiesTouch(g.sim.heroPosition(0), g.sim.mummyPosition(0, 0))) touched++;
    }
    expect(touched).toBeGreaterThan(0);
    expect(g.of('died')).toEqual([]);

    const off = setup({ mummies: [mummy(12, [11, 13])] });
    off.sim.mummiesOff = true;
    expect(off.sim.mummies()).toEqual([]);
    walkEast(off, 9);
    off.runTo(10_000);
    expect(off.of('died')).toEqual([]);
    expect(off.of('mummyState')).toEqual([]);
  });
});

describe('mummiesOff mid-level', () => {
  /** Level ms (rounded) at which each patrol step starts, from tick-by-tick read-outs. */
  const stepStarts = (g: ReturnType<typeof setup>, untilMs: number) => {
    const starts: number[] = [];
    let last = '';
    while (g.sim.snapshot().levelMs + TICK_MS / 2 <= untilMs) {
      g.tick();
      const m = g.sim.mummies()[0];
      const key = m ? `${m.to.col},${m.to.row}` : '';
      if (m && m.progress < 1 && key !== last) starts.push(Math.round(g.sim.snapshot().levelMs));
      if (m) last = m.progress < 1 ? key : '';
    }
    return starts;
  };

  it('re-enabled, the mummies restart patrol on the current level clock (no catch-up)', () => {
    const g = setup({ mummies: [mummy(10, [10, 13])] });
    g.sim.mummiesOff = true;
    g.runTo(5000);
    g.sim.mummiesOff = false;
    // From home, the patrol period's first boundary is a full 600 ms later; then a 400 ms
    // step and a 200 ms pause, every 600 ms, with the bounce at (13,1) taking 7400's.
    expect(stepStarts(g, 8100)).toEqual([5600, 6200, 6800, 8000]);
    expect(g.sim.mummies()[0]).toMatchObject({ state: 'patrol', alive: true });
  });

  it('a mummy that died before the switch stays dead', () => {
    const g = setup({
      mummies: [mummy(10, [10, 13])],
      flames: [{ tile: { col: 11, row: 1 }, phase: 0 }],
    });
    g.runTo(1000);
    const [d] = g.of('mummyDied');
    expect(d).toBeDefined();
    g.sim.mummiesOff = true;
    g.runTo(3000);
    g.sim.mummiesOff = false;
    g.runTo(5000);
    expect(g.sim.mummies()[0]?.alive).toBe(false);
    expect(g.sim.mummyPosition(0, 0)).toEqual(d?.e.position);
    expect(g.of('mummyDied')).toHaveLength(1);
  });
});

describe('kills before the landing', () => {
  // The chest sits in the corridor at (7,1).
  const CHEST_MAP = MAP.map((r, row) =>
    r.map((v, col) => (row === 1 && col === 7 ? 3 : row === 4 && col === 1 ? 1 : v)),
  );

  it('a chest landing on the same tick as mummy contact resolves as death', () => {
    // Search the hero's wait on (6,1) for a step onto the chest whose landing tick is the
    // tick the chasing mummy first touches it.
    let found = 0;
    for (let wait = 0; wait < 300 && found === 0; wait++) {
      const g = setup({ map: CHEST_MAP, mummies: [mummy(12, [11, 13])] });
      walkEast(g, 6);
      if (g.of('died').length > 0) continue;
      g.tick(wait);
      if (g.of('died').length > 0) break; // the mummy reached the hero first
      g.sim.input.press('east');
      g.sim.input.release('east');
      const step = g.of('step').at(-1);
      g.tick(12);
      const [died] = g.of('died');
      if (!step || !same(step.e.to, { col: 7, row: 1 }) || !died) continue;
      if (died.tick !== step.tick + 8) continue; // 120 ms lands on the 8th tick
      found++;
      expect(died.e.cause.kind).toBe('mummy');
      expect(g.of('chestLocked')).toEqual([]);
      expect(g.of('chestOpened')).toEqual([]);
      expect(g.of('landed').some((l) => same(l.e.tile, { col: 7, row: 1 }))).toBe(false);
    }
    expect(found).toBe(1);
  });
});

describe('determinism, hit-stop and luring', () => {
  it('two sims on the same level and input give identical mummy traces', () => {
    const trace = () => {
      const run = levelRun(4, 7);
      const out: string[] = [];
      run.sim.on('mummyState', (e) => out.push(JSON.stringify(e)));
      run.sim.on('mummyDied', (e) => out.push(JSON.stringify(e)));
      run.sim.on('died', (e) => out.push(JSON.stringify(e)));
      const record = () =>
        out.push(JSON.stringify([run.sim.mummies(), run.sim.mummyPosition(0, 0)]));
      for (const dir of run.moves) {
        run.step(dir);
        record();
      }
      for (let i = 0; i < 1200; i++) {
        run.tick();
        record();
      }
      return out;
    };
    const a = trace();
    expect(a.length).toBeGreaterThan(1200);
    expect(new Set(a).size).toBeGreaterThan(10); // the mummy moves
    expect(trace()).toEqual(a);
  });

  it('hit-stop freezes mummies', () => {
    const g = setup({ mummies: [mummy(10, [10, 13])], key: { col: 2, row: 1 } });
    g.runTo(1100);
    g.stepTo('north');
    g.stepTo('north');
    g.sim.input.press('east');
    g.sim.input.release('east');
    while (g.of('key').length === 0) g.tick();
    expect(g.sim.snapshot().hitStop).toBe(true);
    const m = g.sim.mummies()[0];
    expect(m?.progress).toBeGreaterThan(0);
    expect(m?.progress).toBeLessThan(1); // mid-step
    const frozen = JSON.stringify(g.sim.mummies());
    const at = g.sim.mummyPosition(0, 0);
    let skipped = 0;
    while (g.sim.snapshot().hitStop) {
      expect(g.sim.mummyPosition(0, 0.5)).toEqual(at);
      g.tick();
      skipped++;
      expect(JSON.stringify(g.sim.mummies())).toBe(frozen);
    }
    expect(skipped).toBeGreaterThan(0);
    g.tick();
    expect(g.sim.mummyPosition(0, 0)).not.toEqual(at);
  });

  it('a blade lures a chasing mummy to its death (ADR 0004; pinned seed)', () => {
    // The hero stands on (7,1) beyond a blade on (9,1); the mummy sees it from its patrol and
    // chases across. Seed 4's blade phase (found by search) catches it mid-chase.
    const g = setup({
      mummies: [mummy(12, [11, 13])],
      blades: levelBlades([{ type: 'blade', col: 9, row: 1 }], 4),
    });
    g.sim.ignoreHazards = true;
    walkEast(g, 7);
    let stateAtDeath: string | undefined;
    g.sim.on('mummyDied', () => (stateAtDeath = g.sim.mummies()[0]?.state));
    let onBlade = false;
    while (g.sim.snapshot().levelMs < 15_000 && !stateAtDeath) {
      g.tick();
      const m = g.sim.mummies()[0];
      onBlade ||= m !== undefined && same(m.to, { col: 9, row: 1 });
    }
    expect(onBlade).toBe(true); // the blade tile is ordinary floor to it
    expect(g.of('mummyDied').map((d) => d.e.cause)).toEqual(['blade']);
    expect(stateAtDeath).toBe('chase');
    const d = g.of('mummyDied')[0];
    expect(Math.abs((d?.e.position.x ?? 0) - centre(9, 1).x)).toBeLessThan(1);
    // The death is a pure function of the blade: it touches the mummy where it died.
    const b = centre(9, 1);
    const p = d?.e.position ?? b;
    expect(
      bladeTouches(bladeAngle(d?.e.atMs ?? 0, g.sim.blades()[0]?.phase ?? 0), p.z - b.z, p.x - b.x),
    ).toBe(true);
  });
});

describe('the hero out of play (SimOptions.heroInPlay, ticket 09)', () => {
  // The sim's own gate, on a crafted map. The spec's pinned level-4 boot through the
  // director is in director.test.ts ("on a pinned level-4 boot, …").
  // The start (1,1) in plain sight of a mummy patrolling (4..6, 1), three tiles away.
  // prettier-ignore
  const OPEN: TileMap = [
    [1, 1, 1, 1, 1, 1, 1, 1],
    [1, 2, 0, 0, 0, 0, 0, 1],
    [1, 3, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1],
  ];

  function inShell() {
    let inPlay = false;
    const machine = createGameState();
    const sim = createSim({ machine, heroInPlay: () => inPlay });
    machine.go('building');
    sim.load({
      map: OPEN,
      coins: [],
      key: { col: -1, row: -1 },
      key2: null,
      mummies: [mummy(5, [4, 6])],
    });
    machine.go('entering');
    const states: string[] = [];
    sim.on('mummyState', (e) => states.push(e.state));
    const tick = (n: number) => {
      for (let i = 0; i < n; i++) sim.update();
    };
    return {
      sim,
      states,
      tick,
      enterPlay() {
        inPlay = true;
      },
    };
  }

  it('a mummy with the hero in sight never alerts while the hero is out of play', () => {
    const g = inShell();
    g.tick(600); // 10 s
    expect(g.states).toEqual([]);
    expect(g.sim.mummies()[0]?.state).toBe('patrol');
  });

  it('alerts once the hero is in play', () => {
    const g = inShell();
    g.tick(120);
    g.enterPlay();
    g.tick(60);
    expect(g.states[0]).toBe('alert');
  });

  it('defaults to always in play', () => {
    const machine = createGameState();
    const sim = createSim({ machine });
    machine.go('building');
    sim.load({
      map: OPEN,
      coins: [],
      key: { col: -1, row: -1 },
      key2: null,
      mummies: [mummy(5, [4, 6])],
    });
    machine.go('entering');
    const states: string[] = [];
    sim.on('mummyState', (e) => states.push(e.state));
    for (let i = 0; i < 60; i++) sim.update();
    expect(states[0]).toBe('alert');
  });
});
