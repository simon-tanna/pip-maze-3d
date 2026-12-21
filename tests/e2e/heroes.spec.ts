/**
 * RESEARCH ONLY (branch `research/m4-three-heroes-cost`): what do three heroes cost?
 * `gpu` project, shell on, `HEROES=1`:
 *
 *   HEROES=1 DEV_PORT=5241 pnpm exec playwright test --project=gpu heroes -g load
 *   HEROES=1 DEV_PORT=5241 pnpm exec playwright test --project=gpu heroes -g programs
 *   HEROES=1 DEV_PORT=5241 pnpm exec playwright test --project=gpu heroes -g fenced
 *
 * Findings: docs/research/m4-three-heroes-cost.md.
 */
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { LEVEL_0, routeMoves, walkOps } from './fixtures/game';
import type { WalkOp } from './fixtures/game';

/* eslint-disable @typescript-eslint/no-explicit-any */
type G = any;
const g = () => (window as any).__game as G;

test.skip(process.env['HEROES'] !== '1', 'research: runs only with HEROES=1');
test.describe.configure({ mode: 'serial' });

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? NaN;
const r2 = (n: number) => Math.round(n * 100) / 100;

async function waitReady(page: Page): Promise<void> {
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
  await page.waitForFunction(() => 'sim' in ((window as any).__game ?? {}));
}

async function gpu(page: Page): Promise<string> {
  const s = await page.evaluate(() => {
    const gl = (window as any).__game.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  });
  if (/swiftshader/i.test(s)) throw new Error(`needs a real GPU (${s})`);
  return s;
}

// ---------------------------------------------------------------------------------------
// 1. Load: navigation → the Player screen interactive (shell on: data-ready at `player`).

const LOAD_MODES: Record<string, string> = {
  one: `${LEVEL_0.query}&heroes=1`,
  clone3: `${LEVEL_0.query}&heroes=3&heroSrc=clone`,
  files3: `${LEVEL_0.query}&heroes=3&heroSrc=files`,
};

