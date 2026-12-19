/**
 * M3 ticket 08: the Win replaces the end card. A pinned `?level=4&last=4` boot walks the
 * shared route to the chest (under `hazardsOff`: its legs cross flames, blades and a spike),
 * and the Final Win follows: a key inside its 1 s lock does nothing, a key after it closes
 * the iris on the chest, and the pinned level 4 is rebuilt as a new run (the run's coin
 * count back to 0). Programs stay at the post-boot baseline throughout.
 *
 * As in chest-transition.spec.ts, the long walk renders only its last step and waits
 * advance in chunks: SwiftShader frames get slow once a level has been walked.
 */
import { chestLeg, expect, LEVEL_4, routeMoves, test, withLast } from './fixtures/game';
import type { DevGameWindow, GameDriver, SimSnapshot } from './fixtures/game';

type State = SimSnapshot['machine'];

interface FinalWinWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    run: { base: number; level: number; seed: number; pinned: boolean };
    guard: { baseline: Record<string, number> | null; violations: unknown[] };
    renderer: { info: { programs: unknown[] | null } };
  };
}

interface Vec3 {
  toArray(): number[];
  clone(): Vec3;
}

/** The handles the push-in's check reads. */
interface PushWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    camera: { position: Vec3; getWorldDirection(target: Vec3): Vec3 };
    hero: { position: Vec3 };
    shellCamera: { overriding: boolean };
    look: { shell: { pushUp: number; pushBack: number; pushLookY: number } };
  };
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

const TICK_MS = 1000 / 60;

/** Advance in `chunk` ms steps (one render each) until the machine is in `state`. */
async function untilState(game: GameDriver, state: State, { limit = 4000, chunk = 200 } = {}) {
  for (let ms = 0; ms <= limit; ms += chunk) {
    const s = await game.snapshot();
    if (s.machine === state) return s;
    await game.advance(chunk);
  }
  throw new Error(`never reached ${state}`);
}

/** Advance one unrendered tick at a time until the machine is in `state`. */
function tickUntil(game: GameDriver, state: State) {
  return game.page.evaluate((state) => {
    const s = (window as unknown as DevGameWindow).__game.sim;
    for (let i = 0; s.snapshot().machine !== state; i++) {
      if (i > 600) throw new Error(`never reached ${state}`);
      s.advance(1, { render: false });
    }
    return s.snapshot();
  }, state);
}

/** A fresh Enter keydown on the window: what a player's key sends. */
function pressEnter(game: GameDriver) {
  return game.page.evaluate(() => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', cancelable: true }),
    );
    return (window as unknown as DevGameWindow).__game.sim.snapshot();
  });
}

function programs(game: GameDriver) {
  return game.page.evaluate(() => {
    const g = (window as unknown as FinalWinWindow).__game;
    return {
      baseline: g.guard.baseline?.['programs'] ?? null,
      now: g.renderer.info.programs?.length ?? 0,
      violations: g.guard.violations.length,
    };
  });
}

