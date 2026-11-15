/**
 * Vine spans and curtains (the vines design): instanced from `planProps` on the pinned
 * levels, seen from the chase camera, faded when Pip walks under a span (Pip stays in
 * view), no new programs at a level change, and no sway under reduced motion.
 *
 * "Seen" is decor.spec's measure: one frame with the meshes shown and one with them
 * hidden, the camera framed as if the hero stood on the placement's tile facing north, and
 * the pixels that change are counted.
 */
import type { ConsoleMessage, Page } from '@playwright/test';
import { expect, LEVEL_0, LEVEL_1, routeMoves, test } from './fixtures/game';
import type { GameDriver, Route } from './fixtures/game';
import { chances, walkUnder } from './fixtures/vines';
import type { VinesWindow as Win } from './fixtures/vines';
import { planProps } from '../../src/core/decor';
import type { PropChances } from '../../src/core/decor';
import { generateLevel } from '../../src/core/generator';
import { tileToWorld } from '../../src/core/grid';

test.use({ viewport: { width: 640, height: 400 } });

/** decor.spec's thresholds: summed RGB change per pixel, and changed pixels to count as seen. */
const DELTA = 30;
const SEEN = 150;

const planFor = (route: Route, c: PropChances) =>
  planProps(generateLevel(route.level, route.seed), route.seed, c);

/** Each vine node's instance count, by name. */
const counts = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      (window as unknown as Win).__game.vines.group.children.map((m) => [m.name, m.count]),
    ),
  );

/** The instance count each vine node should have for `plan`. */
function expectedCounts(plan: ReturnType<typeof planFor>, names: string[]) {
  return Object.fromEntries(
    names.map((name) => {
      const [, kind, v] = name.split('_');
      const list = kind === 'span' ? plan.spans : plan.curtains;
      return [name, list.filter((p) => p.variant === Number(v)).length];
    }),
  );
}

/**
 * Changed pixels between a frame with every vine mesh named `prefix*` shown and one with
 * them hidden; with `tile`, the camera is posed as if the hero stood there facing north.
 * `prefix` 'hero' hides the hero instead, from the camera as it is.
 */
const seen = (page: Page, prefix: string, tile: { x: number; z: number } | null) =>
  page.evaluate(
    ({ tile, prefix, delta }) => {
      const g = (window as unknown as Win).__game;
      const cam = g.look.camera;
      const shot = () => {
        if (tile) {
          const fz = tile.z - cam.lead;
          g.camera.position.set(tile.x, cam.up, fz + cam.back);
          g.camera.lookAt(tile.x, 0, fz);
          g.camera.updateMatrixWorld();
        }
        g.composer.render();
        const src = g.renderer.domElement;
        const c = document.createElement('canvas');
        c.width = src.width;
        c.height = src.height;
        const ctx = c.getContext('2d') as CanvasRenderingContext2D;
        ctx.drawImage(src, 0, 0); // same task as the draw: the buffer is still there
        return ctx.getImageData(0, 0, c.width, c.height).data;
      };
      const targets: { visible: boolean }[] =
        prefix === 'hero'
          ? [g.hero]
          : g.vines.group.children.filter((m) => m.name.startsWith(prefix));
      if (targets.length === 0) throw new Error(`nothing named ${prefix}*`);
      const shown = shot();
      for (const t of targets) t.visible = false;
      const hidden = shot();
      for (const t of targets) t.visible = true;
      let n = 0;
      for (let i = 0; i < shown.length; i += 4) {
        const d =
          Math.abs((shown[i] ?? 0) - (hidden[i] ?? 0)) +
          Math.abs((shown[i + 1] ?? 0) - (hidden[i + 1] ?? 0)) +
          Math.abs((shown[i + 2] ?? 0) - (hidden[i + 2] ?? 0));
        if (d > delta) n++;
      }
      return n;
    },
    { tile, prefix, delta: DELTA },
  );

