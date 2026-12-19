/**
 * The game's state machine (M3 spec: State machine and director):
 * `loading → building → entering → playing → leaving → win → closing → building → …`,
 * and `failed` from anywhere. The shell sits between `entering` and `playing`: the first
 * level after boot goes `entering → player → title → descending → playing`, and a new run
 * after a Final Win `entering → title → descending → playing` (dev `?shell=off` skips both).
 * After the last level's chest the Win is the Final Win, and `closing` builds a new run's
 * first level.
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
  | 'player'
  | 'title'
  | 'descending'
  | 'playing'
  | 'leaving'
  | 'win'
  | 'closing'
  | 'failed';

const NEXT: Readonly<Record<MachineState, readonly MachineState[]>> = {
  loading: ['building', 'failed'],
  building: ['entering', 'failed'],
  entering: ['player', 'title', 'playing', 'failed'],
  player: ['title', 'failed'],
  title: ['descending', 'failed'],
  descending: ['playing', 'failed'],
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

/** Where an `entering` leads (the director's `entersTo`). */
export type EntersTo = 'player' | 'title' | 'playing';

const SHELL: ReadonlySet<MachineState> = new Set<MachineState>(['player', 'title', 'descending']);
const WIN: ReadonlySet<MachineState> = new Set<MachineState>(['win', 'closing']);

/** The shell's states before play: `player`, `title` and `descending` (the crane). */
export function inShell(state: MachineState): boolean {
  return SHELL.has(state);
}

/** The Win (ordinary or Final): `win`, and `closing` as the iris closes over it. */
export function inWin(state: MachineState): boolean {
  return WIN.has(state);
}

/** The state `state` stands for: where an `entering` leads (null if undecided), else itself. */
function leadsTo(state: MachineState, entersTo: EntersTo | null): MachineState | null {
  return state === 'entering' ? entersTo : state;
}

/**
 * The HUD shows in play only: `playing`, `leaving`, and an `entering` that leads to
 * `playing`. Every other state (the shell's, the Win's, loading, building, failed) hides it.
 */
export function hudVisible(state: MachineState, entersTo: EntersTo | null): boolean {
  const s = leadsTo(state, entersTo);
  return s === 'playing' || s === 'leaving';
}

/**
 * The hero is out of play in the shell (`inShell`, and an `entering` that leads to it):
 * mummies see no hero there (`SimOptions.heroInPlay`).
 */
export function heroInPlay(state: MachineState, entersTo: EntersTo | null): boolean {
  const s = leadsTo(state, entersTo);
  return s !== null && !inShell(s);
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
  /**
   * The shell's screens (default true): the first level after boot leads to `player`, a new
   * run after the Final Win to `title`. False (dev `?shell=off`): every `entering` leads to
   * `playing`.
   */
  shell?: boolean;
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
   * A run began: fires once per run, on entering `descending` (the crane into play), or,
   * under `?shell=off`, when the run's first level enters `playing`.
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
  /**
   * `player → title`, after the Player lock: runs `commit()` first (the Player screen writes
   * and activates the player), then goes to `title`, so every `title` listener sees it.
   * False (and `commit` never runs) in any other state and inside the lock.
   */
  confirmPlayer(commit: () => void): boolean;
  /** `title → descending` (the crane), after the Title lock. False otherwise. */
  descend(): boolean;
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
  /**
   * Where the current `entering` leads, decided at `building → entering` (before any
   * listener runs). Null outside `entering`.
   */
  readonly entersTo: EntersTo | null;
  /** False in the shell: the hero isn't in play (`heroInPlay(state, entersTo)`). */
  readonly heroInPlay: boolean;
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
  /** The next `descending` or `playing` is a run's first: `onRunStart` fires there. */
  let runStarting = true;
  const shell = opts.shell ?? true;
  /** The next level built leads to this screen (`player` after boot, `title` after a Final Win). */
  let nextScreen: EntersTo = 'player';
  let entersTo: EntersTo | null = null;

  const now = () => sim.timeAt(0);
  const irisMs = () => (opts.reducedMotion() ? 0 : TRANSITION_TIMING.irisMs);
  const elapsed = (ms: number, from = stateSinceMs) => now() + EPSILON >= from + ms;

  /** `entersTo` while in `entering`, else null. */
  const currentEntersTo = () => (machine.state === 'entering' ? entersTo : null);
  const winLocked = () => {
    if (machine.state !== 'win') return false;
    const timing = opts.shellTiming();
    return !elapsed(final ? timing.finalLockMs : timing.winLockMs);
  };

  machine.onChange((to) => {
    stateSinceMs = now();
    if (to !== 'entering') entersTo = null;
    if (to === 'win') final = levelIndex >= lastLevel;
  });

  /** Refused inside `ms` of the current state's start. */
  const unlocked = (state: MachineState, ms: number) => machine.state === state && elapsed(ms);
  const runStarted = () => {
    if (!runStarting) return;
    runStarting = false;
    opts.onRunStart?.();
  };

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
    nextScreen = 'title';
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
      return final && inWin(machine.state);
    },
    get winLocked() {
      return winLocked();
    },
    get entersTo() {
      return currentEntersTo();
    },
    get heroInPlay() {
      return heroInPlay(machine.state, currentEntersTo());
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
    confirmPlayer(commit) {
      if (!unlocked('player', opts.shellTiming().playerLockMs)) return false;
      commit();
      sim.input.clear();
      machine.go('title');
      return true;
    },
    descend() {
      if (!unlocked('title', opts.shellTiming().titleLockMs)) return false;
      sim.input.clear();
      machine.go('descending');
      runStarted();
      return true;
    },
    update() {
      sim.update();
      switch (machine.state) {
        case 'building':
          if (!ready) break;
          // Decided before the transition, so every `entering` listener reads it.
          entersTo = shell && runStarting ? nextScreen : 'playing';
          machine.go('entering'); // the sim starts the hazard clock
          transition.open(sim.heroPosition(0), irisMs());
          break;
        case 'entering': {
          if (!elapsed(irisMs())) break;
          sim.input.clear(); // nothing pressed or held through the iris walks on arrival
          const to = entersTo ?? 'playing';
          machine.go(to);
          if (to === 'playing') runStarted();
          break;
        }
        case 'descending':
          if (!elapsed(opts.reducedMotion() ? 0 : opts.shellTiming().craneMs)) break;
          sim.input.clear();
          machine.go('playing');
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