test('level 4’s chest is the Final Win: locked for 1 s, then a key rebuilds the pinned level 4 as a new run', async ({
  game,
}) => {
  test.slow(); // a full level-4 walk, then a new run
  const { page } = game;
  await game.boot(withLast(LEVEL_4, 4));
  await expect(page.locator('[data-hud="chamber"]')).toHaveText('CHAMBER 5');
  const screen = page.locator('[data-screen="win"]');
  await expect(screen).toBeHidden();

  await game.hazardsOff(true);
  const done = await game.walk(routeMoves(LEVEL_4), { frames: 'last' });
  expect(done).toMatchObject({ tile: chestLeg(LEVEL_4).tile, machine: 'leaving', keys: 2 });
  const coins = LEVEL_4.legs.filter((l) => l.to === 'coin').length;
  expect(done.coins).toBe(coins);

  const win = await tickUntil(game, 'win');
  expect(win).toMatchObject({ levelIndex: 4, final: true, winLocked: true, coins });
  await game.advance(0); // draw the Win
  await expect(screen).toBeVisible();
  await expect(screen).toHaveAttribute('data-final', 'true');
  // Ticket 12: the Final Win's copy and the run's tally (the dev guest's balance is this run's
  // gold, on a fresh boot). Its prompt waits for the lock.
  await expect(screen.locator('[data-win="headline"]')).toHaveText('THE TEMPLE IS YOURS');
  await expect(screen.locator('[data-win="subline"]')).toHaveText('Every chamber cleared.');
  await expect(screen.locator('[data-win="tally"]')).toHaveText(
    `${coins} GOLD THIS RUN · ${coins} GOLD TOTAL`,
  );
  const prompt = screen.locator('[data-win="prompt"]');
  await expect(prompt).toBeHidden();

  // A key inside the lock does nothing, and uses nothing up.
  expect(await pressEnter(game)).toMatchObject({ machine: 'win', winLocked: true });
  await game.page.evaluate((ms) => {
    (window as unknown as DevGameWindow).__game.sim.advance(ms, { render: false });
  }, 59 * TICK_MS); // tick 59: 983 ms
  expect(await pressEnter(game)).toMatchObject({ machine: 'win', winLocked: true });
  await game.advance(0);
  await expect(prompt).toBeHidden();
  await game.advance(1); // tick 60: 1000 ms
  const unlocked = await game.snapshot();
  expect(unlocked).toMatchObject({ machine: 'win', winLocked: false });
  expect(unlocked.simMs - unlocked.stateSinceMs).toBeCloseTo(1000, 6);
  await expect(prompt).toBeVisible();
  await expect(prompt).toHaveText('PRESS ANY KEY TO PLAY AGAIN');

  // The push-in has ended (pushMs < 1 s): the camera stands over Pip, looking down at him.
  const shot = await page.evaluate(() => {
    const g = (window as unknown as PushWindow).__game;
    const dir = g.camera.getWorldDirection(g.camera.position.clone());
    return {
      camera: g.camera.position.toArray(),
      forward: dir.toArray(),
      hero: g.hero.position.toArray(),
      overriding: g.shellCamera.overriding,
      s: g.look.shell,
    };
  });
  const [hx = NaN, , hz = NaN] = shot.hero;
  const { pushUp, pushBack, pushLookY } = shot.s;
  expect(shot.overriding).toBe(true);
  expect(shot.camera[0]).toBeCloseTo(hx, 6);
  expect(shot.camera[1]).toBeCloseTo(pushUp, 6);
  expect(shot.camera[2]).toBeCloseTo(hz + pushBack, 6);
  const len = Math.hypot(pushLookY - pushUp, pushBack);
  expect(shot.forward[0]).toBeCloseTo(0, 6);
  expect(shot.forward[1]).toBeCloseTo((pushLookY - pushUp) / len, 6);
  expect(shot.forward[2]).toBeCloseTo(-pushBack / len, 6);

  // A key after the lock closes the iris on the chest, and the arrows never walk.
  const closing = await game.continueWin();
  expect(closing).toMatchObject({ machine: 'closing', tile: chestLeg(LEVEL_4).tile });
  await expect(screen).toBeHidden();

  await untilState(game, 'playing');
  expect(await game.snapshot()).toMatchObject({
    levelIndex: 4,
    tile: LEVEL_4.start,
    keys: 0,
    coins: 0, // a new run: its coin count starts again
  });
  // The HUD shows the dev guest's balance (ticket 09), which carries into the new run.
  await expect(page.locator('[data-hud="coin-count"]')).toHaveText(String(coins));
  expect(await page.evaluate(() => (window as unknown as FinalWinWindow).__game.run)).toMatchObject(
    { pinned: true, level: 4, seed: LEVEL_4.seed },
  );
  const p = await programs(game);
  expect(p).toMatchObject({ violations: 0 });
  expect(p.now).toBe(p.baseline);
});
