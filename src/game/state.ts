/**
 * The game's state machine (M3 spec: State machine and director):
 * `loading → building → entering → playing → leaving → win → closing → building → …`,
 * and `failed` from anywhere. After the last level's chest the Win is the Final Win, and
 * `closing` builds a new run's first level.
 *
 * `createGameState` is the bare machine (legal transitions + change listeners).
 * `createDirector` drives it on the fixed loop's ticks: it builds levels, times the chest
 * delay, the Win's input lock and the iris on simulation ms, locks and clears input, and
 * starts new runs.
 *
 * Layering: `src/game` imports nothing from `render`, `ui` or three.js. The director
 * depends on the interfaces declared here (`ChamberView`, `Transition`, `CameraRig`);
 * `main.ts` wires the implementations.
 */
import { generateLevel } from '@core/generator';
import type { GeneratedLevel, Level, MummyTrap } from '@core/generator';
import type { WorldXZ } from '@core/grid';
import { levelBlades } from '@core/blade';
import { levelFlames, levelSpikes } from '@core/hazards';
import { LEVEL_COUNT, restartRun, seedForLevel } from '@core/run-seed';
import type { RunStart } from '@core/run-seed';
import type { Sim } from './sim';

export type MachineState =
  | 'loading'
  | 'building'
  | 'entering'
  | 'playing'
  | 'leaving'
  | 'win'
  | 'closing'
  | 'failed';

const NEXT: Readonly<Record<MachineState, readonly MachineState[]>> = {
  loading: ['building', 'failed'],
  building: ['entering', 'failed'],
  entering: ['playing', 'failed'],
  playing: ['leaving', 'failed'],
  leaving: ['win', 'failed'],
  win: ['closing', 'failed'],
  closing: ['building', 'failed'],
  failed: [],
};

export interface GameState {
  readonly state: MachineState;
  /** Take a transition; throws on one the machine doesn't have. */
  go(next: MachineState): void;
  onChange(listener: (to: MachineState, from: MachineState) => void): void;
}

export function createGameState(): GameState {
  let state: MachineState = 'loading';
  const listeners: ((to: MachineState, from: MachineState) => void)[] = [];
  return {
    get state() {
      return state;
    },
    go(next) {
      if (!NEXT[state].includes(next)) throw new Error(`no transition ${state} → ${next}`);
      const from = state;
      state = next;
      for (const l of listeners) l(next, from);
    },
    onChange(listener) {
      listeners.push(listener);
    },
  };
}

/** Transition timings, simulation ms (spec: State machine; HUD and overlays → Iris). */
export const TRANSITION_TIMING = {
  /** From the chest opening to the iris starting to close. */
  chestDelayMs: 350,
  /** Iris close (cubic-in) and open (cubic-out). 0 under reduced motion: an instant cut. */
  irisMs: 420,
} as const;

/** A level to build: its index in the run, its seed, and the generated level. */
export interface LevelBuild {
  index: number;
  seed: number;
  level: Level;
}

/** Everything per-level the player sees (chamber, pickups, HUD panels, shadow fit, …). */
export interface ChamberView {
  /** Tear down the last level's views and build this one's, behind full INK. */
  build(build: LevelBuild): void;
  /** Compile every program once, after the first build (`renderer.compileAsync`). */
  precompile(): Promise<void>;
}

/** The iris. `ms` is 0 for an instant cut. */
export interface Transition {
  /** Close to full INK on `at`'s on-screen position. */
  close(at: WorldXZ, ms: number): void;
  /** Open from full INK on `at`'s on-screen position. */
  open(at: WorldXZ, ms: number): void;
}

export interface CameraRig {
  resetLag(): void;
}

/**
 * The shell's timings, sim ms (spec: State machine and director → Timing), from
 * `look.shell`. Taken in ticket 07, read from ticket 08 on.
 */
export interface ShellTiming {
  /** `descending`: the crane into play. */
  craneMs: number;
  /** Keys refused for this long after entering `player`. */
  playerLockMs: number;
  /** Keys refused for this long after entering `title`. */
  titleLockMs: number;
  /** Keys refused for this long after entering an ordinary `win`. */
  winLockMs: number;
  /** Keys refused for this long after entering the Final Win. */
  finalLockMs: number;
}

export interface DirectorOptions {
  machine: GameState;
  sim: Sim;
  view: ChamberView;
  transition: Transition;
  cameraRig: CameraRig;
  run: RunStart;
  /** Fresh base seeds for unpinned restarts. */
  drawSeed(): number;
  reducedMotion(): boolean;
  /** The shell's timings (`look.shell`), read live so the dev panel's edits apply. */
  shellTiming(): ShellTiming;
  /** Level generation (default `generateLevel`). */
  generate?(index: number, seed: number): Level | GeneratedLevel;
  /**
   * Dev and tests (the default): a level whose wall spikes the generator dropped
   * (`wallSpikesDropped`) fails the build. Production (`false`): it warns and plays on.
   */
  dev?: boolean;
  /** Where the production warning goes (default `console.warn`). */
  warn?(message: string): void;
  /** Index of the last level (default `LEVEL_COUNT - 1`); its chest ends the run. */
  lastLevel?: number;
  /** A Final Win began a new run with a new base (unpinned: a fresh base seed). */
  onRun?(run: RunStart): void;
  /**
   * A run began: fires once per run, when its first level enters `playing` (from ticket
   * 09, on entering `descending` when the shell leads into play).
   */
  onRunStart?(): void;
  /** A load, build or compile error put the machine in `failed`. */
  onError?(error: unknown): void;
}

