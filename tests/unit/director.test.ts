import { describe, expect, it } from 'vitest';
import type { GeneratedLevel, Level } from '@core/generator';
import type { WorldXZ } from '@core/grid';
import { tileToWorld } from '@core/grid';
import { levelBlades } from '@core/blade';
import { flamePhase, levelFlames, SPIKE_CYCLE } from '@core/hazards';
import { LEVEL_COUNT } from '@core/run-seed';
import type { RunStart } from '@core/run-seed';
import { createRunTally, createSim, TICK_MS } from '@game/sim';
import { createDirector, createGameState, TRANSITION_TIMING } from '@game/state';
import type { LevelBuild, MachineState, ShellTiming } from '@game/state';

// Level A: start (1,1), key (2,1), chest (3,1). Level B: start (3,1), key (2,1), chest (1,1).
const LEVEL_A: Level = {
  map: [
    [1, 1, 1, 1, 1],
    [1, 2, 0, 3, 1],
    [1, 1, 1, 1, 1],
  ],
  key: { col: 2, row: 1 },
  key2: null,
  coins: [],
  traps: [],
  exitCol: 3,
  exitRow: 1,
};
const LEVEL_B: Level = {
  map: [
    [1, 1, 1, 1, 1],
    [1, 3, 0, 2, 1],
    [1, 1, 1, 1, 1],
  ],
  key: { col: 2, row: 1 },
  key2: null,
  coins: [],
  traps: [],
  exitCol: 1,
  exitRow: 1,
};

/** The spec's shell timing (look.shell's starting values; unread before ticket 08). */
const SHELL_TIMING: ShellTiming = {
  craneMs: 900,
  playerLockMs: 200,
  titleLockMs: 200,
  winLockMs: 200,
  finalLockMs: 1000,
};

const PINNED: RunStart = { base: 42, level: 0, seed: 42, pinned: true, warnings: [] };
const UNPINNED: RunStart = { base: 7, level: 0, seed: 7, pinned: false, warnings: [] };

function setup({
  run = PINNED,
  reduced = false,
  precompile = () => Promise.resolve(),
  generate = (index: number) => (index === 0 ? LEVEL_A : LEVEL_B),
  lastLevel,
  dev,
  warn,
  shellTiming = () => SHELL_TIMING,
}: {
  shellTiming?: () => ShellTiming;
  lastLevel?: number;
  dev?: boolean | undefined;
  warn?: (message: string) => void;
  run?: RunStart;
  reduced?: boolean;
  precompile?: () => Promise<void>;
  generate?: (index: number, seed: number) => Level | GeneratedLevel;
} = {}) {
  const machine = createGameState();
  const sim = createSim({ map: LEVEL_A.map, machine, tally: createRunTally() });
  const log: string[] = [];
  const builds: LevelBuild[] = [];
  const iris: { kind: 'open' | 'close'; at: WorldXZ; ms: number }[] = [];
  const runs: RunStart[] = [];
  const errors: unknown[] = [];
  let precompiles = 0;
  let seeds = 100;
  const states: MachineState[] = [];
  machine.onChange((to) => states.push(to));
  const director = createDirector({
    machine,
    sim,
    view: {
      build(b) {
        builds.push(b);
        log.push(`build ${b.index}`);
      },
      precompile() {
        precompiles++;
        return precompile();
      },
    },
    transition: {
      close: (at, ms) => iris.push({ kind: 'close', at, ms }),
      open: (at, ms) => iris.push({ kind: 'open', at, ms }),
    },
    cameraRig: { resetLag: () => log.push('resetLag') },
    run,
    drawSeed: () => seeds++,
    reducedMotion: () => reduced,
    shellTiming,
    generate,
    ...(lastLevel === undefined ? {} : { lastLevel }),
    ...(dev === undefined ? {} : { dev }),
    ...(warn === undefined ? {} : { warn }),
    onRun: (r) => runs.push(r),
    onError: (e) => errors.push(e),
  });
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) director.update();
  };
  /** Tick until the machine is in `state`; returns the ms it took. */
  const until = (state: MachineState, limit = 5000) => {
    const t0 = sim.snapshot().simMs;
    while (machine.state !== state) {
      if (sim.snapshot().simMs - t0 > limit) throw new Error(`never reached ${state}`);
      tick();
    }
    return sim.snapshot().simMs - t0;
  };
  /** Walk `n` tiles `dir` and stop (a key's hit-stop on the way only delays it). */
  const walk = (dir: 'east' | 'west', n: number) => {
    let steps = 0;
    const count = () => steps++;
    sim.on('step', count);
    sim.input.press(dir);
    while (steps < n) tick();
    sim.input.release(dir);
    while (sim.snapshot().moving) tick();
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return {
    machine,
    sim,
    director,
    log,
    builds,
    iris,
    runs,
    errors,
    states,
    get precompiles() {
      return precompiles;
    },
    tick,
    until,
    walk,
    flush,
  };
}

