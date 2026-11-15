/**
 * Real-GPU frame-time bench (the `gpu` project; runs only with `BENCH=1`):
 *
 *   BENCH=1 DEV_PORT=5199 pnpm exec playwright test --project=gpu
 *   BENCH=1 BENCH_CAPPED=1 DEV_PORT=5199 pnpm exec playwright test --project=gpu
 *
 * Each pass boots seed 42 fresh and unpaused (the rAF loop drives the sim), resets the
 * frame stats once level 0 is playing, then walks level 0's route and level 1's in real
 * time: keys held on the wall clock through `__game.sim.press/release`, never `advance`.
 * A move releases its key on its last step's start (the sim's `step` event), so held-key
 * chaining stops exactly there. Hazards ignore the hero (still drawn and animated) so a
 * wall-clock walk can't die on a timing it doesn't control. The level transition and the
 * key's hit-stop are waited out, and stay in the recorded frames.
 *
 * Records `__game.stats.summary()` and the peak `renderer.info.render.triangles` of any
 * single render call (the scene pass, shadow maps included), over `BENCH_PASSES` passes
 * (default 3; each a fresh boot), then prints
 * one `[bench] {...}` line with the median of each field. Results: docs/perf/vines-bench.md.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { FrameSummary } from '../../src/render/frame-stats';
import type { DevGameWindow, Move } from './fixtures/game';
import { BOOT_TIMEOUT, LEVEL_0, LEVEL_1, routeMoves } from './fixtures/game';

/** Passes per run: `BENCH_PASSES` (default 3). */
const PASSES = Number(process.env['BENCH_PASSES'] ?? 3);

interface BenchWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    stats: { summary(): FrameSummary; reset(): void };
    renderer: {
      getContext(): WebGLRenderingContext | WebGL2RenderingContext;
      render(...args: unknown[]): void;
      info: { render: { triangles: number } };
    };
  };
}

type PassResult = FrameSummary & { peakTriangles: number };

interface Level {
  index: number;
  moves: Move[];
  end: { col: number; row: number };
}

const lastTile = (route: typeof LEVEL_0) => route.legs[route.legs.length - 1]?.tile ?? route.start;

const LEVELS: Level[] = [
  { index: 0, moves: routeMoves(LEVEL_0), end: lastTile(LEVEL_0) },
  { index: 1, moves: routeMoves(LEVEL_1), end: lastTile(LEVEL_1) },
];

test.skip(process.env['BENCH'] !== '1', 'the bench runs only with BENCH=1');

async function boot(page: Page): Promise<void> {
  await page.goto(`/${LEVEL_0.query}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', {
    timeout: BOOT_TIMEOUT,
  });
  await page.waitForFunction(() => 'sim' in ((window as unknown as BenchWindow).__game ?? {}));
}

function gpuString(page: Page): Promise<string> {
  return page.evaluate(() => {
    const gl = (window as unknown as BenchWindow).__game.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
  });
}

/** One real-time pass over both levels, in the page. */
function walkPass(page: Page): Promise<PassResult> {
  return page.evaluate(async (levels) => {
    const g = (window as unknown as BenchWindow).__game;
    const { sim } = g;
    const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const until = async (ok: () => boolean, what: string, ms = 30_000) => {
      const t0 = performance.now();
      while (!ok()) {
        if (performance.now() - t0 > ms) throw new Error(`bench: timed out waiting for ${what}`);
        await frame();
      }
    };

    // Peak triangles of a single render call: the composer's scene pass, shadows included.
    let peakTriangles = 0;
    const r = g.renderer;
    const render = r.render.bind(r);
    r.render = (...args: unknown[]) => {
      render(...args);
      peakTriangles = Math.max(peakTriangles, r.info.render.triangles);
    };

    // Release the held key as the move's last step starts.
    let steps = 0;
    let target = 0;
    let held: Move[0] | null = null;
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

    sim.hazardsOff(true);
    let first = true;
    for (const level of levels) {
      await until(
        () => sim.snapshot().levelIndex === level.index && idle(),
        `level ${level.index} to play`,
      );
      if (first) {
        g.stats.reset();
        peakTriangles = 0;
        first = false;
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
        throw new Error(`bench: level ${level.index} ended on ${tile.col},${tile.row}`);
      }
    }
    return { ...g.stats.summary(), peakTriangles };
  }, LEVELS);
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? Number.NaN;
}

test('frame time over levels 0 and 1, real time on a real GPU', async ({ page }) => {
  if (!Number.isInteger(PASSES) || PASSES < 1) {
    throw new Error(`BENCH_PASSES must be a positive integer (got ${process.env['BENCH_PASSES']})`);
  }
  test.setTimeout(PASSES * 120_000);
  const capped = process.env['BENCH_CAPPED'] === '1';

  await boot(page);
  const gpu = await gpuString(page);
  if (/swiftshader/i.test(gpu)) throw new Error(`bench needs a real GPU (renderer: ${gpu})`);

  const passes: PassResult[] = [];
  for (let i = 0; i < PASSES; i++) {
    if (i > 0) await boot(page);
    const result = await walkPass(page);
    console.log(`[bench:pass ${i + 1}] ${JSON.stringify(result)}`);
    passes.push(result);
  }

  const fields = Object.keys(passes[0] ?? {}) as (keyof PassResult)[];
  const medians = Object.fromEntries(fields.map((f) => [f, median(passes.map((p) => p[f]))]));
  console.log(`[bench] ${JSON.stringify({ capped, gpu, passes: PASSES, ...medians })}`);
  expect(passes.every((p) => p.frames > 0)).toBe(true);
});
