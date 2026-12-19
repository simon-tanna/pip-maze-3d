/**
 * M3 ticket 10: the Player screen over `player-db` in `localStorage`. From empty storage
 * the shell boots on name entry; the name errors; a new profile goes to the Title with
 * 10 gold; a coin in play banks into it (the HUD's name tag and balance); a reload lists it
 * with 11 GOLD. Then the list: + NEW PLAYER, a taken name in another case, Esc back, and
 * ↑/↓ and W/S wrapping; a name typed with movement-key letters fills the field; and a
 * throwing `localStorage` getter still boots to a playable Player screen.
 */
import { expect, LEVEL_0, routeMoves, test } from './fixtures/game';
import type { DevGameWindow, GameDriver } from './fixtures/game';

interface PlayerWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    shell: {
      screen: string | null;
      player: string | null;
      balance: number;
      focus: number | 'name' | null;
      error: string | null;
    };
  };
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

const shell = (game: GameDriver) =>
  game.page.evaluate(() => (window as unknown as PlayerWindow).__game.shell);

/** Boot level 0 pinned with the shell on, past the Player lock (sim time). */
async function bootShell(game: GameDriver) {
  await game.boot(LEVEL_0.query, { shell: true });
  expect(await game.snapshot()).toMatchObject({ machine: 'player' });
  await game.hazardsOff(true);
  await game.advance(200);
}

test('empty storage → name entry; errors; a new profile with 10 gold; gold persists', async ({
  game,
}) => {
  test.slow(); // a reload
  const { page } = game;
  await bootShell(game);
  const screen = page.locator('[data-screen="player"]');
  const field = screen.locator('input');
  await expect(screen).toBeVisible();
  await expect(screen).toContainText('ENTER YOUR NAME');
  await expect(screen).toContainText('PRESS ENTER TO BEGIN');
  await expect(screen).not.toContainText('Esc: back to the list'); // nowhere to go back to
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute('maxlength', '16');
  await expect(field).toHaveAttribute('placeholder', 'Your name…');
  expect(await shell(game)).toMatchObject({ screen: 'player', player: null, focus: 'name' });

  // An empty name: the error, and nothing moves.
  await page.keyboard.press('Enter');
  await expect(screen.locator('.shell-error')).toHaveText('Enter a name');
  expect(await shell(game)).toMatchObject({ error: 'Enter a name' });
  expect(await game.snapshot()).toMatchObject({ machine: 'player' });
  // Esc with no saved profiles does nothing.
  await page.keyboard.press('Escape');
  await expect(field).toBeVisible();

  // A new profile: the Title, 10 gold.
  await field.fill('Ana');
  await page.keyboard.press('Enter');
  expect(await game.snapshot()).toMatchObject({ machine: 'title' });
  await game.advance(0);
  await expect(screen).toBeHidden();
  await expect(page.locator('[data-screen="title"]')).toBeVisible();
  await expect(page.locator('[data-screen="title"] .shell-player')).toHaveText('Ana · 10 GOLD');
  expect(await shell(game)).toMatchObject({ screen: 'title', player: 'Ana', balance: 10 });

  // Into play; a coin banks into the profile. The HUD's name tag and balance.
  await game.advance(200);
  await page.keyboard.press('Enter');
  for (let i = 0; (await game.snapshot()).machine !== 'playing'; i++) {
    expect(i).toBeLessThan(40);
    await game.advance(100);
  }
  await expect(page.locator('[data-hud="name"]')).toHaveText('Ana');
  await expect(page.locator('[data-hud="coin-count"]')).toHaveText('10');
  await game.walk(routeMoves(LEVEL_0, 'coin'));
  await game.advance(1500); // the coin's flight lands
  await expect(page.locator('[data-hud="coin-count"]')).toHaveText('11');
  expect(await shell(game)).toMatchObject({ balance: 11 });

  // A reload: the list, 11 GOLD, the focus on the first row.
  await bootShell(game);
  await expect(screen.locator('.shell-label')).toHaveText('SELECT PLAYER');
  await expect(screen.locator('.shell-row')).toHaveText(['ANA   11 GOLD', '+ NEW PLAYER']);
  await expect(screen).toContainText('↑ ↓ choose · Enter confirm');
  await expect(screen.locator('.shell-row[data-focused="true"]')).toHaveText('ANA   11 GOLD');
  expect(await shell(game)).toMatchObject({ screen: 'player', focus: 0, player: null });
});

