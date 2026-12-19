import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { HalfFloatType, NeutralToneMapping } from 'three';
import { withShellOff } from './fixtures/routes';

interface Target {
  samples: number;
  texture: { type: number };
}

/** Shape of the dev-only `window.__game` handle this spec reads (see src/main.ts). */
interface DevGame {
  renderer: {
    toneMapping: number;
    getPixelRatio(): number;
    info: { programs: unknown[] | null };
  };
  composer: {
    renderTarget1: Target;
    renderTarget2: Target;
    readBuffer: Target;
    render(): void;
  };
  bloom: { threshold: number; strength: number };
  look: {
    post: { bloomThreshold: number; bloomStrength: number; vignette: boolean };
    renderer: { msaaSamples: number };
    bench: { poolsAtPeak: boolean };
    lights: { poolIntensity: number; poolPeakScale: number };
  };
  rig: { pools: { intensity: number }[] };
  guard: { violations: unknown[]; baseline: Record<string, number> | null };
}
type Win = Window & { __game: DevGame };

async function boot(page: Page, deviceScaleFactor?: number) {
  if (deviceScaleFactor) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 720,
      deviceScaleFactor,
      mobile: false,
    });
  }
  await page.goto(`/${withShellOff('')}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
}

const frames = (page: Page, n: number) =>
  page.evaluate(
    (count) =>
      new Promise<void>((done) => {
        let left = count;
        const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      }),
    n,
  );

test('renderer uses NeutralToneMapping, a 4-sample HalfFloat scene target and look bloom', async ({
  page,
}) => {
  await boot(page);
  const cfg = await page.evaluate(() => {
    const g = (window as unknown as Win).__game;
    return {
      toneMapping: g.renderer.toneMapping,
      samples: g.composer.renderTarget2.samples,
      type: g.composer.renderTarget2.texture.type,
      postSamples: g.composer.renderTarget1.samples,
      postType: g.composer.renderTarget1.texture.type,
      bloom: { threshold: g.bloom.threshold, strength: g.bloom.strength },
      look: { threshold: g.look.post.bloomThreshold, strength: g.look.post.bloomStrength },
      lookSamples: g.look.renderer.msaaSamples,
      antialias: (() => {
        const canvas = document.querySelector('#game canvas') as HTMLCanvasElement;
        return canvas.getContext('webgl2')?.getContextAttributes()?.antialias;
      })(),
    };
  });
  expect(cfg.toneMapping).toBe(NeutralToneMapping);
  expect(cfg.samples).toBe(4);
  expect(cfg.lookSamples).toBe(4);
  expect(cfg.type).toBe(HalfFloatType);
  // Only the scene is multisampled: the post buffer (vignette's output) is single-sample.
  expect(cfg.postSamples).toBe(0);
  expect(cfg.postType).toBe(HalfFloatType);
  expect(cfg.bloom).toEqual({ threshold: 1, strength: 0.45 });
  expect(cfg.bloom).toEqual(cfg.look);
  expect(cfg.antialias).toBe(false);
});

/**
 * The scene draws into `readBuffer` (RenderPass), so the 4-sample target must be
 * `readBuffer` at the start of every composed frame: the chain's swap count stays even
 * with the vignette off too (the pass stays enabled at offset 0).
 */
test('the scene target is readBuffer before every render, vignette on and off', async ({
  page,
}) => {
  await boot(page);
  const seen = await page.evaluate(async () => {
    const g = (window as unknown as Win).__game;
    const scene = g.composer.renderTarget2;
    const log: { vignette: boolean; isScene: boolean; samples: number }[] = [];
    const render = g.composer.render.bind(g.composer);
    g.composer.render = () => {
      log.push({
        vignette: g.look.post.vignette,
        isScene: g.composer.readBuffer === scene,
        samples: g.composer.readBuffer.samples,
      });
      render();
    };
    const wait = (n: number) =>
      new Promise<void>((done) => {
        let left = n;
        const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
        requestAnimationFrame(tick);
      });
    await wait(5);
    g.look.post.vignette = false;
    await wait(5);
    g.look.post.vignette = true;
    await wait(5);
    g.composer.render = render;
    return log;
  });
  expect(seen.filter((s) => s.vignette).length).toBeGreaterThan(3);
  expect(seen.filter((s) => !s.vignette).length).toBeGreaterThan(3);
  for (const s of seen) expect(s).toMatchObject({ isScene: true, samples: 4 });
});

test('pixel ratio is capped at 1 on a DPR-3 screen', async ({ page }) => {
  await boot(page, 3);
  const dpr = await page.evaluate(() => (window as unknown as Win).__game.renderer.getPixelRatio());
  expect(dpr).toBe(1);
});

test('the light rig never changes after boot, even with the light bench on', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await boot(page);
  await frames(page, 10);

  const before = await page.evaluate(() => (window as unknown as Win).__game.guard.baseline);
  expect(before).not.toBeNull();
  expect(before?.['lights']).toBe(9);
  expect(before?.['programs']).toBeGreaterThan(0);

  await page.evaluate(() => {
    (window as unknown as Win).__game.look.bench.poolsAtPeak = true;
  });
  await frames(page, 10);
  const peak = await page.evaluate(() => {
    const g = (window as unknown as Win).__game;
    return {
      pools: g.rig.pools.map((p) => p.intensity),
      expected: g.look.lights.poolIntensity * g.look.lights.poolPeakScale,
    };
  });
  expect(peak.pools).toEqual(Array.from({ length: 6 }, () => peak.expected));

  await page.evaluate(() => {
    (window as unknown as Win).__game.look.bench.poolsAtPeak = false;
  });
  await frames(page, 10);

  const after = await page.evaluate(() => {
    const g = (window as unknown as Win).__game;
    return { violations: g.guard.violations, programs: g.renderer.info.programs?.length };
  });
  expect(after.violations).toEqual([]);
  expect(after.programs).toBe(before?.['programs']);
  expect(errors).toEqual([]);
});
