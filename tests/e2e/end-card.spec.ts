/**
 * M2 ticket 03: the run ends after level 4. A pinned `?level=4` boot walks the shared
 * route to the chest (under `hazardsOff`: its legs cross flames, blades and a spike),
 * the iris closes on the end card, and a fresh key restarts the pinned level.
 *
 * As in chest-transition.spec.ts, the long walk renders only its last step and waits
 * advance in chunks: SwiftShader frames get slow once a level has been walked.
 */
import { chestLeg, expect, LEVEL_4, routeMoves, test, withLast } from './fixtures/game';
import type { DevGameWindow, GameDriver, SimSnapshot } from './fixtures/game';

type State = SimSnapshot['machine'];

interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    run: { base: number; level: number; seed: number; pinned: boolean };
  };
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

/** Advance in `chunk` ms steps (one render each) until the machine is in `state`. */
async function untilState(game: GameDriver, state: State, { limit = 4000, chunk = 200 } = {}) {
  for (let ms = 0; ms <= limit; ms += chunk) {
    const s = await game.snapshot();
    if (s.machine === state) return s;
    await game.advance(chunk);
  }
  throw new Error(`never reached ${state}`);
}

test('level 4’s chest shows the end card; a fresh key restarts the pinned level 4', async ({
  game,
}) => {
  test.slow(); // a full level-4 walk, then a restart
  const { page } = game;
  await game.boot(withLast(LEVEL_4, 4)); // the run goes on past level 4 now
  await expect(page.locator('[data-hud="chamber"]')).toHaveText('CHAMBER 5');
  await expect(page.locator('[data-hud="key-slot"]')).toHaveCount(2);

  await game.hazardsOff(true);
  const done = await game.walk(routeMoves(LEVEL_4), { frames: 'last' });
  expect(done).toMatchObject({ tile: chestLeg(LEVEL_4).tile, machine: 'leaving', keys: 2 });
  const coins = LEVEL_4.legs.filter((l) => l.to === 'coin').length;
  expect(done.coins).toBe(coins);

  await untilState(game, 'ended');
  expect(await game.snapshot()).toMatchObject({ levelIndex: 4, keys: 0, coins });
  const card = page.locator('[data-screen="ended"]');
  await expect(card).toContainText('END OF SLICE');
  await expect(card).toContainText(`COINS ${coins}`);
  await expect(card).toContainText('PRESS ANY KEY');

  // A fresh press restarts the pinned level with the same seed; it never walks.
  await game.press('south');
  expect((await game.snapshot()).machine).toBe('building');
  await expect(card).toHaveCount(0);
  await untilState(game, 'playing');
  expect(await game.snapshot()).toMatchObject({ levelIndex: 4, tile: LEVEL_4.start, keys: 0 });
  expect(await page.evaluate(() => (window as unknown as Win).__game.run)).toMatchObject({
    pinned: true,
    level: 4,
    seed: LEVEL_4.seed,
  });
  await game.release('south');
});
