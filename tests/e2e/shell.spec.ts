/**
 * M3 ticket 09: the shell states. With the shell on (no `?shell=off`), a pinned `?last=1`
 * boot lands on the Player screen (name entry, from empty storage: ticket 10), then the
 * Title, then the crane (`descending`) into play. Arrow keys don't move Pip there, and the HUD hides. Level 0 to
 * its chest, its Win, level 1 to the Final Win, and a key: the pinned level 0 is rebuilt as
 * a new run and the machine stops on the Title, with programs at the post-boot baseline
 * throughout. Walks run under `hazardsOff(true)`.
 */
import { expect, LEVEL_0, LEVEL_1, routeMoves, test, withLast } from './fixtures/game';
import type { DevGameWindow, GameDriver, SimSnapshot } from './fixtures/game';

type State = SimSnapshot['machine'];

interface ShellWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    run: { base: number; level: number; seed: number; pinned: boolean };
    guard: { baseline: Record<string, number> | null; violations: unknown[] };
    renderer: { info: { programs: unknown[] | null } };
    shell: { screen: string | null; player: string | null; balance: number };
    players: { all(): { name: string; coins: number }[] };
  };
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

/** Advance one unrendered tick at a time until the machine is in `state` (catches `building`). */
function tickUntil(game: GameDriver, state: State, limit = 3600) {
  return game.page.evaluate(
    ([state, limit]) => {
      const s = (window as unknown as DevGameWindow).__game.sim;
      for (let i = 0; s.snapshot().machine !== state; i++) {
        if (i > limit) throw new Error(`never reached ${state}`);
        s.advance(1, { render: false });
      }
      s.advance(0); // draw it
      return s.snapshot();
    },
    [state, limit] as const,
  );
}

/** A fresh keydown on the window: what a player's key sends. */
function key(game: GameDriver, code: string) {
  return game.page.evaluate((code) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, cancelable: true }));
    return (window as unknown as DevGameWindow).__game.sim.snapshot();
  }, code);
}

function programs(game: GameDriver) {
  return game.page.evaluate(() => {
    const g = (window as unknown as ShellWindow).__game;
    return {
      baseline: g.guard.baseline?.['programs'] ?? null,
      now: g.renderer.info.programs?.length ?? 0,
      violations: g.guard.violations.length,
    };
  });
}

/** The HUD layer's computed visibility (its box is empty: its panels are positioned). */
function hudShown(game: GameDriver) {
  return game.page.locator('.hud').evaluate((el) => getComputedStyle(el).visibility === 'visible');
}

async function expectBaseline(game: GameDriver) {
  const p = await programs(game);
  expect(p.violations).toBe(0);
  expect(p.now).toBe(p.baseline);
}

/** The arrows (pressed and released) don't move Pip; the HUD stays hidden. */
async function arrowsInert(game: GameDriver) {
  const before = await game.snapshot();
  for (const dir of ['north', 'east', 'south', 'west'] as const) {
    await game.press(dir);
    await game.advance(50);
    await game.release(dir);
  }
  const after = await game.snapshot();
  expect(after.tile).toEqual(before.tile);
  expect(after.moving).toBe(false);
  expect(await hudShown(game)).toBe(false);
}

