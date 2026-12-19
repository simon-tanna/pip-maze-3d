/**
 * M1 ticket 06, M3 ticket 08: the chest with the key, the Win, the iris, the next level, and
 * the Final Win's new run.
 *
 * SwiftShader frames get slow (~1 s) once a level has been walked, so these specs never
 * render per tick for long: `untilState` advances in chunks, and a recorder installed in
 * the page logs every machine transition (with sim time and the hero's tile) and every
 * iris state as they happen, tick-exact, whatever the chunk size. Walks onto a chest
 * render only their last step (`frames: 'last'`: same ticks, a fraction of the frames),
 * and the full-run journeys are `test.slow()`: under a loaded machine they outgrew 60 s.
 *
 * The run is longer than a spec can walk, so M1's short end-card, unpinned-restart and
 * memory journeys, now Final Win journeys, keep their 0 → 1 runs with the dev-only `?last=1`
 * (`withLast`); the Final Win after a pinned level 4 is `final-win.spec.ts`.
 */
import type { Page } from '@playwright/test';
import {
  BOOT_TIMEOUT,
  chestLeg,
  expect,
  LEVEL_0,
  LEVEL_1,
  routeMoves,
  test,
  withLast,
  withShellOff,
} from './fixtures/game';
import type { DevGameWindow, GameDriver, Move, Route, SimSnapshot } from './fixtures/game';
import { CHAMBER_KIT } from '../../src/render/chamber-kit';

const TICK = 1000 / 60;
const CHEST_DELAY_MS = 350; // TRANSITION_TIMING.chestDelayMs
const IRIS_MS = 420; // TRANSITION_TIMING.irisMs

type State = SimSnapshot['machine'];

interface Entry {
  to: State;
  simMs: number;
  tile: SimSnapshot['tile'];
}

interface Recorder {
  log: Entry[];
  iris: { state: string; at: number }[];
  /** Press `dir` once, on entering a state. */
  during: Partial<Record<State, SimSnapshot['facing']>>;
}

interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    machine: { state: State; onChange(l: (to: State) => void): void };
    renderer: {
      info: {
        programs: { cacheKey: string }[] | null;
        memory: { geometries: number; textures: number };
      };
    };
    run: { base: number; level: number; seed: number; pinned: boolean };
    level: { exitCol: number; exitRow: number } | null;
  };
  __e2e?: Recorder;
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

/** Install the recorder (once per page) and clear it. */
async function record(page: Page, during: Recorder['during'] = {}) {
  await page.evaluate((during) => {
    const w = window as unknown as Win;
    const g = w.__game;
    if (!w.__e2e) {
      const rec: Recorder = { log: [], iris: [], during: {} };
      w.__e2e = rec;
      g.machine.onChange((to) => {
        const s = g.sim.snapshot();
        rec.log.push({ to, simMs: s.simMs, tile: s.tile });
        const dir = rec.during[to];
        if (dir) {
          rec.during = Object.fromEntries(Object.entries(rec.during).filter(([k]) => k !== to));
          g.sim.press(dir);
        }
      });
      const iris = document.querySelector<HTMLElement>('.iris');
      iris?.addEventListener('iris', (e) => {
        rec.iris.push((e as CustomEvent<{ state: string; at: number }>).detail);
      });
    }
    w.__e2e.log = [];
    w.__e2e.iris = [];
    w.__e2e.during = during;
  }, during);
}

const recorded = (page: Page) =>
  page.evaluate(() => {
    const { log, iris } = (window as unknown as Win).__e2e as Recorder;
    return { log, iris };
  });

/** Advance in `chunk` ms steps (one render each) until the machine is in `state`. */
async function untilState(game: GameDriver, state: State, { limit = 4000, chunk = 200 } = {}) {
  for (let ms = 0; ms <= limit; ms += chunk) {
    const s = await game.snapshot();
    if (s.machine === state) return s;
    await game.advance(chunk);
  }
  throw new Error(`never reached ${state}`);
}

/** Walk a whole route onto its chest (hazards off: they aren't lethal until 07/08). */
async function finish(game: GameDriver, route: Route) {
  await game.hazardsOff(true);
  const s = await game.walk(routeMoves(route), { frames: 'last' });
  expect(s).toMatchObject({ tile: chestLeg(route).tile, machine: 'leaving' });
  return s;
}

