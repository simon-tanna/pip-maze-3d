/**
 * Real-time walks for the `gpu` project's measurements (`bench.spec.ts`, `nfr.spec.ts`):
 * the rAF loop drives the sim and keys are held on the wall clock through
 * `__game.sim.press/release`, never `advance`. A move releases its key on its last step's
 * start (the sim's `step` event), so held-key chaining stops exactly there. Hazards ignore
 * the hero (still drawn and animated), so a wall-clock walk can't die on a timing it
 * doesn't control. Level transitions and key hit-stops are waited out and stay in the
 * recorded frames. Between levels the walk presses through each Win (Enter, once its input
 * lock is over), as a player would.
 */
import type { Page } from '@playwright/test';
import type { FrameSummary } from '../../../src/render/frame-stats';
import type { DevGameWindow, Move, Route } from './game';

export interface WalkLevel {
  index: number;
  moves: Move[];
  /** Where the walk must end (the last move's tile). */
  end: { col: number; row: number };
}

/** A route's whole walk (start → chest) as a real-time level. */
export function walkLevel(route: Route, moves: Move[]): WalkLevel {
  return { index: route.level, moves, end: route.legs.at(-1)?.tile ?? route.start };
}

export interface WalkResult extends FrameSummary {
  /** Peak triangles of any single render call (the scene pass, shadows included). */
  peakTriangles: number;
  /** Peak `renderer.info.programs.length` seen on any frame of the walk. */
  peakPrograms: number;
  /** The longest rAF gap the walk saw, where the hero was, and when (ms since navigation). */
  worstGap: { ms: number; tile: { col: number; row: number }; atMs: number };
}

interface RealtimeWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    stats: { summary(): FrameSummary; reset(): void };
    renderer: {
      render(...args: unknown[]): void;
      info: { render: { triangles: number }; programs: unknown[] | null };
    };
  };
}

/**
 * Walk `levels` in order in real time on the page's running game (booted unpaused), pressing
 * through the Win after every level but the last. The frame stats reset once the first level
 * plays and are read when the last walk ends, or, with `untilFinalWin`, once the machine
 * reaches the Final Win (the last chest's delay included).
 */
export function walkRealTime(
  page: Page,
  levels: WalkLevel[],
  opts: { untilFinalWin?: boolean } = {},
): Promise<WalkResult> {
  return page.evaluate(
    async ({ levels, untilFinalWin }) => {
      const g = (window as unknown as RealtimeWindow).__game;
      const { sim } = g;
      const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
      const until = async (ok: () => boolean, what: string, ms = 30_000) => {
        const t0 = performance.now();
        while (!ok()) {
          if (performance.now() - t0 > ms) throw new Error(`walk: timed out waiting for ${what}`);
          await frame();
        }
      };

      let peakTriangles = 0;
      let peakPrograms = 0;
      const r = g.renderer;
      const render = r.render.bind(r);
      r.render = (...args: unknown[]) => {
        render(...args);
        peakTriangles = Math.max(peakTriangles, r.info.render.triangles);
        peakPrograms = Math.max(peakPrograms, r.info.programs?.length ?? 0);
      };

      // Release the held key as the move's last step starts.
      let steps = 0;
      let target = 0;
      let held: (typeof levels)[number]['moves'][number][0] | null = null;
      sim.on('step', () => {
        steps++;
        if (held && steps >= target) {
          sim.release(held);
          held = null;
        }
      });

      const idle = () => {
        const s = sim.snapshot();
        return s.machine === 'playing' && !s.moving && !s.hitStop;
      };

      // The page's own rAF gaps, to place the worst frame (the stats only keep durations).
      let worstGap = { ms: 0, tile: sim.snapshot().tile, atMs: 0 };
      let sampling = false;
      let last = 0;
      const sample = (now: number) => {
        if (!sampling) return;
        if (last && now - last > worstGap.ms) {
          worstGap = {
            ms: Math.round((now - last) * 10) / 10,
            tile: sim.snapshot().tile,
            atMs: Math.round(now),
          };
        }
        last = now;
        requestAnimationFrame(sample);
      };

      /** Press on from the Win once its lock is over (a real keydown, as `continueWin`). */
      const continueWin = async () => {
        await until(() => {
          const s = sim.snapshot();
          return s.machine === 'win' && !s.winLocked;
        }, 'an unlocked Win');
        window.dispatchEvent(
          new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', cancelable: true }),
        );
      };

      sim.hazardsOff(true);
      let first = true;
      for (const [i, level] of levels.entries()) {
        await until(
          () => sim.snapshot().levelIndex === level.index && idle(),
          `level ${level.index} to play`,
        );
        if (first) {
          g.stats.reset();
          peakTriangles = 0;
          peakPrograms = 0;
          first = false;
          sampling = true;
          requestAnimationFrame(sample);
        }
        for (const [dir, n] of level.moves) {
          await until(idle, 'an idle hero');
          steps = 0;
          target = n;
          held = dir;
          sim.press(dir);
          await until(() => steps >= n && !sim.snapshot().moving, `${dir} ×${n}`);
        }
        const { tile } = sim.snapshot();
        if (tile.col !== level.end.col || tile.row !== level.end.row) {
          throw new Error(`walk: level ${level.index} ended on ${tile.col},${tile.row}`);
        }
        if (i < levels.length - 1) await continueWin();
      }
      if (untilFinalWin) {
        await until(() => {
          const s = sim.snapshot();
          return s.machine === 'win' && s.final;
        }, 'the Final Win');
      }
      sampling = false;
      return { ...g.stats.summary(), peakTriangles, peakPrograms, worstGap };
    },
    { levels, untilFinalWin: opts.untilFinalWin ?? false },
  );
}
