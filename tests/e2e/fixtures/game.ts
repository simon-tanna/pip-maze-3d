/**
 * The shared e2e fixture: `test` with a `game` driver over the dev-only `window.__game.sim`.
 *
 *   import { expect, test } from './fixtures/game';
 *   test('…', async ({ game }) => {
 *     await game.boot(LEVEL_0);        // pinned seed, waits for data-ready, then pauses
 *     await game.walk(routeMoves(LEVEL_0, 'key'));
 *     expect((await game.snapshot()).tile).toEqual(LEVEL_0.legs[1].tile);
 *   });
 *
 * `boot` passes the dev-only `?shell=off` (`withShellOff`) unless `{ shell: true }`, so a
 * spec boots straight into play, past the Player and Title screens (from ticket 09).
 * `boot` pauses the rAF-driven advance, so the simulation only moves when a spec calls
 * `advance` / `walk` / `continueWin`: every run of a spec sees the same ticks. Every chest
 * leads to a Win, which waits for a key: `continueWin()` presses through it. Read anything else off
 * `game.page` with `page.evaluate(() => window.__game…)`.
 */
import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Dir } from '../../../src/core/grid-input';
import type { DevSim } from '../../../src/game/dev-sim';
import { walkOps, withShellOff } from './routes';
import type { Move, Route, WalkOp } from './routes';

export { expect };
export * from './routes';

export type SimSnapshot = ReturnType<DevSim['snapshot']>;

/** `window.__game` as the fixture uses it. Specs may widen it for what they read. */
export interface DevGameWindow {
  __game: {
    sim: DevSim;
    camera: { position: { x: number; y: number; z: number } };
  };
}

export interface GameDriver {
  readonly page: Page;
  /**
   * Load `route.query` (or a raw query string), wait for data-ready, then pause the sim.
   * Adds `?shell=off` unless `shell: true` (the boot then lands on the shell).
   */
  boot(route?: Route | string, opts?: { paused?: boolean; shell?: boolean }): Promise<void>;
  snapshot(): Promise<SimSnapshot>;
  press(dir: Dir): Promise<void>;
  release(dir: Dir): Promise<void>;
  /** Press, advance one tick, release: a tap. */
  tap(dir: Dir): Promise<void>;
  /** Run `ceil(ms / tick)` simulation ticks, then one render. */
  advance(ms: number): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  hazardsOff(off: boolean): Promise<void>;
  /**
   * Walk press sequences exactly (see `walkOps`), in one round trip. Ends idle, and past
   * any hit-stop a key pickup started.
   * `frames: 'last'` renders only after the final step (same ticks; for long journeys,
   * where each SwiftShader frame can cost a second under load).
   */
  walk(moves: readonly Move[], opts?: { frames?: 'every' | 'last' }): Promise<SimSnapshot>;
  /**
   * Press on from a Win: wait for `win` with its input lock over (`winLocked` false), then
   * press Enter (a real keydown), which takes the machine to `closing`. Paused (the default),
   * it advances tick by tick, unrendered, so the press lands on the first unlocked tick;
   * running, it waits on animation frames. Call it from `leaving` or `win`.
   */
  continueWin(): Promise<SimSnapshot>;
  /** The camera's world position. */
  camera(): Promise<{ x: number; y: number; z: number }>;
}

/** Ticks `continueWin` will advance before giving up (60 s of sim time). */
const WIN_TICK_LIMIT = 3600;

/** The data-ready wait: DPR-3 boots under 4 parallel SwiftShader workers can need it. */
export const BOOT_TIMEOUT = 20_000;

function createDriver(page: Page): GameDriver {
  /** Run a list of `__game.sim` calls in one round trip; returns the final snapshot. */
  const run = (calls: [method: string, arg?: unknown, opts?: unknown][]) =>
    page.evaluate((list) => {
      const s = (window as unknown as DevGameWindow).__game.sim as unknown as Record<
        string,
        (arg?: unknown, opts?: unknown) => unknown
      >;
      for (const [method, arg, opts] of list) s[method]?.(arg, opts);
      return (s as unknown as DevSim).snapshot();
    }, calls);

  return {
    page,
    async boot(route, { paused = true, shell = false } = {}) {
      const query = typeof route === 'string' ? route : (route?.query ?? '');
      await page.goto(`/${shell ? query : withShellOff(query)}`);
      await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', {
        timeout: BOOT_TIMEOUT,
      });
      await page.waitForFunction(
        () => 'sim' in ((window as unknown as DevGameWindow).__game ?? {}),
      );
      if (paused) await run([['pause']]);
    },
    snapshot: () => run([]),
    press: async (dir) => void (await run([['press', dir]])),
    release: async (dir) => void (await run([['release', dir]])),
    tap: async (dir) =>
      void (await run([
        ['press', dir],
        ['advance', 1],
        ['release', dir],
      ])),
    advance: async (ms) => void (await run([['advance', ms]])),
    pause: async () => void (await run([['pause']])),
    resume: async () => void (await run([['resume']])),
    hazardsOff: async (off) => void (await run([['hazardsOff', off]])),
    walk: (moves, { frames = 'every' } = {}) => {
      const ops = walkOps(moves);
      const last = ops.length - 1;
      return run([
        ...ops.map((op: WalkOp, i): [string, unknown?, unknown?] =>
          op.op === 'advance'
            ? ['advance', op.ms, { render: frames === 'every' || i === last }]
            : op.op === 'settle'
              ? ['settle']
              : [op.op, op.dir],
        ),
        // A walk that ends on a key ends after its hit-stop: what follows runs on live ticks.
        ['settle'],
      ]);
    },
    async continueWin() {
      const ready = await page.evaluate((limit) => {
        const s = (window as unknown as DevGameWindow).__game.sim;
        const waiting = () => {
          const snap = s.snapshot();
          return snap.machine !== 'win' || snap.winLocked;
        };
        if (!s.snapshot().paused) return false;
        for (let i = 0; waiting(); i++) {
          if (i >= limit) throw new Error(`continueWin: no unlocked Win in ${limit} ticks`);
          s.advance(1, { render: false }); // one tick
        }
        return true;
      }, WIN_TICK_LIMIT);
      if (!ready) {
        await page.waitForFunction(() => {
          const snap = (window as unknown as DevGameWindow).__game.sim.snapshot();
          return snap.machine === 'win' && !snap.winLocked;
        });
      }
      return page.evaluate(() => {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', cancelable: true }),
        );
        return (window as unknown as DevGameWindow).__game.sim.snapshot();
      });
    },
    camera: () =>
      page.evaluate(() => {
        const { x, y, z } = (window as unknown as DevGameWindow).__game.camera.position;
        return { x, y, z };
      }),
  };
}

export const test = base.extend<{ game: GameDriver }>({
  game: async ({ page }, use) => {
    await use(createDriver(page));
  },
});