export interface Director {
  /** `loading → building` the run's first level. */
  start(): void;
  /** One fixed tick: the simulation, then the machine's timers. */
  update(): void;
  /**
   * `win → closing`: the iris closes on the chest. False (and nothing happens) in any other
   * state and inside the Win's input lock.
   */
  continue(): boolean;
  /** Go `failed` (once) and report `error`. */
  fail(error: unknown): void;
  readonly levelIndex: number;
  /**
   * The sim time the current state began (0 in `loading`). Stamped by the director's own
   * `onChange` listener, registered when it's created: listeners added after it (all of
   * `main.ts`'s) read the new state's stamp. Every timed phase is measured from it.
   */
  readonly stateSinceMs: number;
  readonly run: RunStart;
  /** The level being played. */
  readonly level: Level | null;
  /** In `win` and `closing`: this is the Final Win (the last level's). False elsewhere. */
  readonly final: boolean;
  /** In `win`, inside its input lock (`winLockMs`, or `finalLockMs` on the Final Win). */
  readonly winLocked: boolean;
}

/** Float slack for "at or after" checks on tick-derived times. */
const EPSILON = 1e-6;

export function createDirector(opts: DirectorOptions): Director {
  const { machine, sim, view, transition, cameraRig } = opts;
  const generate = opts.generate ?? generateLevel;
  const lastLevel = opts.lastLevel ?? LEVEL_COUNT - 1;
  const dev = opts.dev ?? true;
  const warn = opts.warn ?? ((message: string) => console.warn(message));
  let run = opts.run;
  let levelIndex = run.level;
  let level: Level | null = null;
  let precompiled = false;
  /** Building waits for this (the first build's compile; later builds take one tick). */
  let ready = false;
  /** When the current state began, sim ms. */
  let stateSinceMs = 0;
  let chestAt: WorldXZ = { x: 0, z: 0 };
  /** The current Win is the Final Win (set on entering `win`). */
  let final = false;
  /** The next `playing` is a run's first: `onRunStart` fires there. */
  let runStarting = true;

  const now = () => sim.timeAt(0);
  const irisMs = () => (opts.reducedMotion() ? 0 : TRANSITION_TIMING.irisMs);
  const elapsed = (ms: number, from = stateSinceMs) => now() + EPSILON >= from + ms;

  const inWin = () => machine.state === 'win' || machine.state === 'closing';
  const winLocked = () => {
    if (machine.state !== 'win') return false;
    const timing = opts.shellTiming();
    return !elapsed(final ? timing.finalLockMs : timing.winLockMs);
  };

  machine.onChange((to) => {
    stateSinceMs = now();
    if (to === 'win') final = levelIndex >= lastLevel;
  });

  const fail = (error: unknown) => {
    if (machine.state === 'failed') return;
    machine.go('failed');
    opts.onError?.(error);
  };

  const build = (index: number) => {
    machine.go('building');
    levelIndex = index;
    ready = false;
    try {
      const seed = seedForLevel(run, index);
      const generated = generate(index, seed);
      if ('wallSpikesDropped' in generated && generated.wallSpikesDropped) {
        const message = `level ${index} seed ${seed}: the wall spike pass made the level unfair, so its wall spikes were dropped`;
        if (dev) throw new Error(message);
        warn(message);
      }
      level = generated;
      sim.load({
        ...level,
        flames: levelFlames(level.traps, seed),
        spikes: levelSpikes(level.traps, seed),
        blades: levelBlades(level.traps, seed),
        mummies: level.traps.filter((t): t is MummyTrap => t.type === 'mummy'),
      });
      view.build({ index, seed, level });
      cameraRig.resetLag();
    } catch (error) {
      fail(error);
      return;
    }
    if (precompiled) {
      ready = true;
      return;
    }
    precompiled = true;
    view.precompile().then(
      () => {
        ready = true;
      },
      (error: unknown) => fail(error),
    );
  };

  /** After the Final Win: a new run (a fresh base unless pinned), from its first level. */
  const newRun = () => {
    const next = restartRun(run, opts.drawSeed);
    if (next !== run) {
      run = next;
      opts.onRun?.(run);
    }
    runStarting = true;
    build(run.level);
  };

  sim.on('chestOpened', (e) => {
    if (machine.state !== 'playing') return;
    sim.input.clear();
    machine.go('leaving');
    chestAt = e.world;
  });

  return {
    get levelIndex() {
      return levelIndex;
    },
    get stateSinceMs() {
      return stateSinceMs;
    },
    get run() {
      return run;
    },
    get level() {
      return level;
    },
    get final() {
      return final && inWin();
    },
    get winLocked() {
      return winLocked();
    },
    start() {
      build(run.level);
    },
    fail,
    continue() {
      if (machine.state !== 'win' || winLocked()) return false;
      sim.input.clear();
      machine.go('closing');
      transition.close(chestAt, irisMs());
      return true;
    },
    update() {
      sim.update();
      switch (machine.state) {
        case 'building':
          if (!ready) break;
          machine.go('entering'); // the sim starts the hazard clock
          transition.open(sim.heroPosition(0), irisMs());
          break;
        case 'entering':
          if (!elapsed(irisMs())) break;
          sim.input.clear(); // nothing pressed or held through the iris walks on arrival
          machine.go('playing');
          if (runStarting) {
            runStarting = false;
            opts.onRunStart?.();
          }
          break;
        case 'leaving':
          if (elapsed(TRANSITION_TIMING.chestDelayMs)) machine.go('win');
          break;
        case 'closing':
          if (!elapsed(irisMs())) break;
          if (final) newRun();
          else build(levelIndex + 1);
          break;
        default:
          break;
      }
    },
  };
}
