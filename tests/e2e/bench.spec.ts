/**
 * Real-GPU frame-time bench (the `gpu` project; runs only with `BENCH=1`):
 *
 *   BENCH=1 DEV_PORT=5199 pnpm exec playwright test --project=gpu bench
 *   BENCH=1 BENCH_CAPPED=1 DEV_PORT=5199 pnpm exec playwright test --project=gpu bench
 *   BENCH=1 BENCH_BASE_URL=http://localhost:5198 DEV_PORT=5199 pnpm exec playwright test --project=gpu bench
 *
 * A pass is three fresh boots: seed 42's level 0 twice and the pinned level 4 once:
 *
 * 1. **Fenced GPU time.** The hero stays parked on the start tile, the sim pauses and the
 *    rAF loop stops. Each sample is 3 warm `composer.render()` calls, a `readPixels` (it
 *    waits for the GPU), `FENCE_RENDERS` back-to-back renders, then `readPixels` again; the
 *    pass reports the median of `FENCE_SAMPLES` samples as `fencedMs`. It measures the work
 *    per frame to about ±0.1 ms and ignores frame pacing (`EXT_disjoint_timer_query` is
 *    unusable under ANGLE Metal).
 * 2. **Level 4, fenced, with the mummy in view** (ticket 18). A fresh boot of the pinned
 *    level 4 (`LEVEL_4`), hazards off, walks (sim ticks, unrendered) to (13,1) beside the
 *    patrol, then gives the mummy `L4_SETTLE_MS` to alert and close in. The same fence
 *    then alternates the mummy shown and hidden (`__game.mummies.group.visible`), sample
 *    by sample in ABBA order: `fencedL4Ms` is the median with the mummy, and `mummyMs`
 *    the median of the paired (shown − hidden) differences, the whole mummy's GPU cost
 *    (skinned mesh, shadow, blob, eye bloom).
 * 3. **Real-time walk.** The rAF loop drives the sim, the frame stats reset once level 0
 *    plays, then level 0's route and level 1's are walked in real time: keys held on the
 *    wall clock through `__game.sim.press/release`, never `advance`. A move releases its key
 *    on its last step's start (the sim's `step` event), so held-key chaining stops exactly
 *    there. Hazards ignore the hero (still drawn and animated) so a wall-clock walk can't
 *    die on a timing it doesn't control. The level transition and the key's hit-stop are
 *    waited out, and stay in the recorded frames. Records `__game.stats.summary()` and the
 *    peak `renderer.info.render.triangles` of any single render call.
 *
 * **One build** (default): `BENCH_PASSES` passes (default 3), then one `[bench] {...}` line
 * with the median of each field.
 *
 * **Baseline vs candidate** (`BENCH_BASE_URL` set to a second dev server, e.g. a worktree
 * of the baseline commit on another `DEV_PORT`): the candidate is this checkout's server.
 * The builds alternate pass by pass in ABBA order (AB, BA, AB, …) and each pair yields a
 * candidate − baseline delta. A pass is in the **slow regime** (the fanless laptop drifts
 * into a throttled mode for minutes at a time) when its walk's p95 is above `SLOW_RATIO` ×
 * its median frame, or its fenced time is above `FENCE_SLOW_RATIO` × its build's best in
 * the run (a uniform slowdown the ratio misses); a pair with a slow side is discarded and
 * redone, up to `BENCH_PASSES` × 3 pairs in all. Prints each pair, then one `[bench:ab] {...}` line with
 * the median delta of each field over the kept pairs. Method: docs/perf/frame-budget.md.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { FrameSummary } from '../../src/render/frame-stats';
import type { DevGameWindow, Move, WalkOp } from './fixtures/game';
import { BOOT_TIMEOUT, LEVEL_0, LEVEL_1, LEVEL_4, routeMoves, walkOps } from './fixtures/game';

/** Passes per run (one build), or kept pairs (baseline vs candidate): `BENCH_PASSES`. */
const PASSES = Number(process.env['BENCH_PASSES'] ?? 3);
/** The baseline build's dev server; unset benches this checkout alone. */
const BASE_URL = process.env['BENCH_BASE_URL'];
/** A walk with p95 above this × its median frame ran in the slow regime. */
const SLOW_RATIO = 2;
/** A pass whose fenced time is above this × its build's best in the run ran slow too. */
const FENCE_SLOW_RATIO = 1.5;
const FENCE_RENDERS = 20;
const FENCE_SAMPLES = 9;
/** Level 4's start → (13,1), in sight of the mummy's patrol (as `mummy.spec.ts`'s TO_SIGHT). */
const L4_TO_SIGHT: Move[] = [
  ['south', 2],
  ['east', 8],
  ['north', 2],
  ['east', 2],
  ['south', 2],
  ['east', 2],
  ['north', 2],
];
const L4_SIGHT = { col: 13, row: 1 };
/** Sim time after arriving, for the mummy to alert and chase in (the same ticks every run). */
const L4_SETTLE_MS = 700;
/** Shown/hidden pairs in the level-4 fence (each sample is FENCE_RENDERS renders). */
const L4_SAMPLES = 12;