test('the list: + NEW PLAYER, a taken name, Esc back, wrapping; WASD typed into the field', async ({
  game,
}) => {
  const { page } = game;
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'doom-maze-players',
      JSON.stringify({ Ana: { coin_balance: 34 }, Bo: { coin_balance: 10 } }),
    );
  });
  await bootShell(game);
  const screen = page.locator('[data-screen="player"]');
  const rows = screen.locator('.shell-row');
  const focused = screen.locator('.shell-row[data-focused="true"]');
  await expect(rows).toHaveText(['ANA   34 GOLD', 'BO   10 GOLD', '+ NEW PLAYER']);

  // ↑/↓ and W/S wrap both ways.
  const focusAfter = async (code: string) => {
    await page.keyboard.press(code);
    return (await shell(game)).focus;
  };
  expect(await focusAfter('ArrowUp')).toBe(2);
  expect(await focusAfter('ArrowDown')).toBe(0);
  expect(await focusAfter('KeyW')).toBe(2);
  expect(await focusAfter('KeyS')).toBe(0);
  expect(await focusAfter('KeyS')).toBe(1);
  await expect(focused).toHaveText('BO   10 GOLD');
  expect(await game.snapshot()).toMatchObject({ machine: 'player', tile: LEVEL_0.start });

  // + NEW PLAYER: name entry, with the hint back.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  const field = screen.locator('input');
  await expect(field).toBeFocused();
  await expect(screen).toContainText('Esc: back to the list');

  // A taken name in another case.
  await field.fill('aNA');
  await page.keyboard.press('Enter');
  await expect(screen.locator('.shell-error')).toHaveText('Name already taken');
  expect(await game.snapshot()).toMatchObject({ machine: 'player' });
  // The error goes after 1500 ms.
  await expect(screen.locator('.shell-error')).toHaveCount(0, { timeout: 3000 });

  // Letters that are also movement keys fill the field; Pip doesn't move.
  await field.fill('');
  await page.keyboard.type('wasd WASD');
  await expect(field).toHaveValue('wasd WASD');
  await game.advance(500);
  expect(await game.snapshot()).toMatchObject({
    machine: 'player',
    tile: LEVEL_0.start,
    moving: false,
  });

  // Esc: back to the list, on the first row.
  await page.keyboard.press('Escape');
  await expect(rows).toHaveCount(3);
  await expect(focused).toHaveText('ANA   34 GOLD');

  // Confirm a saved profile: the Title, with its gold.
  await page.keyboard.press('Enter');
  expect(await game.snapshot()).toMatchObject({ machine: 'title' });
  expect(await shell(game)).toMatchObject({ screen: 'title', player: 'Ana', balance: 34 });
});

test('a throwing localStorage getter still boots to a playable Player screen', async ({ game }) => {
  const { page } = game;
  const warnings: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'warning') warnings.push(m.text());
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
  });
  await bootShell(game);
  const field = page.locator('[data-screen="player"] input');
  await expect(field).toBeFocused();
  await field.fill('Bo');
  await page.keyboard.press('Enter');
  expect(await game.snapshot()).toMatchObject({ machine: 'title' });
  expect(await shell(game)).toMatchObject({ player: 'Bo', balance: 10 });
  expect(warnings.filter((w) => w.includes('[player-db]'))).toHaveLength(1);
});
