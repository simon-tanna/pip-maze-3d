/**
 * M3 ticket 11: the Title and the crane. With the shell on and a pinned level 0, the camera
 * holds the drifting title shot over Pip through `player` and `title`; the Title shows PIP,
 * v2's bio and the active player's `Name · N GOLD`. On Enter the text fades (on sim time)
 * and the crane runs from the title shot to the chase rig's pose, which it reaches as
 * `descending` ends (driven by `advance()`). Under reduced motion the shot doesn't drift and the crane cuts.
 */
import { expect, LEVEL_0, test } from './fixtures/game';
import type { DevGameWindow, GameDriver } from './fixtures/game';

interface Vec {
  x: number;
  y: number;
  z: number;
}

interface CraneWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    camera: {
      position: Vec & { clone(): Vec };
      getWorldDirection(v: Vec): Vec;
    };
    cameraRig: { focus: { x: number; z: number } };
    look: {
      shell: {
        titleUp: number;
        titleBack: number;
        titleSide: number;
        titleDrift: number;
        titleDriftS: number;
        craneMs: number;
        textFadeMs: number;
      };
      camera: { up: number; back: number };
    };
  };
}

/** One frame's camera and what the spec says it should be. */
interface Frame {
  machine: string;
  t: number;
  since: number;
  position: Vec;
  forward: Vec;
  /** The title shot at this frame's sim time, over the hero's tile. */
  title: { position: Vec; target: Vec };
  /** The chase rig's pose this frame: its camera position and its focus on the floor. */
  rig: { position: Vec; target: Vec };
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

const TILE = 2;

/** Read the drawn frame: the camera, the title shot's formula and the rig's pose. */
function frame(game: GameDriver): Promise<Frame> {
  return game.page.evaluate(
    ({ start, tile }) => {
      const g = (window as unknown as CraneWindow).__game;
      const snap = g.sim.snapshot();
      const s = g.look.shell;
      const t = snap.simMs;
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const hx = start.col * tile + tile / 2;
      const hz = start.row * tile + tile / 2;
      const drift = reduced
        ? 0
        : s.titleDrift * Math.sin((2 * Math.PI * (t / 1000)) / s.titleDriftS);
      const x = hx - s.titleSide;
      const { focus } = g.cameraRig;
      const p = g.camera.position;
      const forward = g.camera.getWorldDirection(g.camera.position.clone());
      return {
        machine: snap.machine,
        t,
        since: snap.stateSinceMs,
        position: { x: p.x, y: p.y, z: p.z },
        forward: { x: forward.x, y: forward.y, z: forward.z },
        title: {
          position: { x: x + drift, y: s.titleUp, z: hz + s.titleBack },
          target: { x: x + drift / 2, y: 0, z: hz - 1 },
        },
        rig: {
          position: { x: focus.x, y: g.look.camera.up, z: focus.z + g.look.camera.back },
          target: { x: focus.x, y: 0, z: focus.z },
        },
      };
    },
    { start: LEVEL_0.start, tile: TILE },
  );
}

/** The camera stands at `pose.position` and looks along `pose.target − position`. */
function expectPose(f: Frame, pose: { position: Vec; target: Vec }, digits = 4) {
  expect(f.position.x).toBeCloseTo(pose.position.x, digits);
  expect(f.position.y).toBeCloseTo(pose.position.y, digits);
  expect(f.position.z).toBeCloseTo(pose.position.z, digits);
  const d = {
    x: pose.target.x - pose.position.x,
    y: pose.target.y - pose.position.y,
    z: pose.target.z - pose.position.z,
  };
  const n = Math.hypot(d.x, d.y, d.z);
  expect(f.forward.x).toBeCloseTo(d.x / n, digits);
  expect(f.forward.y).toBeCloseTo(d.y / n, digits);
  expect(f.forward.z).toBeCloseTo(d.z / n, digits);
}

function key(game: GameDriver, code: string) {
  return game.page.evaluate((code) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, cancelable: true }));
    return (window as unknown as DevGameWindow).__game.sim.snapshot().machine;
  }, code);
}

/** From empty storage the Player screen opens on name entry: type a name and confirm it. */
async function newProfile(game: GameDriver, name: string) {
  await game.page.locator('[data-screen="player"] input').fill(name);
  await game.page.keyboard.press('Enter');
  return (await game.snapshot()).machine;
}

function craneMs(game: GameDriver) {
  return game.page.evaluate(() => (window as unknown as CraneWindow).__game.look.shell.craneMs);
}