/** Boot to `playing` on the first level. */
async function playing(opts?: Parameters<typeof setup>[0]) {
  const g = setup(opts);
  g.director.start();
  await g.flush();
  g.until('playing');
  return g;
}

describe('the director', () => {
  describe('a level whose wall spikes were dropped', () => {
    const DROPPED: GeneratedLevel = { ...LEVEL_A, wallSpikesDropped: true };

    it('fails the build in dev (and by default, so tests catch it)', async () => {
      for (const dev of [true, undefined]) {
        const warnings: string[] = [];
        const g = setup({ generate: () => DROPPED, warn: (m) => warnings.push(m), dev });
        g.director.start();
        await g.flush();
        expect(g.machine.state).toBe('failed');
        expect(String(g.errors[0])).toMatch(/level 0 seed 42.*wall spikes/);
        expect(g.builds).toEqual([]);
        expect(warnings).toEqual([]);
      }
    });

    it('warns in production and plays the level without them', async () => {
      const warnings: string[] = [];
      const g = await playing({
        generate: () => DROPPED,
        warn: (m) => warnings.push(m),
        dev: false,
      });
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toMatch(/level 0 seed 42.*wall spikes/);
      expect(g.errors).toEqual([]);
      expect(g.builds.map((b) => b.index)).toEqual([0]);
    });

    it('stays quiet when nothing was dropped', async () => {
      const warnings: string[] = [];
      const g = await playing({
        generate: () => ({ ...LEVEL_A, wallSpikesDropped: false }),
        warn: (m) => warnings.push(m),
        dev: false,
      });
      expect(warnings).toEqual([]);
      expect(g.errors).toEqual([]);
    });
  });

  it('loads each level’s flames and blades into the sim, phases seeded from the level seed', async () => {
    const traps: Level['traps'] = [
      { type: 'blade', col: 1, row: 1 },
      { type: 'flame', col: 2, row: 1 },
    ];
    const g = await playing({ generate: () => ({ ...LEVEL_A, traps }) });
    expect(g.sim.flames()).toEqual([
      expect.objectContaining({
        tile: { col: 2, row: 1 },
        phase: flamePhase(42, { col: 2, row: 1 }),
      }),
    ]);
    expect(g.sim.flames()).toEqual(levelFlames(traps, 42).map((f) => expect.objectContaining(f)));
    expect(g.sim.blades()).toEqual(levelBlades(traps, 42).map((b) => expect.objectContaining(b)));
    expect(g.sim.blades()).toHaveLength(1);
  });

  it('loads each level’s floor spikes into the sim, phases over the spike cycle', async () => {
    const traps: Level['traps'] = [
      { type: 'flame', col: 2, row: 1 },
      { type: 'spike', col: 3, row: 1 },
    ];
    const g = await playing({ generate: () => ({ ...LEVEL_A, traps }) });
    expect(g.sim.spikes()).toEqual([
      expect.objectContaining({
        kind: 'floorSpike',
        tile: { col: 3, row: 1 },
        phase: flamePhase(42, { col: 3, row: 1 }, SPIKE_CYCLE),
      }),
    ]);
    expect(g.sim.flames()).toHaveLength(1);
  });

  it('builds the first level behind INK, precompiles once, then irises open on the hero', async () => {
    const g = setup();
    g.director.start();
    expect(g.machine.state).toBe('building');
    expect(g.log).toEqual(['build 0', 'resetLag']);
    expect(g.builds[0]).toMatchObject({ index: 0, seed: 42, level: LEVEL_A });
    expect(g.precompiles).toBe(1);
    g.tick(3);
    expect(g.machine.state).toBe('building'); // waiting on compileAsync
    await g.flush();
    g.tick();
    expect(g.machine.state).toBe('entering');
    expect(g.iris).toEqual([{ kind: 'open', at: tileToWorld(1, 1), ms: TRANSITION_TIMING.irisMs }]);
  });

  it('unlocks input once the iris has opened, and not before', async () => {
    const g = setup();
    g.director.start();
    await g.flush();
    g.until('entering');
    const ms = g.until('playing');
    expect(ms).toBeGreaterThanOrEqual(TRANSITION_TIMING.irisMs - 1e-6);
    expect(ms).toBeLessThan(TRANSITION_TIMING.irisMs + TICK_MS + 1e-6);
  });

  it('a direction held through entering does not walk on arrival', async () => {
    const g = setup();
    g.director.start();
    await g.flush();
    g.until('entering');
    g.sim.input.press('east');
    g.until('playing');
    g.tick(20);
    expect(g.sim.snapshot().tile).toEqual({ col: 1, row: 1 });
  });

  it('opening the chest clears input, leaves, waits 350 ms, then irises closed on the chest', async () => {
    const g = await playing();
    let openedAt = NaN;
    g.sim.on('chestOpened', () => (openedAt = g.sim.snapshot().simMs));
    g.walk('east', 2);
    expect(g.machine.state).toBe('leaving');
    expect(g.sim.snapshot().moving).toBe(false);
    expect(g.iris.filter((i) => i.kind === 'close')).toEqual([]);
    g.until('building'); // after delay + iris
    const wait = g.sim.snapshot().simMs - openedAt;
    expect(wait).toBeLessThan(
      TRANSITION_TIMING.chestDelayMs + TRANSITION_TIMING.irisMs + TICK_MS + 1e-6,
    );
    expect(wait).toBeGreaterThanOrEqual(
      TRANSITION_TIMING.chestDelayMs + TRANSITION_TIMING.irisMs - 1e-6,
    );
    expect(g.iris.at(-1)).toEqual({
      kind: 'close',
      at: tileToWorld(3, 1),
      ms: TRANSITION_TIMING.irisMs,
    });
  });

  it('a press during leaving does not move the hero (input is locked)', async () => {
    const g = await playing();
    g.walk('east', 2);
    g.sim.input.press('west');
    g.tick(5);
    expect(g.sim.snapshot().tile).toEqual({ col: 3, row: 1 });
  });

  it('leaving level 0 builds level 1 with levelSeed, resets camera lag, no second precompile', async () => {
    const g = await playing();
    g.walk('east', 2);
    g.until('building');
    expect(g.director.levelIndex).toBe(1);
    expect(g.builds[1]).toMatchObject({ index: 1, level: LEVEL_B });
    expect(g.builds[1]?.seed).not.toBe(42);
    expect(g.log.filter((l) => l === 'resetLag')).toHaveLength(2);
    expect(g.sim.snapshot().tile).toEqual({ col: 3, row: 1 }); // level B's start
    g.tick();
    expect(g.machine.state).toBe('entering');
    expect(g.precompiles).toBe(1);
    g.until('playing');
    expect(g.states).toEqual([
      'building',
      'entering',
      'playing',
      'leaving',
      'building',
      'entering',
      'playing',
    ]);
  });

  it('by default the end card follows the last level: levels 0 … LEVEL_COUNT − 1 play, then ended', async () => {
    const g = await playing();
    const last = LEVEL_COUNT - 1;
    for (let index = 1; index <= last; index++) {
      g.walk(index === 1 ? 'east' : 'west', 2);
      g.until('playing');
      expect(g.director.levelIndex).toBe(index);
    }
    g.walk('west', 2);
    g.until('ended');
    expect(g.director.levelIndex).toBe(last);
    expect(g.builds.map((b) => b.index)).toEqual(Array.from({ length: LEVEL_COUNT }, (_, i) => i));
  });

  it('opening the last level’s chest (lastLevel 1, as dev ?last=1) ends the slice: keys reset, coins kept, input cleared', async () => {
    const g = await playing({ lastLevel: 1 });
    g.walk('east', 2);
    g.until('playing');
    g.walk('west', 2);
    expect(g.sim.snapshot().keys).toBe(1);
    g.until('ended');
    expect(g.director.levelIndex).toBe(1);
    expect(g.sim.snapshot().keys).toBe(0);
    g.sim.input.press('east');
    g.tick(10);
    expect(g.machine.state).toBe('ended');
  });

  it('restart() acts only while ended', async () => {
    const g = await playing();
    expect(g.director.restart()).toBe(false);
    expect(g.machine.state).toBe('playing');
  });

  it('a pinned restart rebuilds the pinned level with the same seed, twice', async () => {
    const pinned1 = { ...PINNED, level: 1 };
    const g = await playing({ run: pinned1, lastLevel: 1 });
    expect(g.builds[0]).toMatchObject({ index: 1, seed: 42 });
    for (let i = 0; i < 2; i++) {
      g.walk('west', 2);
      g.until('ended');
      expect(g.director.restart()).toBe(true);
      expect(g.machine.state).toBe('building');
      expect(g.builds.at(-1)).toMatchObject({ index: 1, seed: 42 });
      g.until('playing');
    }
    expect(g.runs).toEqual([]);
    expect(g.precompiles).toBe(1);
  });

  it('an unpinned restart starts at level 0 with a fresh base seed and reports the run', async () => {
    const g = await playing({ run: UNPINNED, lastLevel: 1 });
    g.walk('east', 2);
    g.until('playing');
    const level1Seed = g.builds[1]?.seed;
    g.walk('west', 2);
    g.until('ended');
    g.director.restart();
    expect(g.runs).toEqual([{ base: 100, level: 0, seed: 100, pinned: false, warnings: [] }]);
    expect(g.builds.at(-1)).toMatchObject({ index: 0, seed: 100 });
    expect(g.director.run.base).toBe(100);
    g.until('playing');
    g.walk('east', 2);
    g.until('building');
    expect(g.builds.at(-1)?.seed).not.toBe(level1Seed);
  });

  it('under reduced motion the iris is an instant cut', async () => {
    const g = await playing({ reduced: true });
    expect(g.iris[0]?.ms).toBe(0);
    g.walk('east', 2);
    const wait = g.until('building');
    expect(wait).toBeLessThan(TRANSITION_TIMING.chestDelayMs + TICK_MS + 1e-6);
    expect(g.iris.at(-1)?.ms).toBe(0);
    g.tick();
    expect(g.machine.state).toBe('entering');
    g.tick();
    expect(g.machine.state).toBe('playing');
  });

  describe('stateSinceMs, the sim time each state began', () => {
    /** Each transition as a listener sees it: the state, its stamp, and the sim time. */
    function stamps(g: ReturnType<typeof setup>) {
      const seen: { to: MachineState; since: number; at: number }[] = [];
      g.machine.onChange((to) =>
        seen.push({ to, since: g.director.stateSinceMs, at: g.sim.timeAt(0) }),
      );
      return seen;
    }

    it('is 0 in loading, before any tick', () => {
      const g = setup();
      expect(g.machine.state).toBe('loading');
      expect(g.director.stateSinceMs).toBe(0);
    });

    it('is stamped at every transition of a run, before any later listener runs', async () => {
      const g = setup({ lastLevel: 0 });
      const seen = stamps(g);
      g.director.start();
      await g.flush();
      g.until('playing');
      g.walk('east', 2);
      g.until('ended');
      g.director.restart();
      g.until('entering');
      g.director.fail(new Error('late'));
      expect(seen.map((s) => s.to)).toEqual([
        'building',
        'entering',
        'playing',
        'leaving',
        'ended',
        'building',
        'entering',
        'failed',
      ]);
      for (const s of seen) expect(s.since).toBe(s.at);
      expect(g.director.stateSinceMs).toBe(seen.at(-1)?.at);
    });

    it('measures each timed phase from its state’s stamp, in ticks', async () => {
      const g = setup({ lastLevel: 0 });
      const seen = stamps(g);
      g.director.start();
      await g.flush();
      g.until('playing');
      g.walk('east', 2);
      g.until('ended');
      const since = (to: MachineState) => seen.find((s) => s.to === to)?.since ?? NaN;
      const ticks = (ms: number) => Math.round(ms / TICK_MS);
      expect(since('building')).toBe(0); // start() runs before the first tick
      expect(ticks(since('playing') - since('entering'))).toBe(26); // irisMs 420 → 26 ticks
      // chestDelayMs 350 is 21 ticks, then the iris closes over 26.
      expect(ticks(since('ended') - since('leaving'))).toBe(21 + 26);
    });
  });

  it('takes the shell timing as an option it does not read yet', async () => {
    let reads = 0;
    const g = await playing({
      shellTiming: () => {
        reads++;
        return {
          craneMs: 900,
          playerLockMs: 200,
          titleLockMs: 200,
          winLockMs: 200,
          finalLockMs: 1000,
        };
      },
    });
    g.walk('east', 2);
    g.until('playing');
    expect(reads).toBe(0);
  });

  it('a precompile rejection fails the machine and reports the error', async () => {
    const err = new Error('compile');
    const g = setup({ precompile: () => Promise.reject(err) });
    g.director.start();
    await g.flush();
    expect(g.machine.state).toBe('failed');
    expect(g.errors).toEqual([err]);
    g.tick(5);
    expect(g.machine.state).toBe('failed');
  });

  it('fail() reaches failed from loading (a GLB load error)', () => {
    const g = setup();
    const err = new Error('404');
    g.director.fail(err);
    expect(g.machine.state).toBe('failed');
    expect(g.errors).toEqual([err]);
    g.director.fail(err); // idempotent
    expect(g.errors).toHaveLength(1);
  });

  it('a build error fails the machine', () => {
    const g = setup();
    const machine = g.machine;
    const director = createDirector({
      machine,
      sim: g.sim,
      view: {
        build() {
          throw new Error('bad level');
        },
        precompile: () => Promise.resolve(),
      },
      transition: { close() {}, open() {} },
      cameraRig: { resetLag() {} },
      run: PINNED,
      drawSeed: () => 1,
      reducedMotion: () => false,
      shellTiming: () => SHELL_TIMING,
      onError: (e) => g.errors.push(e),
    });
    director.start();
    expect(machine.state).toBe('failed');
    expect(g.errors).toHaveLength(1);
  });
});
