/**
 * M2 ticket 13's game-camera captures of the floor spike (level 2, the shared fixture
 * seed): `CAPTURE=1 pnpm test:e2e spike-captures` writes `docs/art/m2/13-*.png`. Skipped
 * otherwise.
 *
 * The hero walks (hazards off, which leaves the clock running) to the tile north of the
 * spike at (25,9), as `spikes-kill.spec.ts` does. Each shot advances the paused sim to a
 * point in that spike's cycle and screenshots the canvas with the dev panel and readout
 * hidden. Then the hero walks on along the chest leg to (31,9), with both of the level's
 * floor spikes in frame, and the last two shots put (25,9) off while (33,10) is up, and
 * the other way round: off must read cold and safe beside an up tile.
 */
import type { Page } from '@playwright/test';
import { chestLeg, expect, LEVEL_2, LEVEL_3, routeMoves, test } from './fixtures/game';
import type { DevGameWindow, Move } from './fixtures/game';

const TELEGRAPH_MS = 500;
const RISE_MS = 150;
const UP_MS = 2000;
const SPIKE_CYCLE = 4800;
const NEAR = { col: 25, row: 9 };
const FAR = { col: 33, row: 10 };
const BESIDE = { col: 25, row: 8 };
const KEY_TO_BESIDE_SPIKE: Move[] = [
  ['west', 2],
  ['north', 4],
  ['east', 4],
  ['south', 4],
  ['east', 2],
  ['north', 4],
  ['east', 2],
  ['south', 6],
  ['east', 2],
  ['south', 1],
];
/** Back onto the chest leg at (23,7) and along it to (31,9): both floor spikes in frame. */
const BETWEEN = { col: 31, row: 9 };
const BESIDE_TO_BETWEEN: Move[] = [
  ['north', 1],
  ['west', 2],
  ['south', 4],
  ['east', 2],
  ['south', 2],
  ['east', 4],
  ['north', 2],
  ['east', 2],
  ['north', 2],
];

/** Shot name → ms into the near spike's cycle (0: its telegraph begins). */
const SHOTS: [string, number][] = [
  ['13-floor-1-off', -1200],
  ['13-floor-2-telegraph-peek', 130],
  ['13-floor-3-telegraph-hot', 450],
  ['13-floor-4-rise-pop', TELEGRAPH_MS + 60],
  ['13-floor-5-up', TELEGRAPH_MS + RISE_MS + 1000],
  ['13-floor-6-retract', TELEGRAPH_MS + RISE_MS + UP_MS + 100],
  ['13-floor-7-cooling', TELEGRAPH_MS + 2 * RISE_MS + UP_MS + 200],
];

interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    sim: DevGameWindow['__game']['sim'] & {
      spikes(): { tile: { col: number; row: number }; phase: number; state: string }[];
    };
  };
}

const spikes = (page: Page) => page.evaluate(() => (window as unknown as Win).__game.sim.spikes());
const at = async (page: Page, tile: { col: number; row: number }) => {
  const s = (await spikes(page)).find((x) => x.tile.col === tile.col && x.tile.row === tile.row);
  if (!s) throw new Error(`no spike at (${tile.col},${tile.row})`);
  return s;
};

test.skip(!process.env['CAPTURE'], 'captures run only with CAPTURE=1');
test.use({ viewport: { width: 1920, height: 1080 } });
test.setTimeout(240_000);