const programKeys = (page: Page) =>
  page.evaluate(() =>
    ((window as unknown as Win).__game.renderer.info.programs ?? []).map((p) => p.cacheKey).sort(),
  );

const memory = (page: Page) =>
  page.evaluate(() => {
    const { geometries, textures } = (window as unknown as Win).__game.renderer.info.memory;
    return { geometries, textures };
  });

const CODES = { south: 'ArrowDown', north: 'ArrowUp', east: 'ArrowRight', west: 'ArrowLeft' };

test('the chest with the key: leaving → win → closing → building → entering, on time, and level 1 plays', async ({
  game,
}) => {
  await game.boot(LEVEL_0);
  await record(game.page);
  await finish(game, LEVEL_0);
  await untilState(game, 'win');
  await game.advance(1000); // the Win waits for a key, the iris open
  expect((await recorded(game.page)).iris.map((i) => i.state)).not.toContain('closing');
  await game.continueWin();
  await untilState(game, 'playing');
  const { log, iris } = await recorded(game.page);
  expect(log.map((e) => e.to)).toEqual([
    'leaving',
    'win',
    'closing',
    'building',
    'entering',
    'playing',
  ]);
  const at = (to: State) => log.find((e) => e.to === to)?.simMs ?? NaN;
  // The Win comes 350 ms after the chest opens; the iris closes on a key, over 420 ms.
  expect(at('win') - at('leaving')).toBeGreaterThanOrEqual(CHEST_DELAY_MS - 1e-6);
  expect(at('win') - at('leaving')).toBeLessThan(CHEST_DELAY_MS + TICK);
  const [closing, opening] = [iris.find((i) => i.state === 'closing'), iris.at(-1)];
  // (`closed` only shows if a frame renders between the close ending and `entering`.)
  expect(iris.map((i) => i.state).filter((s) => s !== 'closed')).toEqual([
    'closing',
    'opening',
    'open',
  ]);
  expect(closing?.at).toBe(at('closing'));
  expect(at('building') - (closing?.at ?? NaN)).toBeGreaterThanOrEqual(IRIS_MS - 1e-6);
  expect(at('building') - (closing?.at ?? NaN)).toBeLessThan(IRIS_MS + TICK);
  // It opens on the hero over 420 ms; input unlocks when it completes.
  expect(opening?.at).toBe(at('entering'));
  expect(at('playing') - at('entering')).toBeGreaterThanOrEqual(IRIS_MS - 1e-6);
  expect(at('playing') - at('entering')).toBeLessThan(IRIS_MS + TICK);

  const s = await game.snapshot();
  expect(s).toMatchObject({ levelIndex: 1, machine: 'playing', tile: LEVEL_1.start, keys: 0 });
  await expect(game.page.locator('[data-hud="chamber"]')).toHaveText('CHAMBER 2');
  // Level 1 is the run's own level 1: the shared fixture's route reaches its chest.
  await finish(game, LEVEL_1);
});

test('presses during leaving, the Win, closing, building and entering never move the hero; a held one doesn’t walk on arrival', async ({
  game,
}) => {
  await game.boot(LEVEL_0);
  // Level 0's chest has floor north of it; level 1's start opens south. The Win's press
  // lands inside its lock (refused); closing's is consumed and dropped.
  await record(game.page, {
    leaving: 'north',
    win: 'east',
    closing: 'west',
    building: 'south',
    entering: 'south',
  });
  await finish(game, LEVEL_0);
  await untilState(game, 'win', { chunk: 100 });
  expect((await game.snapshot()).machine).toBe('win'); // the refused press used nothing up
  await game.continueWin();
  await untilState(game, 'playing', { chunk: 100 });
  const { log } = await recorded(game.page);
  expect(log.map((e) => [e.to, e.tile])).toEqual([
    ['leaving', chestLeg(LEVEL_0).tile],
    ['win', chestLeg(LEVEL_0).tile],
    ['closing', chestLeg(LEVEL_0).tile],
    ['building', chestLeg(LEVEL_0).tile],
    ['entering', LEVEL_1.start],
    ['playing', LEVEL_1.start],
  ]);
  // South and north are still held: nothing walks once input unlocks.
  await game.advance(500);
  expect(await game.snapshot()).toMatchObject({ tile: LEVEL_1.start, moving: false });
  // A fresh press does.
  for (const dir of ['south', 'north', 'east', 'west'] as const) await game.release(dir);
  await game.tap('south');
  expect((await game.snapshot()).moving).toBe(true);
});

