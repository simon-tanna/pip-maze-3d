/**
 * M2 tickets 11 and 17: level 4's mummy (ticket 11's greybox capsule, now ticket 17's skinned
 * model) kills and dies in the game.
 *
 * Level 4 (`LEVEL_4`) has one mummy, patrolling row 1 between columns 14 and 17. Column 13
 * runs south from the patrol's west end, past (13,3), to (13,5); row 5 runs east from there
 * to the flame at (15,5). So:
 *
 * - **Contact:** the hero walks (hazards off) to (13,1), in sight of the patrol, and hazards
 *   come back on. The mummy spots it, chases, and the contact kills (`cause.kind` mummy),
 *   flashing Pip `CURSE` (ticket 19).
 * - **Flame lure:** the hero (hazards off throughout, so it never dies) shows itself at
 *   (13,1), waits for the chase, backs down column 13 to (13,5), waits for the mummy to come
 *   down the column after it, then steps east onto the flame at (15,5). The mummy follows it
 *   onto the flame (the goal tile is exempt from its live-tile veto), and the flame kills it
 *   (`mummyDied.cause` flame); the model crumbles and hides.
 *
 * Both work from any phase of the patrol (headless search over 0–6 s of boot slack), so
 * neither depends on how many frames ran before `boot` paused the sim. Waits run in the
 * page, tick by tick, unrendered, until the condition or a limit.
 *
 * Both check the programs NFR (spec: State machine → Programs at boot): no rig-guard
 * violation, and programs at the post-boot baseline after the build, a hero death and a
 * mummy crumble. The memory journey (level 3 → 4 → restart) is the spec's memory NFR.
 */
import type { Page } from '@playwright/test';
import { isFair } from '../../src/core/generator';
import type { Level } from '../../src/core/generator';
import { expect, LEVEL_3, LEVEL_4, routeMoves, test, withLast } from './fixtures/game';
import type { DevGameWindow, GameDriver, Move, SimSnapshot } from './fixtures/game';

const TICK = 1000 / 60;
const GONE_MS = 270; // DEATH_TIMING.gone
const CRUMBLE_MS = 300; // look.mummy.crumbleMs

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
const SIGHT = { col: 13, row: 1 };
const FLAME = { col: 15, row: 5 };

type State = SimSnapshot['machine'];

interface Entry {
  type: string;
  levelMs: number;
  cause?: string;
  from?: { x: number; z: number };
  state?: string;
  position?: { x: number; z: number };
}

interface ObjectLike {
  visible: boolean;
  position: { x: number; z: number };
  scale: { x: number; y: number };
  getObjectByName(name: string): ObjectLike | undefined;
}

interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    machine: { state: State };
    renderer: {
      info: {
        programs: unknown[] | null;
        memory: { geometries: number; textures: number };
      };
    };
    guard: { baseline: { programs: number } | null; violations: unknown[] };
    level: Level | null;
    heroView: { fx(): { flash: number; flashColor: string; knockback: number } };
    mummies: {
      anchors(index: number): { eyes: { y: number } } | null;
      pose(index: number): { clip: string; eyeGlow: number } | null;
      group: {
        getObjectByName(name: string): ObjectLike | undefined;
      };
    };
    sim: DevGameWindow['__game']['sim'] & {
      advance(ms: number, opts?: { render?: boolean }): void;
    };
  };
  __e2e?: Entry[];
}

// Fill rate is what SwiftShader pays for: keep the canvas small.
test.use({ viewport: { width: 640, height: 400 } });

async function record(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as Win;
    const log: Entry[] = [];
    w.__e2e = log;
    const sim = w.__game.sim;
    const levelMs = () => sim.snapshot().levelMs;
    sim.on('died', (e) =>
      log.push({
        type: 'died',
        levelMs: levelMs(),
        cause: e.cause.kind,
        ...(e.cause.from ? { from: e.cause.from } : {}),
      }),
    );
    sim.on('mummyState', (e) => log.push({ type: 'mummyState', levelMs: e.atMs, state: e.state }));
    sim.on('mummyDied', (e) =>
      log.push({ type: 'mummyDied', levelMs: e.atMs, cause: e.cause, position: e.position }),
    );
  });
}

const recorded = (page: Page) => page.evaluate(() => (window as unknown as Win).__e2e ?? []);

type Until = 'died' | 'mummyDied' | 'chase' | 'mummyInColumn';

/**
 * Tick the sim (unrendered) until `what` holds or `limitMs` passes, then render one frame.
 * Returns whether it held.
 */