async function expectFadedAndPipSeen(game: GameDriver, index: number) {
  const fade = await game.page.evaluate(
    (i) => (window as unknown as Win).__game.vines.fades()[i],
    index,
  );
  expect(fade).toBe(0);
  expect(await seen(game.page, 'hero', null)).toBeGreaterThan(SEEN);
}

for (const route of [LEVEL_0, LEVEL_1]) {
  test(`level ${route.level}: every planned span and curtain is instanced`, async ({ game }) => {
    await game.boot(route);
    await game.advance(100);
    const plan = planFor(route, await chances(game.page));
    expect(plan.spans.length).toBeGreaterThan(0);
    expect(plan.curtains.length).toBeGreaterThan(0);
    const got = await counts(game.page);
    expect(got).toEqual(expectedCounts(plan, Object.keys(got)));
  });

  test(`level ${route.level}: spans and curtains can be seen from the chase camera`, async ({
    game,
  }) => {
    await game.boot(route);
    await game.advance(100);
    const c = await chances(game.page);
    const plan = planFor(route, c);
    const start = tileToWorld(route.start.col, route.start.row);
    // A span away from the hero (one near it is faded out).
    const span = plan.spans.find((s) => {
      const t = tileToWorld(s.col, s.row);
      return Math.hypot(t.x - start.x, t.z - start.z) > 4;
    });
    const curtain = plan.curtains[0];
    if (!span || !curtain) throw new Error('no span away from the start, or no curtain');
    const spanSeen = await seen(game.page, 'vine_span_', tileToWorld(span.col, span.row));
    expect(spanSeen, `spans at ${span.col},${span.row}`).toBeGreaterThan(SEEN);
    const curtainSeen = await seen(
      game.page,
      'vine_curtain_',
      tileToWorld(curtain.col, curtain.row),
    );
    expect(curtainSeen, `curtains at ${curtain.col},${curtain.row}`).toBeGreaterThan(SEEN);
  });
}

test('walking under a span fades it, and Pip stays visible', async ({ game }) => {
  const { index } = await walkUnder(game);
  await expectFadedAndPipSeen(game, index);
});

const programs = (page: Page) =>
  page.evaluate(() =>
    ((window as unknown as Win).__game.renderer.info.programs ?? []).map((p) => p.cacheKey),
  );

test('no rig-guard violations and an unchanged program count across the level 0 → 1 change', async ({
  game,
}) => {
  test.slow(); // walks the whole of level 0
  const { page } = game;
  // Every console error and warning (a shader compile or link failure is one), but
  // SwiftShader's missing parallel-compile extension, which every boot logs.
  const noise: string[] = [];
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    if (m.text().includes('KHR_parallel_shader_compile extension not supported')) return;
    noise.push(`${m.type()}: ${m.text()}`);
  });
  await game.boot(LEVEL_0);
  await game.advance(100);
  const before = await programs(page);
  // The patched vine material compiled and linked (its cache key is 'vine').
  expect(before.some((k) => k.includes('vine'))).toBe(true);
  await game.hazardsOff(true);
  const s = await game.walk(routeMoves(LEVEL_0), { frames: 'last' });
  expect(s.machine).toBe('leaving');
  for (let ms = 0; (await game.snapshot()).machine !== 'playing'; ms += 200) {
    if (ms > 4000) throw new Error('level 1 never started playing');
    await game.advance(200);
  }
  await game.advance(100);
  expect((await game.snapshot()).levelIndex).toBe(1);
  expect((await programs(page)).length).toBe(before.length);
  const got = await counts(page);
  expect(got).toEqual(expectedCounts(planFor(LEVEL_1, await chances(page)), Object.keys(got)));
  const violations = await page.evaluate(
    () => (window as unknown as Win).__game.guard.violations.length,
  );
  expect(violations).toBe(0);
  expect(noise).toEqual([]);
});

test.describe('under reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('reduced motion: sway is 0, and the fade still works', async ({ game }) => {
    const { index } = await walkUnder(game);
    const sway = await game.page.evaluate(
      () => (window as unknown as Win).__game.vines.motion().swayAmp,
    );
    expect(sway).toBe(0);
    await expectFadedAndPipSeen(game, index);
  });
});
