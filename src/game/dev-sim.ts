/**
 * Dev-only `window.__game.sim` (spec: Dev tooling): the handle e2e drives the game with.
 * Only ever loaded through an `import.meta.env.DEV`-guarded dynamic import, so it never
 * reaches the production bundle.
 *
 * - `snapshot()`: read-only state (hero tile, facing, machine state, level index, level
 *   time, …), plus the director's `stateSinceMs` (the sim time the machine's state began),
 *   `final` (this Win is the Final Win), `winLocked` (inside the Win's input lock) and
 *   `entersTo` (where the current `entering` leads: `player`, `title` or `playing`; null
 *   outside `entering`).
 * - `press(dir)` / `release(dir)` dispatch real `keydown` / `keyup` events on the window,
 *   so they take the same path as the keyboard (`@game/keyboard` → grid input).
 * - `pause()` stops the rAF-driven advance; `advance(ms)` runs `ceil(ms / tick)` ticks
 *   directly (bypassing the frame clamp), then one render (none with `render: false`).
 *   `resume()` undoes `pause()`. `settle()` runs updates until a hit-stop is over (e2e
 *   walks start each move with it, so a press never lands inside a key's frozen ticks).
 * - `hazardsOff(bool)`: hazards ignore the hero, live (mummies can't kill it either).
 * - `mummiesOff(bool)`: the level's mummies leave the sim, live (and across levels); back
 *   on mid-level, the live ones restart at home on the current clock.
 * - `mummies()`: each mummy's index, state, step (from/to, progress), facing and alive.
 * - `heroDeathCause()`: what made this level's latest kill (null before one).
 * - `flames()` / `spikes()` / `blades()`: each hazard's tile, phase and current state or angle; `on(type, fn)`: the sim's
 *   events, so e2e can record them tick-exact in the page.
 */
import type { Dir } from '@core/grid-input';
import type { FixedLoop } from './loop';
import type { EntersTo } from './state';
import type { BladeNow, DeathCause, FlameNow, MummyNow, Sim, SimSnapshot, SpikeNow } from './sim';

/** The key each direction's `press` sends (one per direction; arrows, as a player would). */
const DIR_CODES: Readonly<Record<Dir, string>> = {
  north: 'ArrowUp',
  east: 'ArrowRight',
  south: 'ArrowDown',
  west: 'ArrowLeft',
};

export interface DevSim {
  snapshot(): SimSnapshot & {
    paused: boolean;
    levelIndex: number;
    stateSinceMs: number;
    final: boolean;
    winLocked: boolean;
    entersTo: EntersTo | null;
  };
  press(dir: Dir): void;
  release(dir: Dir): void;
  pause(): void;
  resume(): void;
  advance(ms: number, opts?: { render?: boolean }): void;
  /** Run single (unrendered) updates until any hit-stop is over. */
  settle(): void;
  hazardsOff(off: boolean): void;
  mummiesOff(off: boolean): void;
  heroDeathCause(): DeathCause | null;
  flames(): readonly FlameNow[];
  spikes(): readonly SpikeNow[];
  blades(): readonly BladeNow[];
  mummies(): readonly MummyNow[];
  on: Sim['on'];
}

export function createDevSim(
  sim: Sim,
  loop: FixedLoop,
  game: {
    readonly levelIndex: number;
    readonly stateSinceMs: number;
    readonly final: boolean;
    readonly winLocked: boolean;
    readonly entersTo: EntersTo | null;
  },
  target: EventTarget = window,
): DevSim {
  const send = (type: 'keydown' | 'keyup', dir: Dir) => {
    target.dispatchEvent(new KeyboardEvent(type, { code: DIR_CODES[dir], cancelable: true }));
  };
  return {
    snapshot: () => ({
      ...sim.snapshot(),
      paused: loop.paused,
      levelIndex: game.levelIndex,
      stateSinceMs: game.stateSinceMs,
      final: game.final,
      winLocked: game.winLocked,
      entersTo: game.entersTo,
    }),
    press: (dir) => send('keydown', dir),
    release: (dir) => send('keyup', dir),
    pause() {
      loop.paused = true;
    },
    resume() {
      loop.paused = false;
    },
    advance: (ms, opts) => loop.step(ms, opts),
    settle() {
      while (sim.snapshot().hitStop) loop.step(0.5, { render: false });
    },
    hazardsOff(off) {
      sim.ignoreHazards = off;
    },
    mummiesOff(off) {
      sim.mummiesOff = off;
    },
    heroDeathCause: () => sim.heroDeathCause(),
    flames: () => sim.flames(),
    spikes: () => sim.spikes(),
    blades: () => sim.blades(),
    mummies: () => sim.mummies(),
    on: (type, listener) => sim.on(type, listener),
  };
}