const until = (page: Page, what: Until, limitMs = 20_000) =>
  page.evaluate(
    ({ what, limitMs, tick }) => {
      const w = window as unknown as Win;
      const sim = w.__game.sim;
      const log = w.__e2e ?? [];
      const holds = () => {
        const m = sim.mummies()[0];
        switch (what) {
          case 'died':
            return log.some((e) => e.type === 'died');
          case 'mummyDied':
            return log.some((e) => e.type === 'mummyDied');
          case 'chase':
            return m?.state === 'chase';
          case 'mummyInColumn': // stepping down column 13 towards the hero at (13,5)
            return m?.to.col === 13 && m.to.row === 4;
        }
      };
      let ok = holds();
      for (let ms = 0; !ok && ms < limitMs; ms += tick) {
        sim.advance(tick, { render: false });
        ok = holds();
      }
      sim.advance(tick);
      return ok;
    },
    { what, limitMs, tick: TICK },
  );

/** Programs (live and the guard's post-boot baseline) and rig-guard violations. */
const rig = (page: Page) =>
  page.evaluate(() => {
    const g = (window as unknown as Win).__game;
    return {
      programs: g.renderer.info.programs?.length ?? 0,
      baseline: g.guard.baseline?.programs ?? null,
      violations: g.guard.violations.length,
    };
  });

const expectRigAtBaseline = async (page: Page) => {
  const r = await rig(page);
  expect(r.baseline).not.toBeNull();
  expect(r).toEqual({ programs: r.baseline, baseline: r.baseline, violations: 0 });
};

/** Mummy 0's model: how many it draws (0 or 1), and its height scale (0: hidden). */
const capsule = (page: Page) =>
  page.evaluate(() => {
    const slot = (window as unknown as Win).__game.mummies.group.getObjectByName('mummy_0');
    const body = slot?.getObjectByName('mummy_body');
    const shown = !!slot?.visible && (slot?.scale.x ?? 0) > 0;
    return { count: shown ? 1 : 0, scaleY: shown ? (body?.scale.y ?? -1) : 0 };
  });

test('a level-4 mummy kills the hero on contact (cause mummy), and the programs hold', async ({
  game,
}) => {
  const { page } = game;
  await game.boot(LEVEL_4);
  await record(page);
  await expectRigAtBaseline(page); // after the build
  expect(await capsule(page)).toMatchObject({ count: 1 });
  // The skinned model (ticket 17): patrolling, eyes lit under the bloom line, its eyes
  // read off the skeleton for the pops.
  const patrol = await page.evaluate(() => {
    const m = (window as unknown as Win).__game.mummies;
    return { pose: m.pose(0), eyes: m.anchors(0)?.eyes };
  });
  expect(patrol.pose?.eyeGlow).toBeCloseTo(1.85, 6);
  expect(['idle', 'walk']).toContain(patrol.pose?.clip);
  expect(patrol.eyes?.y).toBeGreaterThan(1.7);

  await game.hazardsOff(true);
  expect(await game.walk(TO_SIGHT, { frames: 'last' })).toMatchObject({ tile: SIGHT });
  // G rings the live mummy with its contact circle.
  await page.keyboard.press('g');
  await game.advance(1);
  const circle = await page.evaluate(() => {
    const c = (window as unknown as Win).__game.mummies.group.getObjectByName('mummy_contact_0');
    return { visible: c?.visible, x: c?.position.x, z: c?.position.z };
  });
  const at = await page.evaluate(() => (window as unknown as Win).__game.sim.mummies()[0]);
  expect(circle.visible).toBe(true);
  expect(at?.alive).toBe(true);
  await page.keyboard.press('g');
  await game.hazardsOff(false);

  expect(await until(page, 'died')).toBe(true);
  const log = await recorded(page);
  const died = log.filter((e) => e.type === 'died');
  expect(died).toEqual([expect.objectContaining({ cause: 'mummy' })]);
  // Ticket 19: the frame after the kill (inside the 80 ms hit flash) flashes Pip CURSE.
  expect(await page.evaluate(() => (window as unknown as Win).__game.heroView.fx())).toMatchObject({
    flashColor: 'CURSE',
    flash: 1.6,
  }); // look.hero.curseFlash
  // The kill records where the mummy was, within the contact distance of the hero's tile.
  const from = died[0]?.from;
  expect(from).toBeDefined();
  expect(
    Math.hypot((from?.x ?? NaN) - (SIGHT.col * 2 + 1), (from?.z ?? NaN) - (SIGHT.row * 2 + 1)),
  ).toBeLessThan(0.8);
  expect(log.map((e) => e.state).filter(Boolean)).toEqual(
    expect.arrayContaining(['alert', 'chase']),
  );
  expect(await game.snapshot()).toMatchObject({ tile: LEVEL_4.start, dying: true });
  expect(
    await page.evaluate(() => (window as unknown as Win).__game.sim.heroDeathCause()?.kind),
  ).toBe('mummy');

  await game.advance(GONE_MS + 100);
  expect(await game.snapshot()).toMatchObject({ tile: LEVEL_4.start, grace: true });
  await expectRigAtBaseline(page); // after a hero death
});