test('the title shot drifts over Pip, then the crane lands on the rig as descending ends', async ({
  game,
}) => {
  const { page } = game;
  await game.boot(LEVEL_0, { shell: true });
  await game.hazardsOff(true);

  // `player`: the title shot, drifting on sim time.
  await game.advance(0);
  const first = await frame(game);
  expect(first.machine).toBe('player');
  expectPose(first, first.title);
  await game.advance(6000);
  const drifted = await frame(game);
  expectPose(drifted, drifted.title);
  expect(Math.abs(drifted.position.x - first.position.x)).toBeGreaterThan(0.5);

  // `title`: the same shot, and the Title's copy.
  expect(await newProfile(game, 'Ana')).toBe('title');
  await game.advance(0);
  const title = page.locator('[data-screen="title"]');
  await expect(title).toBeVisible();
  await expect(title).toContainText('DOOM MAZE');
  await expect(title).toContainText('PIP');
  await expect(title.locator('.shell-bio-line')).toHaveText([
    'Adventurer.',
    'Driven by the potential',
    'to get rich.',
  ]);
  await expect(title.locator('.shell-player')).toHaveText('Ana · 10 GOLD');
  // In GOLD_LIGHT: the same computed colour as an element painted with `--gold-light`.
  const gold = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.color = 'var(--gold-light)';
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  await expect(title.locator('.shell-player')).toHaveCSS('color', gold);
  await expect(title).toContainText('ENTER TO DESCEND');
  expectPose(await frame(game), (await frame(game)).title);

  // Enter after the lock: `descending`. The crane starts on the title shot of that moment.
  await game.advance(200);
  expect(await key(game, 'Enter')).toBe('descending');
  await expect(title).toHaveAttribute('data-leaving', 'true'); // the text fades…
  await game.advance(0);
  const start = await frame(game);
  expect(start.machine).toBe('descending');
  expectPose(start, start.title);
  // …on sim time: paused, wall time doesn't move it.
  const fadeMs = await page.evaluate(
    () => (window as unknown as CraneWindow).__game.look.shell.textFadeMs,
  );
  await page.waitForTimeout(fadeMs + 100);
  await expect(title).toBeVisible();
  const opacity = () => title.evaluate((e) => Number(getComputedStyle(e).opacity));
  expect(await opacity()).toBeGreaterThan(0.9);
  await game.advance(fadeMs / 2);
  expect(await opacity()).toBeGreaterThan(0.3);
  expect(await opacity()).toBeLessThan(0.7);

  // Halfway through its length the ease-out cubic has covered 7/8 of the way: 1/8 is left.
  const ms = await craneMs(game);
  await game.advance(ms / 2 - fadeMs / 2);
  await expect(title).toBeHidden(); // …and is gone after textFadeMs
  const mid = await frame(game);
  expect(mid.machine).toBe('descending');
  const gap = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const left = gap(mid.position, mid.rig.position) / gap(start.title.position, mid.rig.position);
  expect(left).toBeGreaterThan(0.08);
  expect(left).toBeLessThan(0.17);

  // Run the crane out: its last frame is on the rig's pose, and `playing` keeps it.
  await game.page.evaluate(() => {
    const s = (window as unknown as DevGameWindow).__game.sim;
    for (let i = 0; i < 600 && s.snapshot().machine === 'descending'; i++) {
      s.advance(1, { render: false });
    }
  });
  await game.advance(0);
  const end = await frame(game);
  expect(end.machine).toBe('playing');
  expect(end.since - start.since).toBeGreaterThanOrEqual(ms);
  expectPose(end, end.rig);
});

test('the last frame of the crane is already on the rig’s pose', async ({ game }) => {
  await game.boot(LEVEL_0, { shell: true });
  await game.hazardsOff(true);
  await game.advance(200);
  expect(await newProfile(game, 'Ana')).toBe('title');
  await game.advance(200);
  expect(await key(game, 'Enter')).toBe('descending');
  // One tick short of the end: ease-out cubic leaves (1/54)³ of the way, far under a mm.
  const ms = await craneMs(game);
  await game.advance(ms - 17);
  const last = await frame(game);
  expect(last.machine).toBe('descending');
  expectPose(last, last.rig, 3);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the title shot holds still and the crane cuts to the rig', async ({ game, page }) => {
    await game.boot(LEVEL_0, { shell: true });
    await game.hazardsOff(true);
    await game.advance(0);
    const first = await frame(game);
    await game.advance(6000);
    const later = await frame(game);
    expectPose(later, later.title);
    expect(later.position.x).toBeCloseTo(first.position.x, 6);

    expect(await newProfile(game, 'Ana')).toBe('title');
    await game.advance(200);
    expect(await key(game, 'Enter')).toBe('descending');
    const title = page.locator('[data-screen="title"]');
    await expect(title).toBeHidden(); // no fade
    await expect(title).not.toHaveAttribute('data-leaving', 'true');
    await game.advance(0);
    expectPose(await frame(game), (await frame(game)).rig);
  });
});
