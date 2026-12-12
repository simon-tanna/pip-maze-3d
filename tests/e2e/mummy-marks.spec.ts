/**
 * M2 ticket 12: the mummy's "!" pop, and the edge marker for an aware mummy off-screen.
 *
 * Level 4's mummy patrols row 1, columns 14–17 (see `mummy.spec.ts`). The hero walks
 * (hazards off, so nothing kills it) to (13,1), in sight of the patrol:
 *
 * - the alert pops a "!" over the mummy, in frame, and it is gone after `popMs`;
 * - with the lens narrowed (`look.camera.fov` 3°) the chasing mummy's eyes leave the frame,
 *   and a "!" marker pins to the canvas edge, `edgeInset` inside it;
 * - with the lens back, the mummy is in frame and the marker hands over (hidden).
 *
 * The pure rules (placement, the behind-camera flip, reduced motion) are unit-tested in
 * `tests/unit/mummy-marks.test.ts`; this proves the wiring in the game.
 */
import type { Page } from '@playwright/test';
import { expect, LEVEL_4, test } from './fixtures/game';
import type { DevGameWindow, Move } from './fixtures/game';

const TICK = 1000 / 60;
const POP_MS = 600; // look.mummy.popMs
const INSET = 34; // look.hud.edgeInset

/** Start → (13,1): in sight of the patrol (row 1, columns 14–17). */
const TO_SIGHT: Move[] = [
  ['south', 2],
  ['east', 8],
  ['north', 2],
  ['east', 2],
  ['south', 2],
  ['east', 2],
  ['north', 2],
];

interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    look: { camera: { fov: number } };
    sim: DevGameWindow['__game']['sim'] & {
      advance(ms: number, opts?: { render?: boolean }): void;
    };
  };
}

test.use({ viewport: { width: 640, height: 400 } });

/** Tick (unrendered) until mummy 0 is in `state`, then render one frame. */
const untilState = (page: Page, state: string, limitMs = 20_000) =>
  page.evaluate(
    ({ state, limitMs, tick }) => {
      const sim = (window as unknown as Win).__game.sim;
      const holds = () => sim.mummies()[0]?.state === state;
      let ok = holds();
      for (let ms = 0; !ok && ms < limitMs; ms += tick) {
        sim.advance(tick, { render: false });
        ok = holds();
      }
      sim.advance(tick);
      return ok;
    },
    { state, limitMs, tick: TICK },
  );

const setFov = (page: Page, fov: number) =>
  page.evaluate((fov) => {
    (window as unknown as Win).__game.look.camera.fov = fov;
  }, fov);

test('the alert pops a "!" over the mummy; off-screen, a marker pins to the edge and hands over in frame', async ({
  game,
}) => {
  const { page } = game;
  await game.boot(LEVEL_4);
  await game.hazardsOff(true);
  await game.walk(TO_SIGHT, { frames: 'last' });

  expect(await untilState(page, 'alert')).toBe(true);
  const pop = page.locator('[data-hud="mummy-pop"]');
  await expect(pop).toHaveCount(1);
  await expect(pop).toHaveText('!');
  await expect(pop).toBeVisible();
  const canvas = await page.locator('#game canvas').boundingBox();
  const box = await pop.boundingBox();
  expect(canvas && box).toBeTruthy();
  if (!canvas || !box) return;
  // Over the mummy, in the canvas: the patrol is north-east of the hero, so in the upper half.
  expect(box.x + box.width / 2).toBeGreaterThan(canvas.x);
  expect(box.x + box.width / 2).toBeLessThan(canvas.x + canvas.width);
  expect(box.y + box.height).toBeLessThan(canvas.y + canvas.height / 2);
  // In frame: no marker.
  await expect(page.locator('[data-hud="mummy-marker"]:visible')).toHaveCount(0);

  await game.advance(POP_MS + 50);
  await expect(pop).toHaveCount(0);

  expect(await untilState(page, 'chase')).toBe(true);
  await setFov(page, 3);
  await game.advance(TICK);
  const marker = page.locator('[data-hud="mummy-marker"]');
  await expect(marker).toBeVisible();
  await expect(marker).toHaveAttribute('data-mark', '!');
  const m = await marker.boundingBox();
  expect(m).toBeTruthy();
  if (!m) return;
  const cx = m.x + m.width / 2;
  const cy = m.y + m.height / 2;
  const fromEdge = Math.min(
    Math.abs(cx - (canvas.x + INSET)),
    Math.abs(cx - (canvas.x + canvas.width - INSET)),
    Math.abs(cy - (canvas.y + INSET)),
    Math.abs(cy - (canvas.y + canvas.height - INSET)),
  );
  expect(fromEdge).toBeLessThan(1);

  await setFov(page, 57);
  await game.advance(TICK);
  await expect(marker).toBeHidden();
});