test('a mummy lured onto a live flame dies (cause flame), crumbles, and the programs hold', async ({
  game,
}) => {
  const { page } = game;
  await game.boot(LEVEL_4);
  await record(page);
  await expectRigAtBaseline(page);
  await game.hazardsOff(true); // the hero is bait: nothing kills it

  expect(await game.walk(TO_SIGHT, { frames: 'last' })).toMatchObject({ tile: SIGHT });
  expect(await until(page, 'chase')).toBe(true);
  expect(await game.walk([['south', 4]], { frames: 'last' })).toMatchObject({
    tile: { col: 13, row: 5 },
  });
  await until(page, 'mummyInColumn', 10_000); // usually; else it comes back for the hero
  expect(await game.walk([['east', 2]], { frames: 'last' })).toMatchObject({ tile: FLAME });

  expect(await until(page, 'mummyDied')).toBe(true);
  const deaths = (await recorded(page)).filter((e) => e.type === 'mummyDied');
  expect(deaths).toEqual([expect.objectContaining({ cause: 'flame' })]);
  // On the flame's tile (it may die mid-step onto it: the step takes the tile at its start).
  const pos = deaths[0]?.position;
  expect(
    Math.hypot((pos?.x ?? NaN) - (FLAME.col * 2 + 1), (pos?.z ?? NaN) - (FLAME.row * 2 + 1)),
  ).toBeLessThan(1);
  expect(await page.evaluate(() => (window as unknown as Win).__game.sim.mummies()[0]?.alive)).toBe(
    false,
  );
  expect((await recorded(page)).filter((e) => e.type === 'died')).toEqual([]);

  // The model crumbles (squashing), then hides.
  await game.advance(CRUMBLE_MS / 2);
  const mid = await capsule(page);
  expect(mid.count).toBe(1);
  expect(mid.scaleY).toBeGreaterThan(0);
  expect(mid.scaleY).toBeLessThan(1);
  await game.advance(CRUMBLE_MS);
  expect((await capsule(page)).scaleY).toBe(0);
  await expectRigAtBaseline(page); // after a mummy crumble
});

/** Advance in `chunk` ms steps (one render each) until the machine is in `state`. */
async function untilState(game: GameDriver, state: State, { limit = 4000, chunk = 200 } = {}) {
  for (let ms = 0; ms <= limit; ms += chunk) {
    const s = await game.snapshot();
    if (s.machine === state) return s;
    await game.advance(chunk);
  }
  throw new Error(`never reached ${state}`);
}

/** The level's fair route (start → key → key2 → chest), one step per move. */
function fairMoves(level: Level): Move[] {
  const fair = isFair(level);
  if (!fair.fair) throw new Error(`unfair level: ${fair.reason}`);
  const moves: Move[] = [];
  for (let i = 1; i < fair.route.length; i++) {
    const [c0 = 0, r0 = 0] = fair.route[i - 1] ?? [];
    const [c1 = 0, r1 = 0] = fair.route[i] ?? [];
    moves.push([c1 > c0 ? 'east' : c1 < c0 ? 'west' : r1 > r0 ? 'south' : 'north', 1]);
  }
  return moves;
}

const memory = (page: Page) =>
  page.evaluate(() => {
    const { geometries, textures } = (window as unknown as Win).__game.renderer.info.memory;
    return { geometries, textures };
  });

test('geometries and textures return to the baseline after a pinned level 3 → 4 → Final Win → 3', async ({
  game,
}) => {
  test.slow(); // levels 3 and 4, walked to their chests, then a new run
  const { page } = game;
  await game.boot(withLast(LEVEL_3, 4)); // the Final Win after level 4: a mummy level in the cycle
  await game.advance(100);
  const baseline = await memory(page);
  await game.hazardsOff(true);
  expect(await game.walk(routeMoves(LEVEL_3), { frames: 'last' })).toMatchObject({
    machine: 'leaving',
  });
  await game.continueWin();
  expect(await untilState(game, 'playing')).toMatchObject({ levelIndex: 4 });
  // Level 4 of this run is `levelSeed(LEVEL_3.seed, 4)`: walk its own fair route.
  const level = await page.evaluate(() => (window as unknown as Win).__game.level);
  if (!level) throw new Error('no level 4');
  expect(await game.walk(fairMoves(level), { frames: 'last' })).toMatchObject({
    machine: 'leaving',
  });
  expect(await game.continueWin()).toMatchObject({ final: true, machine: 'closing' });
  await untilState(game, 'playing');
  await game.advance(100);
  expect(await game.snapshot()).toMatchObject({ levelIndex: 3, machine: 'playing' });
  expect(await memory(page)).toEqual(baseline);
});
