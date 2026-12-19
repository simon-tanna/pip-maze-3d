/**
 * M3 ticket 13: the Win's rays. A pinned `?last=1` boot walks level 0 to its chest: on its
 * Win the rays show behind Pip, gold, in the camera's view. Level 1's chest is the Final
 * Win: the rays show in fire. A key starts a new run, the rays hide, and programs stay at
 * the post-boot baseline with no rig-guard violation throughout. Walks run under
 * `hazardsOff(true)`.
 */
import { expect, LEVEL_0, LEVEL_1, routeMoves, test, withLast } from './fixtures/game';
import type { DevGameWindow, GameDriver, SimSnapshot } from './fixtures/game';

type State = SimSnapshot['machine'];

interface V3 {
  x: number;
  y: number;
  z: number;
  clone(): V3;
  project(camera: unknown): V3;
}
interface RayMesh {
  visible: boolean;
  position: V3;
  scale: { x: number };
  material: { color: { r: number; g: number; b: number } };
}
interface RaysWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    camera: unknown;
    guard: { baseline: Record<string, number> | null; violations: unknown[] };
    renderer: { info: { programs: unknown[] | null } };
    hero: { position: { x: number; z: number } };
    winRays: {
      visible: boolean;
      tint: 'GOLD' | 'FIRE' | null;
      group: { getObjectByName(name: string): RayMesh | undefined };
    };
  };
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

/** Advance one unrendered tick at a time until the machine is in `state`, then draw. */
function tickUntil(game: GameDriver, state: State, limit = 3600) {
  return game.page.evaluate(
    ([state, limit]) => {
      const s = (window as unknown as DevGameWindow).__game.sim;
      for (let i = 0; s.snapshot().machine !== state; i++) {
        if (i > limit) throw new Error(`never reached ${state}`);
        s.advance(1, { render: false });
      }
      s.advance(0);
      return s.snapshot();
    },
    [state, limit] as const,
  );
}

/** The rays as drawn: shown, tint, colour, and where their centre lands on screen. */
function rays(game: GameDriver) {
  return game.page.evaluate(() => {
    const g = (window as unknown as RaysWindow).__game;
    const mesh = g.winRays.group.getObjectByName('win_rays_rays');
    if (!mesh) throw new Error('no rays mesh');
    const ndc = mesh.position.clone().project(g.camera);
    const { r, g: green, b } = mesh.material.color;
    return {
      visible: g.winRays.visible && mesh.visible,
      tint: g.winRays.tint,
      colour: { r, g: green, b },
      scale: mesh.scale.x,
      ndc: { x: ndc.x, y: ndc.y, z: ndc.z },
      behindPip: mesh.position.z < g.hero.position.z,
    };
  });
}

function programs(game: GameDriver) {
  return game.page.evaluate(() => {
    const g = (window as unknown as RaysWindow).__game;
    return {
      baseline: g.guard.baseline?.['programs'] ?? null,
      now: g.renderer.info.programs?.length ?? 0,
      violations: g.guard.violations.length,
    };
  });
}

async function expectBaseline(game: GameDriver) {
  const p = await programs(game);
  expect(p.violations).toBe(0);
  expect(p.now).toBe(p.baseline);
}

async function expectOnScreen(game: GameDriver) {
  const r = await rays(game);
  expect(r.visible).toBe(true);
  expect(r.scale).toBeGreaterThan(1);
  expect(Math.abs(r.ndc.x)).toBeLessThan(1);
  expect(Math.abs(r.ndc.y)).toBeLessThan(1);
  expect(r.ndc.z).toBeLessThan(1);
  expect(r.behindPip).toBe(true);
  return r;
}

test('the rays show gold on a Win and fire on the Final Win, with no new program', async ({
  game,
}) => {
  test.slow(); // two levels walked, then a new run
  await game.boot(withLast(LEVEL_0, 1));
  await game.hazardsOff(true);
  expect((await rays(game)).visible).toBe(false);
  await expectBaseline(game);

  // Level 0's chest: an ordinary Win, gold, faded in after rayFadeMs.
  expect(await game.walk(routeMoves(LEVEL_0), { frames: 'last' })).toMatchObject({
    machine: 'leaving',
  });
  expect((await rays(game)).visible).toBe(false);
  await tickUntil(game, 'win');
  await game.advance(500);
  const gold = await expectOnScreen(game);
  expect(gold.tint).toBe('GOLD');
  // GOLD's hue: red over green over blue.
  expect(gold.colour.r).toBeGreaterThan(gold.colour.g);
  expect(gold.colour.g).toBeGreaterThan(gold.colour.b);
  await expectBaseline(game);

  // Through the iris to level 1: hidden again.
  await game.continueWin();
  expect(await tickUntil(game, 'playing')).toMatchObject({ levelIndex: 1 });
  expect((await rays(game)).visible).toBe(false);

  // Level 1's chest: the Final Win, fire.
  expect(await game.walk(routeMoves(LEVEL_1), { frames: 'last' })).toMatchObject({
    machine: 'leaving',
  });
  await tickUntil(game, 'win');
  await game.advance(500);
  expect(await game.snapshot()).toMatchObject({ final: true });
  const fire = await expectOnScreen(game);
  expect(fire.tint).toBe('FIRE');
  expect(fire.colour.g / fire.colour.r).toBeLessThan(gold.colour.g / gold.colour.r);
  await expectBaseline(game);

  // A key: a new run, the rays hidden, programs still at baseline.
  await game.continueWin();
  expect(await tickUntil(game, 'playing')).toMatchObject({ levelIndex: 0, tile: LEVEL_0.start });
  await game.advance(200);
  expect((await rays(game)).visible).toBe(false);
  await expectBaseline(game);
});