test('load: navigation to the Player screen, 1 vs 3 heroes', async ({ page }) => {
  test.setTimeout(600_000);
  await page.addInitScript(() => {
    new MutationObserver((_, obs) => {
      if (document.body?.dataset['ready'] !== 'true') return;
      (window as any).__readyAt = performance.now();
      obs.disconnect();
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-ready'] });
  });
  const order = (
    process.env['LOAD_ORDER'] ??
    'one,clone3,files3,files3,clone3,one,one,clone3,files3,files3,clone3,one'
  ).split(',');
  const blocks: Record<
    string,
    {
      medians: number[];
      heroesMs: number[];
      allMs: number[];
      startMs: number[];
      compiledMs: number[];
    }
  > = {};
  let gpuName = '';
  for (const mode of order) {
    const query = LOAD_MODES[mode];
    if (!query) throw new Error(`no mode ${mode}`);
    await page.goto(`/${query}`); // warms the caches
    await waitReady(page);
    gpuName ||= await gpu(page);
    const loads: number[] = [];
    const heroesMs: number[] = [];
    const allMs: number[] = [];
    const startMs: number[] = [];
    const compiledMs: number[] = [];
    for (let i = 0; i < 3; i++) {
      await page.reload();
      await waitReady(page);
      const s = await page.evaluate(() => ({
        ready: (window as any).__readyAt as number,
        hl: (window as any).__heroLoad as {
          heroesMs: number;
          allMs: number;
          startMs: number;
          compiledMs: number;
        },
        machine: (window as any).__game.sim.snapshot().machine as string,
      }));
      expect(s.machine).toBe('player');
      loads.push(Math.round(s.ready));
      heroesMs.push(r2(s.hl.heroesMs));
      allMs.push(r2(s.hl.allMs));
      startMs.push(r2(s.hl.startMs));
      compiledMs.push(r2(s.hl.compiledMs));
    }
    const b = (blocks[mode] ??= {
      medians: [],
      heroesMs: [],
      allMs: [],
      startMs: [],
      compiledMs: [],
    });
    b.medians.push(median(loads));
    b.heroesMs.push(...heroesMs);
    b.allMs.push(...allMs);
    b.startMs.push(...startMs);
    b.compiledMs.push(...compiledMs);
    console.log(
      `[heroes:load] ${JSON.stringify({ mode, loads, median: median(loads), heroesMs, allMs, startMs, compiledMs })}`,
    );
  }
  // Isolated parse and clone cost, after the boots (HTTP-cached).
  const iso: Record<string, unknown[]> = { pip: [], john: [] };
  for (let i = 0; i < 5; i++) {
    for (const n of ['pip', 'john'] as const) {
      iso[n]?.push(
        await page.evaluate((n) => (window as any).__game.heroes.timeParse(`characters/${n}`), n),
      );
    }
  }
  console.log(`[heroes:iso] ${JSON.stringify(iso)}`);
  console.log(
    `[heroes:load:summary] ${JSON.stringify({
      gpu: gpuName,
      blocks: Object.fromEntries(
        Object.entries(blocks).map(([k, v]) => [
          k,
          {
            blockMedians: v.medians,
            median: median(v.medians),
            heroesMsMedian: median(v.heroesMs),
            allMsMedian: median(v.allMs),
            startMsMedian: median(v.startMs),
            compiledMsMedian: median(v.compiledMs),
          },
        ]),
      ),
    })}`,
  );
});

// ---------------------------------------------------------------------------------------
// 2. Programs: the trio on the Title, then each hero in play, then a Win.

function programs(page: Page) {
  return page.evaluate(() => {
    const game = (window as any).__game;
    const progs = (game.renderer.info.programs ?? []) as {
      name: string;
      type: string;
      cacheKey: string;
    }[];
    return {
      baseline: game.guard.baseline?.programs ?? null,
      now: progs.length,
      violations: game.guard.violations.length,
      memory: { ...game.renderer.info.memory },
      names: progs.map((p) => `${p.type}:${p.name}`),
    };
  });
}

function key(page: Page, code: string) {
  return page.evaluate((code) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, cancelable: true }));
    return (window as any).__game.sim.snapshot().machine as string;
  }, code);
}

function tickUntil(page: Page, state: string, limit = 3600) {
  return page.evaluate(
    ([state, limit]) => {
      const s = (window as any).__game.sim;
      for (let i = 0; s.snapshot().machine !== state; i++) {
        if (i > (limit as number)) throw new Error(`never reached ${state}`);
        s.advance(1, { render: false });
      }
      s.advance(0);
      return s.snapshot().machine as string;
    },
    [state, limit] as const,
  );
}

/** Render `n` frames, ticking the sim `ms` each (rendered), so each view draws. */
function frames(page: Page, n = 5, ms = 20) {
  return page.evaluate(
    ([n, ms]) => {
      for (let i = 0; i < n; i++) (window as any).__game.sim.advance(ms);
    },
    [n, ms] as const,
  );
}

/** Boot shell on and reach the Title (name entry → Enter), paused. */
async function toTitle(page: Page, query: string) {
  // Empty storage, so the Player screen opens on name entry every pass.
  await page.evaluate(() => localStorage.clear()).catch(() => undefined);
  await page.goto(`/${query}`);
  await waitReady(page);
  await page.evaluate(() => (window as any).__game.sim.pause());
  await page.evaluate(() => (window as any).__game.sim.hazardsOff(true));
  await page.evaluate(() => (window as any).__game.sim.advance(300));
  await page.locator('[data-screen="player"] input').fill('Ana', { timeout: 10_000 });
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => (window as any).__game.sim.snapshot().machine))
    .toBe('title');
}