/** Walk `route` onto its chest, keeping the last direction held; returns that direction. */
async function finishHolding(game: GameDriver, route: Route) {
  await game.hazardsOff(true);
  const moves = routeMoves(route);
  const [dir, n] = moves.at(-1) as Move;
  await game.walk([...moves.slice(0, -1), ...(n > 1 ? [[dir, n - 1] as const] : [])], {
    frames: 'last',
  });
  await game.press(dir);
  await game.advance(150);
  expect((await game.snapshot()).machine).toBe('leaving');
  return dir;
}

test('under ?last=1, level 1’s chest is the Final Win; a fresh key rebuilds the pinned level as a new run, twice', async ({
  game,
}) => {
  test.slow(); // two full level-1 runs
  await game.boot(withLast(LEVEL_1, 1));
  const { page } = game;
  const screen = page.locator('[data-screen="win"]');
  for (let round = 1; round <= 2; round++) {
    const dir = await finishHolding(game, LEVEL_1);
    await untilState(game, 'win');
    await game.advance(1000); // past the Final Win's lock
    // The run's coin count: level 1's coin, every round.
    expect(await game.snapshot()).toMatchObject({
      levelIndex: 1,
      final: true,
      winLocked: false,
      coins: 1,
    });
    await expect(screen).toBeVisible();

    // The arrow held from the last step (and its auto-repeats) never continues.
    await page.evaluate((code) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, repeat: true, cancelable: true }));
    }, CODES[dir]);
    await game.advance(300);
    expect((await game.snapshot()).machine).toBe('win');
    await game.release(dir);

    // A fresh press closes the iris and rebuilds the pinned level with the same seed. The
    // Win takes the key: it never walks.
    await game.press('south');
    expect((await game.snapshot()).machine).toBe('closing');
    await expect(screen).toBeHidden();
    await untilState(game, 'playing');
    expect(await game.snapshot()).toMatchObject({
      levelIndex: 1,
      tile: LEVEL_1.start,
      keys: 0,
      coins: 0, // a new run's count
    });
    // The HUD shows the dev guest's balance (ticket 09): one coin a round, carried.
    await expect(page.locator('[data-hud="coin-count"]')).toHaveText(String(round));
    const run = await page.evaluate(() => (window as unknown as Win).__game.run);
    expect(run).toMatchObject({ pinned: true, level: 1, seed: LEVEL_1.seed });
    await game.advance(300);
    expect(await game.snapshot()).toMatchObject({ tile: LEVEL_1.start, moving: false });
    await game.release('south');
  }
});

test('unpinned, under ?last=1: the Final Win’s new run logs a fresh base seed; level 1’s seed is stable within a run', async ({
  game,
}) => {
  test.slow(); // levels 0 and 1, then a new run
  const { page } = game;
  // The run's base-seed draws: 42 (so the shared routes apply), then 7 for the new run.
  await page.addInitScript(() => {
    const queue = [42, 7];
    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (<T extends ArrayBufferView | null>(array: T): T => {
      if (array instanceof Uint32Array && array.length === 1 && queue.length > 0) {
        array[0] = queue.shift() ?? 0;
        return array;
      }
      return original(array as never) as T;
    }) as typeof crypto.getRandomValues;
  });
  const logs: string[] = [];
  page.on('console', (m) => {
    if (m.text().startsWith('[run]')) logs.push(m.text());
  });
  await game.boot(withLast('', 1));
  await expect.poll(() => logs).toEqual(['[run] base seed 42; level 0, seed 42']);
  await finish(game, LEVEL_0);
  await game.continueWin();
  await untilState(game, 'playing');
  const level1 = await page.evaluate(() => (window as unknown as Win).__game.level);
  expect(level1).toEqual(
    expect.objectContaining({
      exitCol: chestLeg(LEVEL_1).tile.col,
      exitRow: chestLeg(LEVEL_1).tile.row,
    }),
  );
  await finish(game, LEVEL_1);
  await game.continueWin();
  await untilState(game, 'playing');
  await expect
    .poll(() => logs)
    .toEqual(['[run] base seed 42; level 0, seed 42', '[run] base seed 7; level 0, seed 7']);
  expect(await game.snapshot()).toMatchObject({ levelIndex: 0, machine: 'playing' });
  expect(await page.evaluate(() => (window as unknown as Win).__game.run)).toMatchObject({
    base: 7,
    seed: 7,
    pinned: false,
  });
});