test('boot → Player → Title → crane → play; the Final Win returns to the Title', async ({
  game,
}) => {
  test.slow(); // two levels walked, then a new run
  const { page } = game;
  await game.boot(withLast(LEVEL_0, 1), { shell: true });
  const player = page.locator('[data-screen="player"]');
  const title = page.locator('[data-screen="title"]');
  const win = page.locator('[data-screen="win"]');

  // data-ready: the machine has just reached `player`, the Player screen up.
  expect(await game.snapshot()).toMatchObject({ machine: 'player', levelIndex: 0 });
  await game.hazardsOff(true);
  await game.advance(0);
  await expect(player).toBeVisible();
  await expect(title).toBeHidden();
  expect(await page.evaluate(() => (window as unknown as ShellWindow).__game.shell)).toMatchObject({
    screen: 'player',
    player: null,
    balance: 0,
  });
  await arrowsInert(game);
  await expectBaseline(game);

  // A new profile (empty storage: name entry), confirmed after the Player lock: the Title.
  await game.advance(200);
  await player.locator('input').fill('Ana');
  await page.keyboard.press('Enter');
  expect(await game.snapshot()).toMatchObject({ machine: 'title' });
  await game.advance(0);
  await expect(player).toBeHidden();
  await expect(title).toBeVisible();
  await arrowsInert(game);

  // Enter after the Title lock: the crane, then play.
  await game.advance(200);
  expect(await key(game, 'Enter')).toMatchObject({ machine: 'descending' });
  // The Title's text fades on sim time: step past `textFadeMs` (still inside the crane).
  await game.advance(
    await page.evaluate(
      () =>
        (window as unknown as { __game: { look: { shell: { textFadeMs: number } } } }).__game.look
          .shell.textFadeMs,
    ),
  );
  await expect(title).toBeHidden();
  await arrowsInert(game);
  const playing = await tickUntil(game, 'playing');
  expect(playing.tile).toEqual(LEVEL_0.start);
  expect(await hudShown(game)).toBe(true);
  await expectBaseline(game);

  // Level 0 to its chest, its Win (ticket 12's copy, its prompt up through the 200 ms lock),
  // and level 1.
  expect(await game.walk(routeMoves(LEVEL_0), { frames: 'last' })).toMatchObject({
    machine: 'leaving',
  });
  await tickUntil(game, 'win');
  await game.advance(0);
  await expect(win).toBeVisible();
  await expect(win).toHaveAttribute('data-final', 'false');
  await expect(win.locator('[data-win="headline"]')).toHaveText('CHAMBER 1 CLEARED');
  await expect(win.locator('[data-win="subline"]')).toHaveText('You found the treasure!');
  await expect(win.locator('[data-win="tally"]')).toBeHidden();
  await expect(win.locator('[data-win="prompt"]')).toHaveText('PRESS ANY KEY TO CONTINUE');
  await expect(win.locator('[data-win="prompt"]')).toBeVisible();
  await game.continueWin();
  expect(await tickUntil(game, 'playing')).toMatchObject({ levelIndex: 1, tile: LEVEL_1.start });
  await expectBaseline(game);

  // Level 1 to the Final Win, and a key.
  expect(await game.walk(routeMoves(LEVEL_1), { frames: 'last' })).toMatchObject({
    machine: 'leaving',
  });
  await tickUntil(game, 'win');
  expect(await game.snapshot()).toMatchObject({ final: true });
  await game.advance(1000); // past the Final Win's lock
  await expect(win).toBeVisible();
  await expect(win.locator('[data-win="headline"]')).toHaveText('THE TEMPLE IS YOURS');
  // A coin on each level; the profile's 10 to start, plus the two.
  await expect(win.locator('[data-win="tally"]')).toHaveText('2 GOLD THIS RUN · 12 GOLD TOTAL');
  await expect(win.locator('[data-win="prompt"]')).toHaveText('PRESS ANY KEY TO PLAY AGAIN');
  await game.continueWin();
  const back = await tickUntil(game, 'title');
  // The new run starts at `descending` (onRunStart): until then the count is the last run's.
  expect(back).toMatchObject({ levelIndex: 0, tile: LEVEL_0.start, coins: 2 });
  expect(await page.evaluate(() => (window as unknown as ShellWindow).__game.shell)).toMatchObject({
    screen: 'title',
    player: 'Ana',
    balance: 12,
  });
  await expect(title).toBeVisible();
  await expect(player).toBeHidden();
  await expect(win).toBeHidden();
  expect(await hudShown(game)).toBe(false);
  expect(await page.evaluate(() => (window as unknown as ShellWindow).__game.run)).toMatchObject({
    pinned: true,
    level: 0,
    seed: LEVEL_0.seed,
  });
  await arrowsInert(game);
  await expectBaseline(game);

  // Descend again: the new run's count starts from 0; the balance carries.
  await game.advance(200);
  expect(await key(game, 'Space')).toMatchObject({ machine: 'descending', coins: 0 });
  expect(await tickUntil(game, 'playing')).toMatchObject({ levelIndex: 0, coins: 0 });
  await expect(page.locator('[data-hud="coin-count"]')).toHaveText('12');
  await expectBaseline(game);
});
