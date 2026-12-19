/**
 * M3 tickets 01 and 02: the run is open to levels 0–10, so levels 5–10 bring two to seven
 * mummies at once (spec: Scope and run; Acceptance → Scripted e2e, 01 and 02).
 *
 * - Each of levels 5–10 boots pinned on its own route's seed (`levelSeed(42, i)`; no
 *   chaining across chests): the right level, Pip on its start, every mummy the config
 *   places in the sim and drawn (seven slots at level 10), and the rig at its post-boot
 *   baseline. Levels 9 and 10 are ADR 0006's (M3 ticket 02).
 * - Level 8 is walked to its chest under `hazardsOff(true)` (hazards and mummies can't
 *   kill), with every mummy its config places drawn on the way, no rig-guard violation
 *   and the programs at the post-boot baseline at the end.
 */
import { LEVEL_CONFIGS } from '../../src/core/generator';
import type { Page } from '@playwright/test';
import {
  chestLeg,
  expect,
  LEVEL_5,
  LEVEL_6,
  LEVEL_7,
  LEVEL_8,
  LEVEL_9,
  LEVEL_10,
  routeMoves,
  test,
} from './fixtures/game';
import type { DevGameWindow } from './fixtures/game';

interface ObjectLike {
  name: string;
  visible: boolean;
  scale: { x: number };
  children: ObjectLike[];
  getObjectByName(name: string): ObjectLike | undefined;
}

interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    renderer: { info: { programs: unknown[] | null } };
    guard: { baseline: { programs: number } | null; violations: unknown[] };
    mummies: { group: ObjectLike };
  };
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

/** The mummy slots the view draws: visible and not scaled away. */
const drawnSlots = (page: Page) =>
  page.evaluate(() => {
    const slots = (window as unknown as Win).__game.mummies.group.getObjectByName('mummies');
    return (slots?.children ?? []).filter((s) => s.visible && s.scale.x > 0).length;
  });

/** Programs (live and the guard's post-boot baseline) and rig-guard violations. */
const expectRigAtBaseline = async (page: Page) => {
  const r = await page.evaluate(() => {
    const g = (window as unknown as Win).__game;
    return {
      programs: g.renderer.info.programs?.length ?? 0,
      baseline: g.guard.baseline?.programs ?? null,
      violations: g.guard.violations.length,
    };
  });
  expect(r.baseline).not.toBeNull();
  expect(r).toEqual({ programs: r.baseline, baseline: r.baseline, violations: 0 });
};

for (const route of [LEVEL_5, LEVEL_6, LEVEL_7, LEVEL_8, LEVEL_9, LEVEL_10]) {
  const mummies = LEVEL_CONFIGS[route.level]?.mummies ?? NaN;

  test(`level ${route.level} boots pinned with its ${mummies} mummies drawn`, async ({ game }) => {
    const { page } = game;
    await game.boot(route);
    await game.advance(100);
    expect(await game.snapshot()).toMatchObject({
      levelIndex: route.level,
      machine: 'playing',
      tile: route.start,
    });
    await expect(page.locator('[data-hud="chamber"]')).toHaveText(`CHAMBER ${route.level + 1}`);
    expect(await page.evaluate(() => (window as unknown as Win).__game.sim.mummies().length)).toBe(
      mummies,
    );
    expect(await drawnSlots(page)).toBe(mummies);
    await expectRigAtBaseline(page);
  });
}

const LEVEL_8_MUMMIES = LEVEL_CONFIGS[LEVEL_8.level]?.mummies ?? NaN;
const walkTitle = `level 8 walks to its chest, ${LEVEL_8_MUMMIES} mummies drawn, rig at baseline`;

test(walkTitle, async ({ game }) => {
  test.slow(); // a full level-8 walk under SwiftShader
  const { page } = game;
  await game.boot(LEVEL_8);
  await game.hazardsOff(true);
  await game.advance(100);
  expect(await drawnSlots(page)).toBe(LEVEL_8_MUMMIES);

  // Key 1, then on to key 2 and the chest, each part rendered at its end.
  expect(await game.walk(routeMoves(LEVEL_8, 'key'), { frames: 'last' })).toMatchObject({
    keys: 1,
  });
  expect(await drawnSlots(page)).toBe(LEVEL_8_MUMMIES);
  const rest = routeMoves(LEVEL_8).slice(routeMoves(LEVEL_8, 'key').length);
  const done = await game.walk(rest, { frames: 'last' });
  expect(done).toMatchObject({ tile: chestLeg(LEVEL_8).tile, machine: 'leaving', keys: 2 });
  expect(await drawnSlots(page)).toBe(LEVEL_8_MUMMIES);
  await expectRigAtBaseline(page);
});