test('floor spike cycle captures', async ({ game }) => {
  const { page } = game;
  await game.boot(LEVEL_2);
  await page.addStyleTag({ content: '.lil-gui, [data-dev-readout] { display: none !important; }' });
  await game.hazardsOff(true);
  await game.walk(routeMoves(LEVEL_2, 'key'), { frames: 'last' });
  const beside = await game.walk(KEY_TO_BESIDE_SPIKE, { frames: 'last' });
  expect(beside.tile).toEqual(BESIDE);

  const near = await at(page, NEAR);
  const far = await at(page, FAR);
  // A cycle start far enough ahead for the earliest shot.
  const lead = -(SHOTS[0]?.[1] ?? 0) + 100;
  const cycles = Math.max(0, Math.ceil((beside.levelMs + lead - near.phase) / SPIKE_CYCLE));
  const start = near.phase + cycles * SPIKE_CYCLE;

  const shoot = async (name: string, levelMs: number) => {
    const now = (await game.snapshot()).levelMs;
    await game.advance(levelMs - now);
    await page.locator('#game canvas').screenshot({ path: `docs/art/m2/${name}.png` });
  };
  for (const [name, ms] of SHOTS) await shoot(name, start + ms);

  // Off beside up, both ways round: find the next times each pairing holds mid-state.
  const stateAt = (phase: number, t: number) => {
    const c = (((t - phase) % SPIKE_CYCLE) + SPIKE_CYCLE) % SPIKE_CYCLE;
    if (c < TELEGRAPH_MS) return 'telegraph';
    if (c < TELEGRAPH_MS + RISE_MS) return 'rise';
    if (c < TELEGRAPH_MS + RISE_MS + UP_MS) return 'up';
    if (c < TELEGRAPH_MS + 2 * RISE_MS + UP_MS) return 'retract';
    return 'off';
  };
  const coldBeside = (offPhase: number, upPhase: number, from: number) => {
    // Well inside both states: off past the sink and the cool, up past the pop.
    for (let t = from; t < from + 2 * SPIKE_CYCLE; t += 10) {
      const settled = [350, 0, -350].every(
        (d) => stateAt(offPhase, t + d) === 'off' && stateAt(upPhase, t + d) === 'up',
      );
      if (settled) return t;
    }
    throw new Error('the two spikes never pair off and up');
  };
  const between = await game.walk(BESIDE_TO_BETWEEN, { frames: 'last' });
  expect(between.tile).toEqual(BETWEEN);
  let t = between.levelMs + 100;
  t = coldBeside(near.phase, far.phase, t);
  await shoot('13-floor-8-off-west-up-east', t);
  t = coldBeside(far.phase, near.phase, t + 100);
  await shoot('13-floor-9-up-west-off-east', t);
  expect((await at(page, NEAR)).state).toBe('up');
  expect((await at(page, FAR)).state).toBe('off');
});

/**
 * M2 ticket 14's captures of the wall spike in both corridor directions:
 * `docs/art/m2/14-wall-*.png`. North–south: level 2's (35,6) (walls west and east, axis
 * 'ew'), shot from (35,7) just south of it on the chest leg. East–west: level 3's (4,5)
 * (walls north and south, axis 'ns', the near set behind the wall nearest the camera),
 * shot from (3,5) just west of it on the key leg.
 */
const WALL_SHOTS: [string, number][] = [
  ['1-off', -1200],
  ['2-telegraph-peek', 130],
  ['3-telegraph-hot', 450],
  ['4-rise-pop', TELEGRAPH_MS + 60],
  ['5-up', TELEGRAPH_MS + RISE_MS + 1000],
  ['6-retract', TELEGRAPH_MS + RISE_MS + UP_MS + 100],
];

const WALL_CORRIDORS = [
  {
    name: 'ns-corridor',
    route: LEVEL_2,
    spike: { col: 35, row: 6 },
    axis: 'ew',
    beside: { col: 35, row: 7 },
    moves: [...routeMoves(LEVEL_2, 'key'), ...chestLeg(LEVEL_2).moves.slice(0, 19)],
  },
  {
    name: 'ew-corridor',
    route: LEVEL_3,
    spike: { col: 4, row: 5 },
    axis: 'ns',
    beside: { col: 3, row: 5 },
    moves: LEVEL_3.legs[0]?.moves.slice(0, 4) ?? [],
  },
] as const;

for (const c of WALL_CORRIDORS) {
  test(`wall spike captures: ${c.name}`, async ({ game }) => {
    const { page } = game;
    await game.boot(c.route);
    await page.addStyleTag({
      content: '.lil-gui, [data-dev-readout] { display: none !important; }',
    });
    await game.hazardsOff(true);
    const beside = await game.walk(c.moves, { frames: 'last' });
    expect(beside.tile).toEqual(c.beside);
    const spike = (await spikes(page)).find(
      (x) => x.tile.col === c.spike.col && x.tile.row === c.spike.row,
    ) as { kind?: string; axis?: string; phase: number } | undefined;
    expect(spike).toMatchObject({ kind: 'wallSpike', axis: c.axis });
    const phase = spike?.phase ?? 0;
    const lead = -(WALL_SHOTS[0]?.[1] ?? 0) + 100;
    const cycles = Math.max(0, Math.ceil((beside.levelMs + lead - phase) / SPIKE_CYCLE));
    const start = phase + cycles * SPIKE_CYCLE;
    for (const [shot, ms] of WALL_SHOTS) {
      const now = (await game.snapshot()).levelMs;
      await game.advance(start + ms - now);
      await page
        .locator('#game canvas')
        .screenshot({ path: `docs/art/m2/14-wall-${c.name}-${shot}.png` });
    }
  });
}