test('no program compiles in a transition or the first 10 frames of entering; the set is unchanged', async ({
  game,
}) => {
  const { page } = game;
  await game.boot(LEVEL_0);
  await game.advance(100);
  const before = await programKeys(page);
  expect(before.length).toBeGreaterThan(0);
  await finish(game, LEVEL_0);
  await game.advance(CHEST_DELAY_MS); // the Win; the iris stays open
  expect((await game.snapshot()).machine).toBe('win');
  expect(await programKeys(page)).toEqual(before);
  await game.continueWin(); // the iris starts closing
  expect(await programKeys(page)).toEqual(before);
  await game.advance(IRIS_MS - TICK);
  const s = await untilState(game, 'entering', { chunk: TICK });
  expect(s.levelIndex).toBe(1);
  const counts = await page.evaluate(() => {
    const g = (window as unknown as Win).__game;
    return Array.from({ length: 10 }, () => {
      g.sim.advance(1);
      return [g.sim.snapshot().machine, g.renderer.info.programs?.length ?? 0] as const;
    });
  });
  expect(counts).toEqual(Array.from({ length: 10 }, () => ['entering', before.length]));
  await untilState(game, 'playing');
  expect(await programKeys(page)).toEqual(before);
});

test('under ?last=1, geometries and textures return to the level-0 baseline after 0 → 1 → Final Win → 0', async ({
  game,
}) => {
  test.slow(); // levels 0 and 1, then a new run
  await game.boot(withLast(LEVEL_0, 1));
  await game.advance(100);
  const baseline = await memory(game.page);
  await finish(game, LEVEL_0);
  await game.continueWin();
  await untilState(game, 'playing');
  await finish(game, LEVEL_1);
  await game.continueWin();
  await untilState(game, 'playing');
  await game.advance(100);
  expect(await game.snapshot()).toMatchObject({ levelIndex: 0, machine: 'playing' });
  expect(await memory(game.page)).toEqual(baseline);
});

test.describe('under reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the iris is an instant cut', async ({ game }) => {
    await game.boot(LEVEL_0);
    await record(game.page);
    await finish(game, LEVEL_0);
    await game.continueWin();
    await untilState(game, 'playing', { chunk: 100 });
    const { log, iris } = await recorded(game.page);
    expect(iris.map((i) => i.state)).toEqual(['closed', 'open']);
    expect(log.map((e) => e.to)).toEqual([
      'leaving',
      'win',
      'closing',
      'building',
      'entering',
      'playing',
    ]);
    const at = (to: State) => log.find((e) => e.to === to)?.simMs ?? NaN;
    expect(at('win') - at('leaving')).toBeLessThan(CHEST_DELAY_MS + TICK);
    expect(at('building') - at('closing')).toBeLessThanOrEqual(TICK + 1e-6);
    expect(at('playing') - at('entering')).toBeLessThanOrEqual(TICK + 1e-6);
  });
});

test('a GLB 404 reaches data-ready="error" with the error in #hud', async ({ page }) => {
  await page.route(`**/models/${CHAMBER_KIT}.glb`, (route) =>
    route.fulfill({ status: 404, body: 'not found' }),
  );
  await page.goto(`/${withShellOff(LEVEL_0)}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'error', {
    timeout: BOOT_TIMEOUT,
  });
  await expect(page.locator('#hud [data-screen="error"]')).toContainText('FAILED TO LOAD');
});

test('"Loading…" shows on INK until the GLBs arrive', async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(`**/models/${CHAMBER_KIT}.glb`, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`/${withShellOff(LEVEL_0)}`);
  await expect(page.locator('#hud [data-screen="loading"]')).toHaveText('Loading…');
  await expect(page.locator('.iris')).toHaveAttribute('data-iris', 'closed');
  release();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', {
    timeout: BOOT_TIMEOUT,
  });
  await expect(page.locator('#hud [data-screen="loading"]')).toHaveCount(0);
});
