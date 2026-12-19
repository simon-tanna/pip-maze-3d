/**
 * M2 ticket 03: level 3's two keys at v2 parity. Two HUD key slots; key 2 appears only
 * once key 1 is collected; a flame death while holding key 1 puts key 1 back on its tile
 * and hides key 2 again; then both keys, in order, open the chest.
 *
 * Walks run under `hazardsOff` (the key leg crosses a floor spike, lethal from ticket 04)
 * and hazards go live only for the flame death, beside the flame. As in
 * flames-kill.spec.ts, an in-page recorder logs the sim's events tick-exact.
 */
import type { Page } from '@playwright/test';
import { chestLeg, expect, LEVEL_3, routeMoves, test } from './fixtures/game';
import type { DevGameWindow, GameDriver, SimSnapshot } from './fixtures/game';

const TELEGRAPH_MS = 500; // HAZARD_TIMING.telegraph
const FLAME_CYCLE = 4500;
const GRACE_END_MS = 270 + 1000; // DEATH_TIMING.gone + graceMs
const FLY_MS = 450; // look.hud.flyMs

type State = SimSnapshot['machine'];

interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    pickups: { getObjectByName(name: string): { visible: boolean } | undefined };
  };
  __e2e?: string[];
}

test.use({ viewport: { width: 640, height: 400 } });

async function record(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as Win;
    const log: string[] = [];
    w.__e2e = log;
    const sim = w.__game.sim;
    const at = (t: { col: number; row: number }) => `${t.col},${t.row}`;
    sim.on('key', (e) => log.push(`key${e.index}@${at(e.tile)}`));
    sim.on('keyRevealed', (e) => log.push(`revealed${e.index}@${at(e.tile)}`));
    sim.on('keyLost', (e) => log.push(`lost${e.index}@${at(e.tile)}`));
    sim.on('keyHidden', (e) => log.push(`hidden${e.index}@${at(e.tile)}`));
    sim.on('died', (e) => log.push(`died:${e.cause.kind}`));
    sim.on('chestOpened', () => log.push('chestOpened'));
  });
}

/** The events recorded since the last call. */
async function drain(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as Win;
    return (w.__e2e ?? []).splice(0);
  });
}

/** Whether key `i`'s model is shown (the view syncs on each render). */
const keyShown = (page: Page, i: number) =>
  page.evaluate(
    (i) => (window as unknown as Win).__game.pickups.getObjectByName(`key_${i}`)?.visible,
    i,
  );

const slots = (page: Page) => page.locator('[data-hud="key-slot"]');

async function untilState(game: GameDriver, state: State, { limit = 4000, chunk = 200 } = {}) {
  for (let ms = 0; ms <= limit; ms += chunk) {
    const s = await game.snapshot();
    if (s.machine === state) return s;
    await game.advance(chunk);
  }
  throw new Error(`never reached ${state}`);
}

test('level 3: two slots; key 2 after key 1; a death holding key 1 restores it and hides key 2; both keys open the chest', async ({
  game,
}) => {
  test.slow(); // level 3 walked twice
  const { page } = game;
  const key1 = LEVEL_3.legs.find((l) => l.to === 'key')?.tile;
  const key2 = LEVEL_3.legs.find((l) => l.to === 'key2')?.tile;
  const detour = LEVEL_3.keyToFlame;
  if (!key1 || !key2 || !detour) throw new Error('LEVEL_3 fixture incomplete');
  const k1 = `${key1.col},${key1.row}`;
  const k2 = `${key2.col},${key2.row}`;

  await game.boot(LEVEL_3);
  await record(page);
  await expect(page.locator('[data-hud="chamber"]')).toHaveText('CHAMBER 4');
  await expect(slots(page)).toHaveCount(2);
  await game.advance(1);
  expect([await keyShown(page, 0), await keyShown(page, 1)]).toEqual([true, false]);

  // Key 1: key 2 is revealed on its tile.
  await game.hazardsOff(true);
  const atKey = await game.walk(routeMoves(LEVEL_3, 'key'), { frames: 'last' });
  expect(atKey).toMatchObject({ tile: key1, keys: 1 });
  expect(await drain(page)).toEqual([`key0@${k1}`, `revealed1@${k2}`]);
  await game.advance(FLY_MS);
  expect([await keyShown(page, 0), await keyShown(page, 1)]).toEqual([false, true]);
  await expect(slots(page).nth(0)).toHaveAttribute('data-filled', 'true');
  await expect(slots(page).nth(1)).toHaveAttribute('data-filled', 'false');

  // Beside the flame, hazards live: wait for its go-live, then step on.
  const beside = await game.walk(detour.moves);
  expect(beside).toMatchObject({ keys: 1, dying: false });
  await game.hazardsOff(false);
  const flame = (await page.evaluate(() => (window as unknown as Win).__game.sim.flames())).find(
    (f) => f.tile.col === detour.flame.col && f.tile.row === detour.flame.row,
  );
  if (!flame) throw new Error('no flame at the fixture tile');
  const cycles = Math.max(
    0,
    Math.ceil((beside.levelMs - flame.phase - TELEGRAPH_MS) / FLAME_CYCLE),
  );
  const live = flame.phase + TELEGRAPH_MS + cycles * FLAME_CYCLE;
  await game.advance(live - beside.levelMs + 50);
  await game.tap(detour.step);
  await game.advance(130);
  expect(await game.snapshot()).toMatchObject({ tile: LEVEL_3.start, dying: true, keys: 0 });
  expect(await drain(page)).toEqual(['died:flame', `hidden1@${k2}`, `lost0@${k1}`]);
  expect([await keyShown(page, 0), await keyShown(page, 1)]).toEqual([true, false]);
  await expect(slots(page).nth(0)).toHaveAttribute('data-filled', 'false');

  // Respawn, then both keys in order and the chest.
  await game.advance(GRACE_END_MS + 50);
  expect(await game.snapshot()).toMatchObject({ dying: false, grace: false });
  await game.hazardsOff(true);
  const both = await game.walk(routeMoves(LEVEL_3, 'key2'), { frames: 'last' });
  expect(both).toMatchObject({ tile: key2, keys: 2 });
  expect(await drain(page)).toEqual([`key0@${k1}`, `revealed1@${k2}`, `key1@${k2}`]);
  await game.advance(FLY_MS);
  expect([await keyShown(page, 0), await keyShown(page, 1)]).toEqual([false, false]);
  await expect(slots(page).nth(0)).toHaveAttribute('data-filled', 'true');
  await expect(slots(page).nth(1)).toHaveAttribute('data-filled', 'true');

  const rest = LEVEL_3.legs.slice(LEVEL_3.legs.findIndex((l) => l.to === 'key2') + 1);
  const done = await game.walk(
    rest.flatMap((l) => l.moves),
    { frames: 'last' },
  );
  expect(done).toMatchObject({ tile: chestLeg(LEVEL_3).tile, machine: 'leaving', keys: 2 });
  expect(await drain(page)).toEqual(['chestOpened']);
  await game.continueWin();
  await untilState(game, 'playing');
  expect((await game.snapshot()).levelIndex).toBe(4);
});
