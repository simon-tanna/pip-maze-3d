import { describe, expect, it } from 'vitest';
import { generateLevel } from '@core/generator';
import type { GeneratedLevel, Level } from '@core/generator';
import type { WorldXZ } from '@core/grid';
import { tileToWorld } from '@core/grid';
import { levelBlades } from '@core/blade';
import { flamePhase, levelFlames, SPIKE_CYCLE } from '@core/hazards';
import { LEVEL_COUNT } from '@core/run-seed';
import type { RunStart } from '@core/run-seed';
import { createRunTally, createSim, TICK_MS } from '@game/sim';
import { createDirector, createGameState, TRANSITION_TIMING } from '@game/state';
import { createPlayerDb, memoryStorage } from '@game/player-db';
import { createPlayerMenu } from '@ui/player-menu';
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
  shell = false,
}: {
  shellTiming?: () => ShellTiming;
  /** The shell's screens (main.ts: on unless dev `?shell=off`). Off by default here. */
  shell?: boolean;
  lastLevel?: number;
  dev?: boolean | undefined;
  warn?: (message: string) => void;
  run?: RunStart;
  reduced?: boolean;
  precompile?: () => Promise<void>;
  generate?: (index: number, seed: number) => Level | GeneratedLevel;
} = {}) {
  const machine = createGameState();
  // As main.ts wires it: the hero is out of play in the shell.
  const inPlay = { director: null as { readonly heroInPlay: boolean } | null };
  const sim = createSim({
    map: LEVEL_A.map,
    machine,
    tally: createRunTally(),
    heroInPlay: () => inPlay.director?.heroInPlay ?? true,
  });
  const log: string[] = [];
  const builds: LevelBuild[] = [];
  const iris: { kind: 'open' | 'close'; at: WorldXZ; ms: number }[] = [];
  const runs: RunStart[] = [];
  let runStarts = 0;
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
    shell,
    generate,
    ...(lastLevel === undefined ? {} : { lastLevel }),
    ...(dev === undefined ? {} : { dev }),
    ...(warn === undefined ? {} : { warn }),
    onRun: (r) => runs.push(r),
    onRunStart: () => runStarts++,
    onError: (e) => errors.push(e),
  });
  inPlay.director = director;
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
  /** Wait out the Win's lock, then press on (`continue()`). */
  const pass = () => {
    until('win');
    while (!director.continue()) tick();
  };
  /** The chest, the Win, and on to the next `state` (default `playing`). */
  const clear = (dir: 'east' | 'west', state: MachineState = 'playing') => {
    walk(dir, 2);
    pass();
    until(state);
  };
  const g = {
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
    get runStarts() {
      return runStarts;
    },
    tick,
    until,
    walk,
    flush,
    pass,
    clear,
  };
  return g;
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

  it('opening the chest clears input, leaves, and goes to the Win after 350 ms with the iris open', async () => {
    const g = await playing();
    let openedAt = NaN;
    g.sim.on('chestOpened', () => (openedAt = g.sim.snapshot().simMs));
    g.walk('east', 2);
    expect(g.machine.state).toBe('leaving');
    expect(g.sim.snapshot().moving).toBe(false);
    g.until('win');
    const wait = g.sim.snapshot().simMs - openedAt;
    expect(wait).toBeGreaterThanOrEqual(TRANSITION_TIMING.chestDelayMs - 1e-6);
    expect(wait).toBeLessThan(TRANSITION_TIMING.chestDelayMs + TICK_MS + 1e-6);
    expect(g.director.final).toBe(false);
    g.tick(600); // 10 s: the Win waits for a key, with the iris still open
    expect(g.machine.state).toBe('win');
    expect(g.iris.filter((i) => i.kind === 'close')).toEqual([]);
  });

  it('continue() closes the iris on the chest over irisMs, then builds the next level', async () => {
    const g = await playing();
    g.walk('east', 2);
    g.until('win');
    g.tick(30);
    expect(g.director.continue()).toBe(true);
    expect(g.machine.state).toBe('closing');
    expect(g.iris.at(-1)).toEqual({
      kind: 'close',
      at: tileToWorld(3, 1),
      ms: TRANSITION_TIMING.irisMs,
    });
    const ms = g.until('building');
    expect(ms).toBeGreaterThanOrEqual(TRANSITION_TIMING.irisMs - 1e-6);
    expect(ms).toBeLessThan(TRANSITION_TIMING.irisMs + TICK_MS + 1e-6);
    expect(g.director.levelIndex).toBe(1);
  });

  it('continue() refuses (false, nothing moves) outside the Win', async () => {
    const g = await playing();
    expect(g.director.continue()).toBe(false);
    expect(g.machine.state).toBe('playing');
    g.walk('east', 2);
    expect(g.machine.state).toBe('leaving');
    expect(g.director.continue()).toBe(false);
    g.pass();
    expect(g.machine.state).toBe('closing');
    expect(g.director.continue()).toBe(false);
    expect(g.iris.filter((i) => i.kind === 'close')).toHaveLength(1);
  });

  describe('the Win lock, in ticks from entering win', () => {
    /** Tick `n` times into the Win, then try `continue()`. */
    async function tryAt(n: number, opts?: Parameters<typeof setup>[0]) {
      const g = await playing(opts);
      g.walk('east', 2);
      g.until('win');
      g.tick(n);
      const locked = g.director.winLocked;
      return { g, locked, accepted: g.director.continue() };
    }

    it('refuses at tick 11 (183.3 ms) and accepts at tick 12 (200 ms)', async () => {
      expect(await tryAt(11)).toMatchObject({ locked: true, accepted: false });
      expect(await tryAt(12)).toMatchObject({ locked: false, accepted: true });
    });

    it('a refused key uses nothing up: the next one after the lock still continues', async () => {
      const g = await playing();
      g.walk('east', 2);
      g.until('win');
      for (let i = 0; i < 11; i++) {
        expect(g.director.continue()).toBe(false);
        g.tick();
      }
      expect(g.machine.state).toBe('win');
      g.tick();
      expect(g.director.continue()).toBe(true);
    });

    it('the Final Win refuses at tick 59 and accepts at tick 60 (1000 ms)', async () => {
      expect(await tryAt(59, { lastLevel: 0 })).toMatchObject({ locked: true, accepted: false });
      const at60 = await tryAt(60, { lastLevel: 0 });
      expect(at60).toMatchObject({ locked: false, accepted: true });
      expect(at60.g.director.final).toBe(true);
    });

    it('reads the locks live from shellTiming', async () => {
      const timing = { ...SHELL_TIMING, winLockMs: 500 };
      expect(await tryAt(29, { shellTiming: () => timing })).toMatchObject({ accepted: false });
      expect(await tryAt(30, { shellTiming: () => timing })).toMatchObject({ accepted: true });
    });

    it('winLocked is false outside the Win', async () => {
      const g = await playing();
      expect(g.director.winLocked).toBe(false);
      g.walk('east', 2);
      expect(g.machine.state).toBe('leaving');
      expect(g.director.winLocked).toBe(false);
    });
  });

  it('a press during leaving and the Win does not move the hero (input is locked)', async () => {
    const g = await playing();
    g.walk('east', 2);
    g.sim.input.press('west');
    g.tick(5);
    expect(g.sim.snapshot().tile).toEqual({ col: 3, row: 1 });
    g.until('win');
    g.tick(30);
    expect(g.sim.snapshot().tile).toEqual({ col: 3, row: 1 });
  });

  it('leaving level 0 builds level 1 with levelSeed, resets camera lag, no second precompile', async () => {
    const g = await playing();
    g.walk('east', 2);
    g.pass();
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
      'win',
      'closing',
      'building',
      'entering',
      'playing',
    ]);
    expect(g.director.final).toBe(false);
  });

  it('by default the Final Win follows the last level: levels 0 … LEVEL_COUNT − 1 play, then the Final Win', async () => {
    const g = await playing();
    const last = LEVEL_COUNT - 1;
    for (let index = 1; index <= last; index++) {
      g.clear(index === 1 ? 'east' : 'west');
      expect(g.director.levelIndex).toBe(index);
      expect(g.director.final).toBe(false);
    }
    g.walk('west', 2);
    g.until('win');
    expect(g.director.levelIndex).toBe(last);
    expect(g.director.final).toBe(true);
    expect(g.builds.map((b) => b.index)).toEqual(Array.from({ length: LEVEL_COUNT }, (_, i) => i));
  });

  it('the last level’s chest (lastLevel 1, as dev ?last=1) is the Final Win: final through win and closing, and a grid press does nothing', async () => {
    const g = await playing({ lastLevel: 1 });
    g.clear('east');
    g.walk('west', 2);
    g.until('win');
    expect(g.director.final).toBe(true);
    g.sim.input.press('east');
    g.tick(100);
    expect(g.machine.state).toBe('win');
    expect(g.sim.snapshot().tile).toEqual({ col: 1, row: 1 });
    expect(g.director.continue()).toBe(true);
    expect(g.director.final).toBe(true);
    g.until('building');
    expect(g.director.final).toBe(false);
  });

  it('a pinned Final Win rebuilds the pinned level with the same seed, twice', async () => {
    const pinned1 = { ...PINNED, level: 1 };
    const g = await playing({ run: pinned1, lastLevel: 1 });
    expect(g.builds[0]).toMatchObject({ index: 1, seed: 42 });
    for (let i = 0; i < 2; i++) {
      g.walk('west', 2);
      g.pass();
      g.until('building');
      expect(g.builds.at(-1)).toMatchObject({ index: 1, seed: 42 });
      g.until('playing');
    }
    expect(g.runs).toEqual([]);
    expect(g.precompiles).toBe(1);
  });

  it('an unpinned Final Win starts at level 0 with a fresh base seed and reports the run', async () => {
    const g = await playing({ run: UNPINNED, lastLevel: 1 });
    g.clear('east');
    const level1Seed = g.builds[1]?.seed;
    g.walk('west', 2);
    g.pass();
    expect(g.runs).toEqual([]); // not before the iris has closed
    g.until('building');
    expect(g.runs).toEqual([{ base: 100, level: 0, seed: 100, pinned: false, warnings: [] }]);
    expect(g.builds.at(-1)).toMatchObject({ index: 0, seed: 100 });
    expect(g.director.run.base).toBe(100);
    g.until('playing');
    g.walk('east', 2);
    g.pass();
    g.until('building');
    expect(g.builds.at(-1)?.seed).not.toBe(level1Seed);
  });

  it('onRunStart fires once per run, as the run’s first level starts playing', async () => {
    const g = setup({ lastLevel: 1 });
    g.director.start();
    await g.flush();
    g.until('entering');
    expect(g.runStarts).toBe(0);
    g.until('playing');
    expect(g.runStarts).toBe(1);
    g.clear('east'); // level 1: the same run
    expect(g.runStarts).toBe(1);
    g.walk('west', 2);
    g.pass();
    g.until('entering');
    expect(g.runStarts).toBe(1);
    g.until('playing'); // the Final Win's new run
    expect(g.runStarts).toBe(2);
  });

  it('the hazard clock is frozen from leaving through the Win and closing (5 s in win): flames and mummies hold', async () => {
    // Level A's corridor over a mummy's patrol row, joined at (1,2), with a flame at (5,3).
    const CLOCKED: Level = {
      map: [
        [1, 1, 1, 1, 1, 1, 1],
        [1, 2, 0, 3, 1, 1, 1],
        [1, 0, 1, 1, 1, 1, 1],
        [1, 0, 0, 0, 0, 0, 1],
        [1, 1, 1, 1, 1, 1, 1],
      ],
      key: { col: 2, row: 1 },
      key2: null,
      coins: [],
      traps: [
        { type: 'flame', col: 5, row: 3 },
        { type: 'mummy', col: 3, row: 3, patrolCols: [1, 5] },
      ],
      exitCol: 3,
      exitRow: 1,
    };
    const g = await playing({ generate: (index) => (index === 0 ? CLOCKED : LEVEL_B) });
    g.sim.ignoreHazards = true;
    const levelMs: Partial<Record<MachineState, number>> = {};
    g.machine.onChange((to) => {
      if (to === 'leaving' || to === 'win' || to === 'closing' || to === 'building') {
        levelMs[to] = g.sim.snapshot().levelMs; // `building`: before `sim.load` resets it
      }
    });
    g.tick(60); // let the mummy and the flame move first
    g.walk('east', 2);
    g.until('win');
    const flames = g.sim.flames();
    const mummies = g.sim.mummies();
    const where = g.sim.mummyPosition(0, 0);
    expect(mummies).toHaveLength(1);
    g.tick(300); // 5 s reading the Win
    expect(g.sim.flames()).toEqual(flames);
    expect(g.sim.mummies()).toEqual(mummies);
    expect(g.sim.mummyPosition(0, 0)).toEqual(where);
    g.pass();
    g.until('building');
    expect(levelMs.leaving).toBeGreaterThan(1000);
    expect(levelMs.win).toBe(levelMs.leaving);
    expect(levelMs.closing).toBe(levelMs.leaving);
    expect(levelMs.building).toBe(levelMs.leaving);
  });

  it('under reduced motion the iris is an instant cut', async () => {
    const g = await playing({ reduced: true });
    expect(g.iris[0]?.ms).toBe(0);
    g.walk('east', 2);
    g.pass();
    expect(g.iris.at(-1)?.ms).toBe(0);
    g.tick();
    expect(g.machine.state).toBe('building');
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
      g.pass();
      g.until('entering');
      g.director.fail(new Error('late'));
      expect(seen.map((s) => s.to)).toEqual([
        'building',
        'entering',
        'playing',
        'leaving',
        'win',
        'closing',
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
      g.pass();
      g.until('building');
      const since = (to: MachineState, nth = 0) =>
        seen.filter((s) => s.to === to)[nth]?.since ?? NaN;
      const ticks = (ms: number) => Math.round(ms / TICK_MS);
      expect(since('building')).toBe(0); // start() runs before the first tick
      expect(ticks(since('playing') - since('entering'))).toBe(26); // irisMs 420 → 26 ticks
      // chestDelayMs 350 is 21 ticks; the Final Win's lock is 60; the iris closes over 26.
      expect(ticks(since('win') - since('leaving'))).toBe(21);
      expect(ticks(since('closing') - since('win'))).toBe(60);
      expect(ticks(since('building', 1) - since('closing'))).toBe(26);
    });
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

describe('the shell states (ticket 09)', () => {
  /** Boot with the shell on and stop in `state`; record `entersTo` at every transition. */
  async function shellBoot(opts?: Parameters<typeof setup>[0]) {
    const g = setup({ shell: true, ...opts });
    const entersTo: string[] = [];
    g.machine.onChange((to) => entersTo.push(`${to}:${String(g.director.entersTo)}`));
    g.director.start();
    await g.flush();
    return Object.assign(g, { entersTo }); // keeps g's getters live
  }
  /** Through the Player and Title screens (each after its lock) into `descending`. */
  const intoPlay = (g: Awaited<ReturnType<typeof shellBoot>>) => {
    g.until('player');
    while (!g.director.confirmPlayer(() => undefined)) g.tick();
    while (!g.director.descend()) g.tick();
    g.until('playing');
  };

  it('boot leads to player: entersTo is player through entering, null after', async () => {
    const g = await shellBoot();
    g.until('player');
    expect(g.entersTo).toEqual(['building:null', 'entering:player', 'player:null']);
    expect(g.director.entersTo).toBeNull();
  });

  it('player → title → descending → playing, the crane taking craneMs (54 ticks)', async () => {
    const g = await shellBoot();
    g.until('player');
    g.tick(12);
    expect(g.director.confirmPlayer(() => undefined)).toBe(true);
    expect(g.machine.state).toBe('title');
    g.tick(12);
    expect(g.director.descend()).toBe(true);
    expect(g.machine.state).toBe('descending');
    g.tick(53);
    expect(g.machine.state).toBe('descending');
    g.tick();
    expect(g.machine.state).toBe('playing');
    expect(g.states).toEqual(['building', 'entering', 'player', 'title', 'descending', 'playing']);
  });

  it('under reduced motion the crane cuts: playing on the next tick', async () => {
    const g = await shellBoot({ reduced: true });
    g.until('player');
    g.tick(12);
    g.director.confirmPlayer(() => undefined);
    g.tick(12);
    g.director.descend();
    g.tick();
    expect(g.machine.state).toBe('playing');
  });

  it('the Player lock refuses at tick 11 and accepts at tick 12; refused, commit never runs', async () => {
    for (const [n, accepted] of [
      [11, false],
      [12, true],
    ] as const) {
      const g = await shellBoot();
      g.until('player');
      g.tick(n);
      let commits = 0;
      expect(g.director.confirmPlayer(() => commits++)).toBe(accepted);
      expect(commits).toBe(accepted ? 1 : 0);
      expect(g.machine.state).toBe(accepted ? 'title' : 'player');
    }
  });

  it('the Player screen: Enter during entering or inside the lock writes nothing and stays', async () => {
    const g = await shellBoot();
    const db = createPlayerDb(memoryStorage());
    const active: string[] = [];
    const menu = createPlayerMenu({
      db,
      confirm: (commit) => g.director.confirmPlayer(commit),
      activate: (name) => active.push(name),
      timing: { nameErrorMs: 1500 },
    });
    menu.open();
    g.until('entering');
    menu.entryKey('Enter', 'Bo', 0);
    expect(g.machine.state).toBe('entering');
    g.until('player');
    g.tick(11);
    menu.entryKey('Enter', 'Bo', 0);
    expect(g.machine.state).toBe('player');
    expect(db.all()).toEqual([]);
    expect(active).toEqual([]);
    g.tick();
    menu.entryKey('Enter', 'Bo', 0);
    expect(g.machine.state).toBe('title');
    expect(db.all()).toEqual([{ name: 'Bo', coins: 10 }]);
    expect(active).toEqual(['Bo']);
  });

  it('the Title lock refuses at tick 11 and accepts at tick 12', async () => {
    for (const [n, accepted] of [
      [11, false],
      [12, true],
    ] as const) {
      const g = await shellBoot();
      g.until('player');
      g.tick(12);
      g.director.confirmPlayer(() => undefined);
      g.tick(n);
      expect(g.director.descend()).toBe(accepted);
      expect(g.machine.state).toBe(accepted ? 'descending' : 'title');
    }
  });

  it('confirmPlayer runs commit before any title listener', async () => {
    const g = await shellBoot();
    const order: string[] = [];
    g.machine.onChange((to) => order.push(to));
    g.until('player');
    g.tick(12);
    g.director.confirmPlayer(() => order.push('commit'));
    expect(order.slice(-2)).toEqual(['commit', 'title']);
  });

  it('the commands refuse outside their states, and commit never runs', async () => {
    const g = await shellBoot();
    let commits = 0;
    g.until('entering');
    expect(g.director.confirmPlayer(() => commits++)).toBe(false);
    expect(g.director.descend()).toBe(false);
    g.until('player');
    g.tick(60);
    expect(g.director.descend()).toBe(false);
    expect(g.director.continue()).toBe(false);
    g.director.confirmPlayer(() => commits++);
    g.tick(60);
    expect(g.director.confirmPlayer(() => commits++)).toBe(false);
    expect(commits).toBe(1);
    g.director.descend();
    expect(g.director.descend()).toBe(false);
    g.until('playing');
    expect(g.director.confirmPlayer(() => commits++)).toBe(false);
    expect(g.director.descend()).toBe(false);
    expect(commits).toBe(1);
  });

  it('a press in the shell does not move the hero', async () => {
    const g = await shellBoot();
    g.until('player');
    g.sim.input.press('east');
    g.tick(30);
    g.director.confirmPlayer(() => undefined);
    g.tick(30);
    g.director.descend();
    g.tick(30);
    expect(g.sim.snapshot().tile).toEqual({ col: 1, row: 1 });
    g.until('playing');
    g.tick(30);
    expect(g.sim.snapshot().tile).toEqual({ col: 1, row: 1 }); // held through: cleared
  });

  it('a mid-run level leads to playing; the Final Win leads to title over the new run', async () => {
    const g = await shellBoot({ lastLevel: 1 });
    intoPlay(g);
    g.entersTo.length = 0;
    g.clear('east');
    expect(g.entersTo).toEqual([
      'leaving:null',
      'win:null',
      'closing:null',
      'building:null',
      'entering:playing',
      'playing:null',
    ]);
    g.entersTo.length = 0;
    g.walk('west', 2);
    g.pass();
    g.until('title');
    expect(g.entersTo).toEqual([
      'leaving:null',
      'win:null',
      'closing:null',
      'building:null',
      'entering:title',
      'title:null',
    ]);
    expect(g.director.levelIndex).toBe(0);
    expect(g.builds.map((b) => b.seed)).toEqual([42, g.builds[1]?.seed, 42]);
  });

  it('on a pinned level-4 boot, the mummy never alerts in the shell, and does once playing starts', async () => {
    // Level 4 on seed 573534594 (`?seed=573534594&level=4`): a mummy sees Pip on the start
    // tile within 600 ms of play. Found by a throwaway search over levelSeed(base, 4).
    const SEED = 573534594;
    const g = await shellBoot({
      run: { base: SEED, level: 4, seed: SEED, pinned: true, warnings: [] },
      generate: generateLevel,
      lastLevel: 4,
    });
    expect(g.sim.mummies().length).toBeGreaterThan(0);
    const alerts: MachineState[] = [];
    g.sim.on('mummyState', (e) => {
      if (e.state === 'alert') alerts.push(g.machine.state);
    });
    g.until('player');
    g.tick(600); // 10 s on the Player screen
    while (!g.director.confirmPlayer(() => undefined)) g.tick();
    g.tick(600); // 10 s on the Title
    while (!g.director.descend()) g.tick();
    g.until('playing');
    expect(alerts).toEqual([]);
    for (let i = 0; i < 120 && alerts.length === 0; i++) g.tick(); // Pip stands still
    expect(alerts).toEqual(['playing']);
  });

  it('heroInPlay is false in the shell (and an entering leading to it), true otherwise', async () => {
    const g = await shellBoot({ lastLevel: 0 });
    const seen: string[] = [];
    g.machine.onChange((to) => seen.push(`${to}:${String(g.director.heroInPlay)}`));
    intoPlay(g);
    g.walk('east', 2);
    g.pass();
    g.until('title');
    expect(seen).toEqual([
      'entering:false',
      'player:false',
      'title:false',
      'descending:false',
      'playing:true',
      'leaving:true',
      'win:true',
      'closing:true',
      'building:true',
      'entering:false',
      'title:false',
    ]);
  });

  it('onRunStart fires once per run, on entering descending', async () => {
    const g = await shellBoot({ lastLevel: 1 });
    let atStart: string | null = null;
    g.until('player');
    g.tick(12);
    g.director.confirmPlayer(() => undefined);
    expect(g.runStarts).toBe(0);
    g.machine.onChange((to) => {
      if (to === 'descending') atStart ??= `${g.runStarts}`;
    });
    g.tick(12);
    g.director.descend();
    expect(g.runStarts).toBe(1);
    g.until('playing');
    g.clear('east');
    expect(g.runStarts).toBe(1);
    g.walk('west', 2);
    g.pass();
    g.until('title');
    expect(g.runStarts).toBe(1);
    g.tick(12);
    g.director.descend();
    expect(g.runStarts).toBe(2);
    expect(atStart).not.toBeNull();
  });

  describe('?shell=off', () => {
    it('entering leads to playing on every level; the Final Win straight into the new run', async () => {
      const g = setup({ shell: false, lastLevel: 1 });
      const entersTo: string[] = [];
      g.machine.onChange((to) => {
        if (to === 'entering') entersTo.push(String(g.director.entersTo));
      });
      g.director.start();
      await g.flush();
      g.until('playing');
      g.clear('east');
      g.walk('west', 2);
      g.pass();
      g.until('playing');
      expect(entersTo).toEqual(['playing', 'playing', 'playing']);
      expect(g.runStarts).toBe(2);
      expect(g.states).not.toContain('player');
      expect(g.states).not.toContain('title');
    });
  });

  it('shell-on determinism: level 1 replays the same from its entering, whatever the time in the shell', async () => {
    // Level 1 is the real generator's level 4 (a mummy and hazards) on a fixed seed.
    const LEVEL_4 = generateLevel(4, 4242);
    const trace = async (inShellTicks: number) => {
      const g = await shellBoot({
        generate: (index) => (index === 0 ? LEVEL_A : LEVEL_4),
      });
      g.until('player');
      g.tick(12 + inShellTicks);
      g.director.confirmPlayer(() => undefined);
      g.tick(12 + inShellTicks * 2);
      g.director.descend();
      g.until('playing');
      g.walk('east', 2);
      g.pass();
      g.until('entering');
      const out: string[] = [];
      for (let i = 0; i < 900; i++) {
        const s = g.sim.snapshot();
        const ms = g.sim.mummies().map((m) => `${m.state}@${m.to.col},${m.to.row}:${m.progress}`);
        out.push(`${g.machine.state} ${s.tile.col},${s.tile.row} ${s.levelMs} ${ms.join(' ')}`);
        g.tick();
      }
      return out;
    };
    const a = await trace(0);
    const b = await trace(97);
    expect(a[0]).toMatch(/^entering /);
    expect(a.some((l) => l.startsWith('playing'))).toBe(true);
    const first = a.findIndex((l, i) => l !== b[i]);
    expect([first, b[first]]).toEqual([-1, undefined]);
    expect(b).toEqual(a);
  });
});
