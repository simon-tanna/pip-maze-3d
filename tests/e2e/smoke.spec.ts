import { expect, test } from '@playwright/test';

test('boots and renders a WebGL canvas', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/'); // shell-on on purpose (no withShellOff): it proves the shell boots
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  // From ticket 09, data-ready means the game first takes input: the Player screen is up.
  await expect(page.locator('[data-screen="player"]')).toBeVisible();

  const hasWebGL = await page
    .locator('#game canvas')
    .evaluate((c: HTMLCanvasElement) => !!(c.getContext('webgl2') ?? c.getContext('webgl')));
  expect(hasWebGL).toBe(true);
  expect(errors).toEqual([]);
});
