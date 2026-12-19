/**
 * M2 ticket 20: the milestone's NFR measurements on the real GPU (the `gpu` project; runs
 * only with `NFR=1`, alone, on a quiet machine):
 *
 *   NFR=1 DEV_PORT=5220 pnpm exec playwright test --project=gpu nfr
 *   NFR=1 BENCH_CAPPED=1 DEV_PORT=5220 pnpm exec playwright test --project=gpu nfr
 *
 * 1. **Frame time, levels 0–4.** One boot of the pinned run (`LEVEL_0`, base seed 42),
 *    then every level's route start → keys → chest walked in real time
 *    (`fixtures/realtime.ts`), transitions and Wins included, until the Final Win. Records
 *    `__game.stats.summary()` (target p95 ≤ 16.7 ms, a soft gate), the rig guard's
 *    violations and the programs count against its post-boot baseline.
 * 2. **Load.** Navigation → first `playing` (`body[data-ready]`, set on the machine's first
 *    `playing`), over three warm reloads of the same page; reports each and the median
 *    (target < 3 s). It starts at navigation, so it slightly overstates `loading` → `playing`.
 * 3. **The first-coin recheck.** `FIRST_COIN_PASSES` (default 3) passes, each in a fresh
 *    browser (the hitch has only been seen on passes that reloaded into one page): boot
 *    level 0, walk in real time to the first coin at (4,1) and on to the key, and report
 *    the worst frame. A frame ≥ 50 ms is the hitch.
 *
 * Each prints a `[nfr:…]` line; ticket 20 records them.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { DevGameWindow } from './fixtures/game';
import {
  BOOT_TIMEOUT,
  LEVEL_0,
  LEVEL_1,
  LEVEL_2,
  LEVEL_3,
  LEVEL_4,
  routeMoves,
  withLast,
  withShellOff,
} from './fixtures/game';
import { walkLevel, walkRealTime } from './fixtures/realtime';

const FIRST_COIN_PASSES = Number(process.env['FIRST_COIN_PASSES'] ?? 3);
const RELOADS = 3;
/** A frame this long on the way to the first coin is the hitch (M1 ticket 20's bar). */
const HITCH_MS = 50;

interface NfrWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    guard: { baseline: Record<string, number> | null; violations: unknown[] };
    renderer: {
      getContext(): WebGLRenderingContext | WebGL2RenderingContext;
      info: { programs: unknown[] | null };
    };
  };
}

test.skip(process.env['NFR'] !== '1', 'the NFR measurements run only with NFR=1');
test.describe.configure({ mode: 'serial' });

async function waitReady(page: Page): Promise<void> {
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', {
    timeout: BOOT_TIMEOUT,
  });
  await page.waitForFunction(() => 'sim' in ((window as unknown as NfrWindow).__game ?? {}));
}

async function requireGpu(page: Page): Promise<string> {
  const gpu = await page.evaluate(() => {
    const gl = (window as unknown as NfrWindow).__game.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
  });
  if (/swiftshader/i.test(gpu)) throw new Error(`NFR needs a real GPU (renderer: ${gpu})`);
  return gpu;
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? NaN;

test('frame time and programs over a full levels 0–4 run', async ({ page }) => {
  test.setTimeout(300_000);
  // Levels 0–4 only, to the Final Win by `?last=4`, until the seven-mummy NFR run (M3 ticket 18).
  await page.goto(`/${withShellOff(withLast(LEVEL_0, 4))}`);
  await waitReady(page);
  const gpu = await requireGpu(page);
  const routes = [LEVEL_0, LEVEL_1, LEVEL_2, LEVEL_3, LEVEL_4];
  const walk = await walkRealTime(
    page,
    routes.map((r) => walkLevel(r, routeMoves(r))),
    { untilFinalWin: true },
  );
  const guard = await page.evaluate(() => {
    const g = (window as unknown as NfrWindow).__game;
    return {
      baseline: g.guard.baseline?.['programs'] ?? null,
      programs: g.renderer.info.programs?.length ?? 0,
      violations: g.guard.violations.length,
    };
  });
  const capped = process.env['BENCH_CAPPED'] === '1';
  console.log(`[nfr:frame] ${JSON.stringify({ capped, gpu, ...walk, ...guard })}`);
  expect(walk.frames).toBeGreaterThan(0);
  expect(guard.violations).toBe(0);
  expect(guard.programs).toBe(guard.baseline);
  expect(walk.peakPrograms).toBe(guard.baseline);
});

test('load: navigation to first playing, median of three warm reloads', async ({ page }) => {
  test.setTimeout(120_000);
  // Stamp the first `data-ready="true"` (the machine's first `playing`) on every load.
  await page.addInitScript(() => {
    new MutationObserver((_, obs) => {
      if (document.body?.dataset['ready'] !== 'true') return;
      (window as unknown as { __readyAt: number }).__readyAt = performance.now();
      obs.disconnect();
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-ready'] });
  });
  await page.goto(`/${withShellOff(LEVEL_0)}`); // the cold load warms the caches
  await waitReady(page);
  const gpu = await requireGpu(page);
  const loads: number[] = [];
  for (let i = 0; i < RELOADS; i++) {
    await page.reload();
    await waitReady(page);
    loads.push(
      Math.round(await page.evaluate(() => (window as unknown as { __readyAt: number }).__readyAt)),
    );
  }
  console.log(`[nfr:load] ${JSON.stringify({ gpu, loadsMs: loads, medianMs: median(loads) })}`);
  expect(median(loads)).toBeLessThan(3000);
});

test('the first-coin hitch, a fresh browser per pass', async ({
  playwright,
  launchOptions,
  channel,
  baseURL,
}) => {
  test.setTimeout(FIRST_COIN_PASSES * 90_000);
  const passes: { worstMs: number }[] = [];
  for (let i = 0; i < FIRST_COIN_PASSES; i++) {
    const browser = await playwright.chromium.launch({
      ...launchOptions,
      ...(channel ? { channel } : {}),
    });
    try {
      const page = await browser.newPage({
        ...(baseURL ? { baseURL } : {}),
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
      });
      await page.goto(`/${withShellOff(LEVEL_0)}`);
      await waitReady(page);
      await requireGpu(page);
      const walk = await walkRealTime(page, [
        {
          index: 0,
          moves: routeMoves(LEVEL_0, 'key'),
          end: LEVEL_0.legs[1]?.tile ?? LEVEL_0.start,
        },
      ]);
      const pass = {
        worstMs: walk.worstMs,
        over33: walk.over33,
        frames: walk.frames,
        worstGap: walk.worstGap,
      };
      console.log(`[nfr:first-coin ${i + 1}] ${JSON.stringify(pass)}`);
      passes.push(pass);
    } finally {
      await browser.close();
    }
  }
  const hitches = passes.filter((p) => p.worstMs >= HITCH_MS).length;
  console.log(`[nfr:first-coin] ${JSON.stringify({ passes: passes.length, hitches })}`);
  expect(passes.length).toBe(FIRST_COIN_PASSES);
});
