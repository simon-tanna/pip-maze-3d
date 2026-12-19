import { describe, expect, it } from 'vitest';
import type { Flame, Spike } from '@core/hazards';
import { createRunTally, createSim, TICK_MS } from '@game/sim';
import type { SimEvents } from '@game/sim';
import { createGameState } from '@game/state';

// 0 floor, 1 wall, 2 start, 3 chest. Start (1,1); a corridor east to the chest at (7,1).
const MAP = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 2, 0, 0, 0, 0, 0, 3, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1],
];
const START = { col: 1, row: 1 };
const KEY = { col: 5, row: 1 };
const NEXT = { col: 2, row: 1 };

const ticksFor = (ms: number) => Math.ceil(ms / TICK_MS - 1e-9);

/**
 * A spike with phase 0: telegraph 0–500, rise 500–650, up 650–2650, retract 2650–2800,
 * off 2800–4800; up again 5450–7450.
 */
const SPIKE_ON_NEXT: Spike = { kind: 'floorSpike', tile: NEXT, phase: 0 };

/** A spike of `kind`; the corridor runs east-west, so a wall spike's walls are north and south. */
const spike = (kind: Spike['kind'], tile: { col: number; row: number }, phase: number): Spike =>
  kind === 'floorSpike' ? { kind, tile, phase } : { kind, tile, phase, axis: 'ns' };

/** ADR 0003: a wall spike is a floor spike in every rule, so both run the same cases. */
const KINDS: Spike['kind'][] = ['floorSpike', 'wallSpike'];

function setup({ spikes = [] as Spike[], flames = [] as Flame[] } = {}) {
  const machine = createGameState();
  const sim = createSim({
    map: MAP,
    machine,
    pickups: { coins: [], key: KEY, key2: null },
    tally: createRunTally(),
  });
  machine.go('building');
  sim.load({ map: MAP, coins: [], key: KEY, key2: null, flames, spikes });
  machine.go('entering');
  machine.go('playing');
  const log: { type: keyof SimEvents; ms: number; e: unknown }[] = [];
  for (const type of ['died', 'hazardLive', 'landed', 'respawned'] as const) {
    sim.on(type, (e) => log.push({ type, ms: sim.snapshot().levelMs, e }));
  }
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) sim.update();
  };
  const until = (ms: number) => {
    for (let n = 0; n < 100_000 && ticksFor(sim.snapshot().levelMs) < ticksFor(ms); n++) tick();
  };
  const stepTo = (dir: 'east' | 'west') => {
    while (sim.snapshot().hitStop) tick();
    sim.input.press(dir);
    sim.input.release(dir);
    while (sim.snapshot().moving) tick();
  };
  const of = (type: keyof SimEvents) => log.filter((l) => l.type === type);
  return { sim, machine, log, tick, until, stepTo, of };
}

