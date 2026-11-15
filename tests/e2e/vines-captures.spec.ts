/**
 * The vines' game-camera captures (seed 42, the shared fixture):
 * `CAPTURE=1 pnpm test:e2e vines-captures` writes `docs/art/m1/19-*.png`. Skipped otherwise.
 *
 * The level shots pose the chase camera as if the hero stood on the first span away from
 * the start, facing north (Pip stays at the start, out of frame); the under-span shot is
 * the rig's own pose after vines.spec's walk under the first reachable span.
 */
import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { LEVEL_0, LEVEL_1, test } from './fixtures/game';
import { chances, walkUnder } from './fixtures/vines';
import type { VinesWindow } from './fixtures/vines';
import { planProps } from '../../src/core/decor';
import { generateLevel } from '../../src/core/generator';
import { tileToWorld } from '../../src/core/grid';
import type { WorldXZ } from '../../src/core/grid';

test.skip(!process.env['CAPTURE'], 'captures run only with CAPTURE=1');
test.use({ viewport: { width: 1280, height: 800 } });
test.setTimeout(180_000);

/**
 * Draw one frame (posed on `tile` when given) and save the canvas as `path`. Read back in
 * the draw's own task, as decor.spec does: the rAF loop would re-pose the camera.
 */
async function capture(page: Page, path: string, tile: WorldXZ | null) {
  const url = await page.evaluate((tile) => {
    const g = (window as unknown as VinesWindow).__game;
    if (tile) {
      const cam = g.look.camera;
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
    (c.getContext('2d') as CanvasRenderingContext2D).drawImage(src, 0, 0);
    return c.toDataURL('image/png');
  }, tile);
  writeFileSync(path, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
}

for (const route of [LEVEL_0, LEVEL_1]) {
  test(`level ${route.level} spans capture`, async ({ game }) => {
    await game.boot(route);
    await game.advance(100);
    const { spans } = planProps(
      generateLevel(route.level, route.seed),
      route.seed,
      await chances(game.page),
    );
    const start = tileToWorld(route.start.col, route.start.row);
    const span = spans.find((s) => {
      const t = tileToWorld(s.col, s.row);
      return Math.hypot(t.x - start.x, t.z - start.z) > 4;
    });
    if (!span) throw new Error(`level ${route.level}: no span away from the start`);
    await capture(
      game.page,
      `docs/art/m1/19-level${route.level}-spans.png`,
      tileToWorld(span.col, span.row),
    );
  });
}

test('Pip under a faded span capture', async ({ game }) => {
  await walkUnder(game);
  await capture(game.page, 'docs/art/m1/19-level0-under-span.png', null);
});