const PROGRAM_SCENARIOS: [label: string, query: string][] = [];
for (const warm of ['scene', 'lazy', 'proto']) {
  for (const mat of ['', 'recolor,slot', 'lamp', 'nmap']) {
    PROGRAM_SCENARIOS.push([
      `warm=${warm} mat=${mat || 'same'}`,
      `${LEVEL_0.query}&heroes=3&heroWarm=${warm}&heroMat=${mat}`,
    ]);
  }
}
PROGRAM_SCENARIOS.push(['one hero (control)', `${LEVEL_0.query}&heroes=1`]);
PROGRAM_SCENARIOS.push(['files warm=scene mat=same', `${LEVEL_0.query}&heroes=3&heroSrc=files`]);

for (const [label, query] of PROGRAM_SCENARIOS) {
  test(`programs: ${label}`, async ({ page }) => {
    test.setTimeout(180_000);
    await toTitle(page, query);
    const steps: Record<string, unknown> = {};
    const base = await programs(page);
    const record = async (step: string) => {
      const p = await programs(page);
      steps[step] = p.now;
      return p;
    };
    await frames(page);
    await record('title');
    await page.evaluate(() => ((window as any).__game.heroes.trio = true));
    await frames(page);
    await record('title trio shown');
    await page.evaluate(() => ((window as any).__game.heroes.trio = false));
    await frames(page);
    await page.evaluate(() => ((window as any).__game.heroes.trio = true));
    await frames(page);
    await record('title trio again');
    await page.evaluate(() => ((window as any).__game.heroes.trio = false));
    await page.evaluate(() => (window as any).__game.sim.advance(300));
    expect(await key(page, 'Enter')).toBe('descending');
    await tickUntil(page, 'playing');
    await frames(page);
    await record('playing (Pip)');
    const views = await page.evaluate(() => (window as any).__game.heroes.views.length as number);
    for (let i = 1; i < views; i++) {
      await page.evaluate((i) => ((window as any).__game.heroes.active = i), i);
      await frames(page);
      await record(`playing hero ${i}`);
    }
    // The last hero walks level 0 to its chest: the Win's push and `win` clip on it.
    await page.evaluate(
      (ops: WalkOp[]) => {
        const s = (window as any).__game.sim;
        for (const op of ops) {
          if (op.op === 'advance') s.advance(op.ms, { render: false });
          else if (op.op === 'settle') s.settle();
          else s[op.op](op.dir);
        }
        s.settle();
      },
      walkOps(routeMoves(LEVEL_0)),
    );
    await tickUntil(page, 'win');
    await frames(page, 30, 50);
    await record(`win (hero ${views - 1})`);
    await page.evaluate(() => ((window as any).__game.heroes.active = 0));
    await frames(page);
    const end = await record('win (Pip swapped back)');
    // Let the rAF loop run a few frames so the guard checks.
    await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
    const final = await programs(page);
    const extraNames = final.names.slice(base.baseline ?? final.names.length);
    console.log(
      `[heroes:programs] ${JSON.stringify({
        label,
        baseline: base.baseline,
        atTitle: base.now,
        steps,
        final: end.now,
        violations: final.violations,
        memoryAtTitle: base.memory,
        memoryEnd: final.memory,
        newPrograms: extraNames,
      })}`,
    );
  });
}

// ---------------------------------------------------------------------------------------
// 3. Fenced GPU time on the Title: the trio shown vs the two extras hidden, ABBA per sample.

const FENCE_RENDERS = 20;
const FENCE_SAMPLES = Number(process.env['FENCE_SAMPLES'] ?? 24);
const FENCE_MODES: Record<string, string> = {
  clone: `${LEVEL_0.query}&heroes=3&heroSrc=clone`,
  files: `${LEVEL_0.query}&heroes=3&heroSrc=files`,
  distinct: `${LEVEL_0.query}&heroes=3&heroSrc=files&heroMat=recolor,slot,lamp`,
  stress20: `${LEVEL_0.query}&heroes=3&heroStress=18`,
};