describe.each(KINDS)('%s kills (whole tile, only while up)', (kind) => {
  it('landing on an up spike kills, with died.cause = { kind }', () => {
    const g = setup({ spikes: [spike(kind, NEXT, 0)] });
    g.until(1000);
    g.stepTo('east');
    expect(g.of('died').map((d) => d.e)).toEqual([
      expect.objectContaining({ tile: NEXT, cause: { kind } }),
    ]);
    expect(g.sim.snapshot()).toMatchObject({ tile: START, dying: true });
  });

  it.each([
    ['telegraph', 0],
    ['rise', 500 - 133 + 20],
    ['retract', 2650 - 133 + 20],
    ['off', 3000],
  ])('landing while %s lives', (_state, waitMs) => {
    const g = setup({ spikes: [spike(kind, NEXT, 0)] });
    g.until(waitMs);
    g.stepTo('east');
    expect(g.of('died')).toHaveLength(0);
    expect(g.sim.snapshot().tile).toEqual(NEXT);
  });

  it('going up emits hazardLive (its kind) and kills the hero standing on it', () => {
    const g = setup({ spikes: [spike(kind, NEXT, 0)] });
    g.stepTo('east'); // lands in the telegraph
    g.until(650 - TICK_MS);
    expect(g.of('hazardLive')).toHaveLength(0);
    g.tick();
    expect(g.of('hazardLive').map((l) => l.e)).toEqual([
      expect.objectContaining({ tile: NEXT, type: kind }),
    ]);
    expect(g.of('died').map((d) => d.e)).toEqual([
      expect.objectContaining({ tile: NEXT, cause: { kind } }),
    ]);
  });

  it('dying blocks it: a spike going up on the start tile while dying does not kill twice', () => {
    const g = setup({
      spikes: [
        spike(kind, NEXT, 0), // up at 650
        spike(kind, START, 200), // up at 850: the hero died ~783 and respawns ~1053
      ],
    });
    g.until(650);
    g.stepTo('east');
    g.until(1000);
    expect(g.of('died')).toHaveLength(1);
    expect(g.of('hazardLive')).toHaveLength(2);
  });

  it('grace blocks a landing on an up spike', () => {
    const g = setup({ spikes: [spike(kind, NEXT, 0)] });
    g.until(700);
    g.stepTo('east'); // dies ~833; unlocks ~1363; grace until ~2103
    g.until(1400);
    g.stepTo('east');
    expect(g.of('died')).toHaveLength(1);
    expect(g.sim.snapshot()).toMatchObject({ tile: NEXT, grace: true });
  });

  it('grace ending on an up spike does not kill; its next go-live does', () => {
    const g = setup({ spikes: [spike(kind, NEXT, 0)] });
    g.until(700);
    g.stepTo('east');
    g.until(1400);
    g.stepTo('east');
    g.until(2600); // grace over, still up
    expect(g.sim.snapshot().grace).toBe(false);
    expect(g.of('died')).toHaveLength(1);
    g.until(5450 + TICK_MS);
    expect(g.of('died')).toHaveLength(2);
  });

  it('hazardsOff: spikes ignore the hero', () => {
    const g = setup({ spikes: [spike(kind, NEXT, 0)] });
    g.sim.ignoreHazards = true;
    g.until(1000);
    g.stepTo('east');
    expect(g.of('died')).toHaveLength(0);
  });

  it('flames and spikes share the path: each kill names its kind', () => {
    const g = setup({
      flames: [{ tile: { col: 3, row: 1 }, phase: 2500 }], // on 3000–5000
      spikes: [spike(kind, NEXT, 0)],
    });
    g.stepTo('east'); // lands in the spike's telegraph
    g.until(650 + TICK_MS); // the spike goes up under the hero
    g.until(3000); // respawned, grace over, the spike off, the flame on
    g.stepTo('east');
    g.stepTo('east'); // onto the flame
    expect(g.of('died').map((d) => (d.e as SimEvents['died']).cause.kind)).toEqual([kind, 'flame']);
  });
});

describe('sim.spikes()', () => {
  it('reports each spike’s kind, state and ms into it, on the hazard clock', () => {
    const g = setup({ spikes: [{ kind: 'floorSpike', tile: { col: 4, row: 1 }, phase: 0 }] });
    expect(g.sim.spikes()).toEqual([
      { kind: 'floorSpike', tile: { col: 4, row: 1 }, phase: 0, state: 'telegraph', intoMs: 0 },
    ]);
    g.until(1000);
    const [now] = g.sim.spikes();
    expect(now?.state).toBe('up');
    expect(now?.intoMs).toBeCloseTo(g.sim.snapshot().levelMs - 650, 6);
  });

  it('reports a wall spike with its axis, after the floor spikes it follows in order', () => {
    const g = setup({
      spikes: [
        { kind: 'floorSpike', tile: { col: 4, row: 1 }, phase: 0 },
        { kind: 'wallSpike', tile: { col: 3, row: 1 }, phase: 300, axis: 'ns' },
      ],
    });
    expect(g.sim.spikes()).toEqual([
      { kind: 'floorSpike', tile: { col: 4, row: 1 }, phase: 0, state: 'telegraph', intoMs: 0 },
      {
        kind: 'wallSpike',
        tile: { col: 3, row: 1 },
        phase: 300,
        axis: 'ns',
        state: 'off',
        intoMs: 2000,
      },
    ]);
  });

  it('load swaps the spikes in on a restarted clock', () => {
    const g = setup({ spikes: [SPIKE_ON_NEXT] });
    g.machine.go('leaving');
    g.machine.go('win');
    g.machine.go('closing');
    g.machine.go('building');
    g.sim.load({ map: MAP, coins: [], key: KEY, key2: null });
    expect(g.sim.spikes()).toEqual([]);
  });
});