interface BenchWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    stats: { summary(): FrameSummary; reset(): void };
    composer: { render(): void };
    mummies: {
      group: { visible: boolean };
      anchors(index: number): { eyes: { x: number; y: number; z: number } } | null;
    };
    camera: DevGameWindow['__game']['camera'] & {
      updateMatrixWorld(): void;
      matrixWorldInverse: { elements: number[] };
      projectionMatrix: { elements: number[] };
    };
    renderer: {
      getContext(): WebGLRenderingContext | WebGL2RenderingContext;
      render(...args: unknown[]): void;
      setAnimationLoop(callback: null): void;
      info: { render: { triangles: number } };
    };
  };
}

type PassResult = FrameSummary & {
  peakTriangles: number;
  fencedMs: number;
  fencedL4Ms: number;
  mummyMs: number;
};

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

/** Boot `origin` (a server root, or '' for Playwright's baseURL) fresh and unpaused. */
async function boot(page: Page, origin: string, query = LEVEL_0.query): Promise<void> {
  await page.goto(`${origin}/${query}`);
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

/** Median ms per `composer.render()`, fenced by `readPixels`, with the loop stopped. */
function fencedPass(page: Page): Promise<number> {
  return page.evaluate(
    async ({ renders, samples }) => {
      const g = (window as unknown as BenchWindow).__game;
      g.sim.pause();
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      g.renderer.setAnimationLoop(null);
      const gl = g.renderer.getContext();
      const px = new Uint8Array(4);
      const fence = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const times: number[] = [];
      for (let s = 0; s < samples; s++) {
        for (let i = 0; i < 3; i++) g.composer.render();
        fence();
        const t0 = performance.now();
        for (let i = 0; i < renders; i++) g.composer.render();
        fence();
        times.push((performance.now() - t0) / renders);
      }
      times.sort((a, b) => a - b);
      return Math.round((times[Math.floor(samples / 2)] ?? Number.NaN) * 100) / 100;
    },
    { renders: FENCE_RENDERS, samples: FENCE_SAMPLES },
  );
}

/**
 * Level 4 with the mummy in view: walk to (13,1) on sim ticks, let the mummy close in,
 * then fence renders with the mummy shown and hidden, alternating ABBA sample by sample.
 */
async function level4Pass(
  page: Page,
  origin: string,
): Promise<Pick<PassResult, 'fencedL4Ms' | 'mummyMs'>> {
  await boot(page, origin, LEVEL_4.query);
  const result = await page.evaluate(
    async ({ ops, settleMs, renders, samples }) => {
      const g = (window as unknown as BenchWindow).__game;
      const sim = g.sim as unknown as BenchWindow['__game']['sim'] & {
        advance(ms: number, opts?: { render?: boolean }): void;
        settle(): void;
        mummies(): { state: string; to: { col: number; row: number }; alive: boolean }[];
      };
      sim.pause();
      sim.hazardsOff(true); // the mummy's contact can't kill the parked hero
      for (const op of ops as WalkOp[]) {
        if (op.op === 'advance') sim.advance(op.ms, { render: false });
        else if (op.op === 'settle') sim.settle();
        else sim[op.op](op.dir);
      }
      sim.advance(settleMs);
      const tile = sim.snapshot().tile;
      const mummy = sim.mummies()[0];
      await new Promise<void>((r) => requestAnimationFrame(() => r()));
      // Where the mummy's eyes land on screen (NDC): the bench needs it in view.
      const eyes = g.mummies.anchors(0)?.eyes;
      let ndc: number[] | null = null;
      if (eyes) {
        g.camera.updateMatrixWorld();
        const mul = (m: number[], v: number[]) =>
          [0, 1, 2, 3].map((r) =>
            [0, 1, 2, 3].reduce((t, c) => t + (m[c * 4 + r] ?? 0) * (v[c] ?? 0), 0),
          );
        const clip = mul(
          g.camera.projectionMatrix.elements,
          mul(g.camera.matrixWorldInverse.elements, [eyes.x, eyes.y, eyes.z, 1]),
        );
        const w = clip[3] ?? 1;
        ndc = [(clip[0] ?? 0) / w, (clip[1] ?? 0) / w];
      }
      g.renderer.setAnimationLoop(null);
      const gl = g.renderer.getContext();
      const px = new Uint8Array(4);
      const fence = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const sample = (shown: boolean) => {
        g.mummies.group.visible = shown;
        for (let i = 0; i < 3; i++) g.composer.render();
        fence();
        const t0 = performance.now();
        for (let i = 0; i < renders; i++) g.composer.render();
        fence();
        return (performance.now() - t0) / renders;
      };
      const withMummy: number[] = [];
      const deltas: number[] = [];
      for (let s = 0; s < samples; s++) {
        // ABBA: even samples measure shown first, odd ones hidden first.
        const [a, b] = s % 2 === 0 ? [true, false] : [false, true];
        const ta = sample(a);
        const tb = sample(b);
        const shown = a ? ta : tb;
        withMummy.push(shown);
        deltas.push(shown - (a ? tb : ta));
      }
      g.mummies.group.visible = true;
      const med = (v: number[]) => {
        const sorted = [...v].sort((x, y) => x - y);
        return Math.round((sorted[Math.floor(sorted.length / 2)] ?? Number.NaN) * 100) / 100;
      };
      return { fencedL4Ms: med(withMummy), mummyMs: med(deltas), tile, mummy, ndc };
    },
    {
      ops: walkOps(L4_TO_SIGHT),
      settleMs: L4_SETTLE_MS,
      renders: FENCE_RENDERS,
      samples: L4_SAMPLES,
    },
  );
  const { tile, mummy, ndc } = result;
  const inView = !!ndc && ndc.every((v) => Math.abs(v) < 0.9);
  if (tile.col !== L4_SIGHT.col || tile.row !== L4_SIGHT.row || !mummy?.alive || !inView) {
    throw new Error(
      `bench: level 4 parked on ${tile.col},${tile.row} (mummy ${JSON.stringify(mummy)}, eyes at NDC ${JSON.stringify(ndc)})`,
    );
  }
  console.log(
    `[bench:l4] mummy ${mummy.state} → ${mummy.to.col},${mummy.to.row}, eyes at NDC ${ndc}`,
  );
  return { fencedL4Ms: result.fencedL4Ms, mummyMs: result.mummyMs };
}

/** One real-time walk over both levels, in the page. */
function walkPass(page: Page): Promise<Omit<PassResult, 'fencedMs' | 'fencedL4Ms' | 'mummyMs'>> {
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

/**
 * One pass of the build at `origin`: fenced GPU time on level 0 and on level 4 (with the
 * mummy's share), then the walk, each on a fresh boot.
 */
async function pass(page: Page, origin: string): Promise<PassResult> {
  await boot(page, origin);
  const fencedMs = await fencedPass(page);
  const level4 = await level4Pass(page, origin);
  await boot(page, origin);
  return { ...(await walkPass(page)), fencedMs, ...level4 };
}

/** A baseline built before `medianMs` existed falls back to its mean. */
const slow = (p: PassResult) => p.p95Ms > SLOW_RATIO * (p.medianMs ?? p.meanMs);

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? Number.NaN;
}

const round = (n: number) => Math.round(n * 100) / 100;

function medians(passes: PassResult[]): Record<string, number> {
  const fields = Object.keys(passes[0] ?? {}) as (keyof PassResult)[];
  return Object.fromEntries(fields.map((f) => [f, round(median(passes.map((p) => p[f])))]));
}

test('frame time over levels 0 and 1 (and level 4 fenced), real time on a real GPU', async ({
  page,
}) => {
  if (!Number.isInteger(PASSES) || PASSES < 1) {
    throw new Error(`BENCH_PASSES must be a positive integer (got ${process.env['BENCH_PASSES']})`);
  }
  const capped = process.env['BENCH_CAPPED'] === '1';
  const maxPairs = PASSES * 3;
  test.setTimeout((BASE_URL ? maxPairs * 2 : PASSES) * 150_000);

  await boot(page, '');
  const gpu = await gpuString(page);
  if (/swiftshader/i.test(gpu)) throw new Error(`bench needs a real GPU (renderer: ${gpu})`);

  if (!BASE_URL) {
    const passes: PassResult[] = [];
    for (let i = 0; i < PASSES; i++) {
      const result = await pass(page, '');
      console.log(`[bench:pass ${i + 1}] ${JSON.stringify({ ...result, slow: slow(result) })}`);
      passes.push(result);
    }
    console.log(`[bench] ${JSON.stringify({ capped, gpu, passes: PASSES, ...medians(passes) })}`);
    expect(passes.every((p) => p.frames > 0)).toBe(true);
    return;
  }

  const base = BASE_URL.replace(/\/$/, '');
  type Pair = { base: PassResult; candidate: PassResult };
  const all: Pair[] = [];
  // Each build's best fenced time so far: a whole-machine slowdown shifts every frame
  // alike, so the walk's p95/median ratio misses it, but its fenced time stands out.
  const best = { base: Infinity, candidate: Infinity };
  const fencedSlow = (p: Pair) =>
    p.base.fencedMs > FENCE_SLOW_RATIO * best.base ||
    p.candidate.fencedMs > FENCE_SLOW_RATIO * best.candidate;
  const keptPairs = () => all.filter((p) => !slow(p.base) && !slow(p.candidate) && !fencedSlow(p));
  while (keptPairs().length < PASSES && all.length < maxPairs) {
    // ABBA: even pairs run the baseline first, odd pairs the candidate first.
    const baseFirst = all.length % 2 === 0;
    const first = await pass(page, baseFirst ? base : '');
    const second = await pass(page, baseFirst ? '' : base);
    const pair = baseFirst
      ? { base: first, candidate: second }
      : { base: second, candidate: first };
    all.push(pair);
    best.base = Math.min(best.base, pair.base.fencedMs);
    best.candidate = Math.min(best.candidate, pair.candidate.fencedMs);
    console.log(`[bench:pair ${all.length}] ${JSON.stringify(pair)}`);
  }
  // Judged against the final bests: a pair kept early can turn out slow later.
  const kept = keptPairs();
  all.forEach((p, i) => {
    if (kept.includes(p)) return;
    const why = slow(p.base) || slow(p.candidate) ? 'walk p95' : 'fenced time';
    console.log(`[bench:pair ${i + 1}] discarded: slow regime (${why})`);
  });
  const pairs = all.length;
  if (kept.length === 0) throw new Error(`bench: every one of ${pairs} pairs ran slow`);

  const fields = Object.keys(kept[0]?.base ?? {}) as (keyof PassResult)[];
  const delta = Object.fromEntries(
    fields.map((f) => [f, round(median(kept.map((k) => k.candidate[f] - k.base[f])))]),
  );
  console.log(
    `[bench:ab] ${JSON.stringify({
      capped,
      gpu,
      pairs,
      kept: kept.length,
      base: medians(kept.map((k) => k.base)),
      candidate: medians(kept.map((k) => k.candidate)),
      delta,
    })}`,
  );
  if (kept.length < PASSES) {
    console.warn(`[bench:ab] only ${kept.length} of ${PASSES} pairs were kept`);
  }
});