test('fenced: three idle heroes vs one on the Title', async ({ page }) => {
  test.setTimeout(1_200_000);
  const order = (
    process.env['FENCE_ORDER'] ??
    'clone,files,distinct,distinct,files,clone,clone,files,distinct,distinct,files,clone'
  ).split(',');
  const res: Record<string, { shown: number[]; delta: number[]; hidden: number[] }> = {};
  let gpuName = '';
  for (const mode of order) {
    const q = FENCE_MODES[mode];
    if (!q) throw new Error(`no mode ${mode}`);
    await toTitle(page, q);
    gpuName ||= await gpu(page);
    await page.evaluate(() => ((window as any).__game.heroes.trio = true));
    await frames(page, 30, 50);
    const out = await page.evaluate(
      async ({ renders, samples }) => {
        const game = (window as any).__game;
        // Where each hero's head lands (NDC): all three must be in view.
        game.camera.updateMatrixWorld();
        const ndc = game.heroes.views.map((o: any) => {
          const v = o.position.clone();
          v.y += 1.2;
          v.project(game.camera);
          return [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100];
        });
        await new Promise<void>((r) => requestAnimationFrame(() => r()));
        game.renderer.setAnimationLoop(null);
        const gl = game.renderer.getContext();
        const px = new Uint8Array(4);
        const fence = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const extras = game.heroes.views.slice(1);
        const sample = (shown: boolean) => {
          for (const o of extras) o.visible = shown;
          for (let i = 0; i < 3; i++) game.composer.render();
          fence();
          const t0 = performance.now();
          for (let i = 0; i < renders; i++) game.composer.render();
          fence();
          return (performance.now() - t0) / renders;
        };
        const shown: number[] = [];
        const hidden: number[] = [];
        const delta: number[] = [];
        for (let s = 0; s < samples; s++) {
          const [a, b] = s % 2 === 0 ? [true, false] : [false, true];
          const ta = sample(a);
          const tb = sample(b);
          const sh = a ? ta : tb;
          const hd = a ? tb : ta;
          shown.push(sh);
          hidden.push(hd);
          delta.push(sh - hd);
        }
        // Triangles per scene draw (main pass only), trio shown and hidden.
        const trisOf = (shown: boolean) => {
          for (const o of extras) o.visible = shown;
          game.renderer.render(game.scene, game.camera);
          return game.renderer.info.render.triangles as number;
        };
        const tris = { shown: trisOf(true), hidden: trisOf(false) };
        const med = (v: number[]) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)] ?? NaN;
        return { ndc, shown: med(shown), hidden: med(hidden), delta: med(delta), tris };
      },
      { renders: FENCE_RENDERS, samples: FENCE_SAMPLES },
    );
    const inView = (out.ndc as number[][]).every((p) => p.every((v) => Math.abs(v) < 0.95));
    console.log(`[heroes:fenced] ${JSON.stringify({ mode, inView, ...out })}`);
    if (!inView) throw new Error(`a hero is out of view: ${JSON.stringify(out.ndc)}`);
    const b = (res[mode] ??= { shown: [], delta: [], hidden: [] });
    b.shown.push(r2(out.shown));
    b.hidden.push(r2(out.hidden));
    b.delta.push(r2(out.delta));
  }
  // The bench's slow-regime rule: a pass whose one-hero fenced time is above 1.5 × the
  // run's best ran slow (the fanless laptop drifts into a throttled mode); report both.
  const best = Math.min(...Object.values(res).flatMap((v) => v.hidden));
  const summarise = (keep: (hidden: number) => boolean) =>
    Object.fromEntries(
      Object.entries(res).map(([k, v]) => {
        const idx = v.hidden.map((h, i) => (keep(h) ? i : -1)).filter((i) => i >= 0);
        const pick = (a: number[]) => idx.map((i) => a[i] as number);
        return [
          k,
          {
            n: idx.length,
            shownMedian: median(pick(v.shown)),
            hiddenMedian: median(pick(v.hidden)),
            deltaMedian: median(pick(v.delta)),
            deltas: pick(v.delta),
          },
        ];
      }),
    );
  console.log(
    `[heroes:fenced:summary] ${JSON.stringify({
      gpu: gpuName,
      best,
      raw: res,
      all: summarise(() => true),
      fast: summarise((h) => h <= 1.5 * best),
    })}`,
  );
});
