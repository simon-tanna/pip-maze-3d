/**
 * M2 ticket 07: a wall spike kills the hero while it is up (ADR 0003: a floor spike in
 * every rule), and the hero respawns on the start tile with the key restored.
 *
 * Level 2's chest leg runs north through the wall spike at (35,6). This walks the route to
 * the key and the chest leg as far as (35,7), just south of it (hazards off), waits for
 * the spike's next go-live and steps north onto it. As in spikes-kill.spec.ts, a recorder
 * in the page logs the sim's events tick-exact, and the walk renders sparingly.
 */
import type { Page } from '@playwright/test';
import { chestLeg, expect, LEVEL_2, routeMoves, test } from './fixtures/game';
import type { DevGameWindow } from './fixtures/game';

const GONE_MS = 270; // DEATH_TIMING.gone
const TELEGRAPH_MS = 500; // HAZARD_TIMING.telegraph
const RISE_MS = 150; // HAZARD_TIMING.spikeRise
const SPIKE_CYCLE = 4800;

/** Level 2's wall spike on the chest leg, and the tile south of it. */
const SPIKE = { col: 35, row: 6 };
const BESIDE = { col: 35, row: 7 };
/** The chest leg's first 19 moves end on `BESIDE`; the 20th steps north through `SPIKE`. */
const KEY_TO_BESIDE_SPIKE = chestLeg(LEVEL_2).moves.slice(0, 19);

interface Entry {
  type: string;
  simMs: number;
  hazard?: string;
  tile?: { col: number; row: number };
}

interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    renderer: { info: { programs: unknown[] | null } };
    guard: { violations: unknown[] };
    pickups: { getObjectByName(name: string): { visible: boolean } | undefined };
    spikes: {
      group: {
        getObjectByName(name: string): { count: number } | undefined;
        children: { name: string; visible: boolean; position: { x: number; z: number } }[];
      };
    };
    sim: DevGameWindow['__game']['sim'] & {
      spikes(): {
        kind: string;
        axis?: string;
        tile: { col: number; row: number };
        phase: number;
        state: string;
      }[];
    };
  };
  __e2e?: Entry[];
}

test.use({ viewport: { width: 640, height: 400 } });

async function record(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as Win;
    const log: Entry[] = [];
    w.__e2e = log;
    const sim = w.__game.sim;
    sim.on('died', (e) =>
      log.push({ type: 'died', simMs: sim.snapshot().simMs, hazard: e.cause.kind, tile: e.tile }),
    );
    sim.on('hazardLive', (e) =>
      log.push({ type: 'hazardLive', simMs: sim.snapshot().simMs, hazard: e.type, tile: e.tile }),
    );
    for (const type of ['respawned', 'keyLost'] as const) {
      sim.on(type, () => log.push({ type, simMs: sim.snapshot().simMs }));
    }
  });
}

const recorded = (page: Page) => page.evaluate(() => (window as unknown as Win).__e2e ?? []);

const spikeAt = async (page: Page) => {
  const all = await page.evaluate(() => (window as unknown as Win).__game.sim.spikes());
  const s = all.find((x) => x.tile.col === SPIKE.col && x.tile.row === SPIKE.row);
  if (!s) throw new Error('no spike at the fixture tile');
  return s;
};

const rig = (page: Page) =>
  page.evaluate(() => {
    const g = (window as unknown as Win).__game;
    return { programs: g.renderer.info.programs?.length ?? 0, violations: g.guard.violations };
  });

test('stepping into an up wall spike on level 2: back on the start tile with the key restored', async ({
  game,
}) => {
  const { page } = game;
  await game.boot(LEVEL_2);
  await record(page);

  // The level’s wall spikes are drawn: two slot frames each.
  const all = await page.evaluate(() => (window as unknown as Win).__game.sim.spikes());
  const wallCount = all.filter((s) => s.kind === 'wallSpike').length;
  expect(wallCount).toBeGreaterThan(0);
  const drawn = await page.evaluate(
    () => (window as unknown as Win).__game.spikes.group.getObjectByName('spikes_wall')?.count,
  );
  expect(drawn).toBe(2 * wallCount);

  await game.hazardsOff(true);
  await game.walk(routeMoves(LEVEL_2, 'key'), { frames: 'last' });
  const beside = await game.walk(KEY_TO_BESIDE_SPIKE, { frames: 'last' });
  expect(beside).toMatchObject({ tile: BESIDE, keys: 1, dying: false });
  await game.hazardsOff(false);
  const before = await rig(page);

  // Wait for the spike's next go-live (entering `up`), plus a little.
  const spike = await spikeAt(page);
  expect(spike).toMatchObject({ kind: 'wallSpike', axis: 'ew' }); // walls west and east
  const upAt = TELEGRAPH_MS + RISE_MS;
  const t = beside.levelMs;
  const cycles = Math.max(0, Math.ceil((t - spike.phase - upAt) / SPIKE_CYCLE));
  const live = spike.phase + upAt + cycles * SPIKE_CYCLE;
  await game.advance(live - t + 50);
  expect((await spikeAt(page)).state).toBe('up');
  expect((await game.snapshot()).tile).toEqual(BESIDE); // the hero beside it is untouched

  // Step into it: the landing kills.
  await game.tap('north');
  await game.advance(130);
  expect(await game.snapshot()).toMatchObject({
    tile: LEVEL_2.start,
    facing: 'south',
    dying: true,
    keys: 0,
  });
  const keyShown = await page.evaluate(
    () => (window as unknown as Win).__game.pickups.getObjectByName('key_0')?.visible,
  );
  expect(keyShown).toBe(true);
  const log = await recorded(page);
  expect(log.filter((e) => e.type === 'died')).toEqual([
    expect.objectContaining({ hazard: 'wallSpike', tile: SPIKE }),
  ]);
  expect(log.map((e) => e.type)).toEqual(expect.arrayContaining(['hazardLive', 'keyLost']));
  expect(log.find((e) => e.type === 'hazardLive' && e.hazard === 'wallSpike')).toBeTruthy();

  // Respawn on the start tile; G shows the up spike's tile; the rig and programs hold.
  await game.advance(GONE_MS + 20);
  expect(await game.snapshot()).toMatchObject({ tile: LEVEL_2.start, grace: true });
  await page.keyboard.press('g');
  await game.advance(1);
  const truth = await page.evaluate(() =>
    (window as unknown as Win).__game.spikes.group.children
      .filter((c) => c.name.startsWith('spike_truth_') && c.visible)
      .map((c) => ({ x: c.position.x, z: c.position.z })),
  );
  expect(truth).toContainEqual({ x: SPIKE.col * 2 + 1, z: SPIKE.row * 2 + 1 });
  await page.keyboard.press('g');
  await game.advance(100);
  expect(await rig(page)).toEqual(before);
});
