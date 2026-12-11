/**
 * The tick order and the death cause (spec: Simulation → Kill order and death cause).
 * Kills resolve before pickups: a go-live (step 2) or a contact (step 4) on the tick a step
 * lands cuts the step before its landing (step 5) can collect anything.
 */
import { describe, expect, it } from 'vitest';
import { bladeAngle, bladeTouches } from '@core/blade';
import type { Blade } from '@core/blade';
import type { Flame, Spike } from '@core/hazards';
import { createSim, TICK_MS } from '@game/sim';
import type { DeathCause, SimEvents } from '@game/sim';
import { createGameState } from '@game/state';

// 0 floor, 1 wall, 2 start, 3 chest. Start (1,1); a corridor east to the chest at (7,1).
const MAP = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 2, 0, 0, 0, 0, 0, 3, 1],
  [1, 0, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1],
];
const KEY = { col: 1, row: 2 };
const CHEST = { col: 7, row: 1 };
const NEXT = { col: 2, row: 1 };

interface Hazards {
  flames?: Flame[];
  spikes?: Spike[];
  blades?: Blade[];
  key?: { col: number; row: number };
}

function setup({ flames = [], spikes = [], blades = [], key = KEY }: Hazards = {}) {
  const machine = createGameState();
  const sim = createSim({
    map: MAP,
    machine,
    pickups: { coins: [], key, key2: null },
    flames,
    spikes,
    blades,
  });
  machine.go('building');
  machine.go('entering');
  machine.go('playing');
  const log: { type: keyof SimEvents; tick: number; e: unknown }[] = [];
  let ticks = 0;
  for (const type of ['died', 'hazardLive', 'landed', 'key', 'chestOpened'] as const) {
    sim.on(type, (e) => log.push({ type, tick: ticks, e }));
  }
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      ticks++;
      sim.update();
    }
  };
  /** Step `dir` and tick until it lands (or is cut), skipping any hit-stop first. */
  const stepTo = (dir: 'east' | 'west' | 'south' | 'north') => {
    while (sim.snapshot().hitStop) tick();
    sim.input.press(dir);
    sim.input.release(dir);
    while (sim.snapshot().moving) tick();
  };
  const of = <K extends keyof SimEvents>(type: K) =>
    log.filter((l) => l.type === type).map((l) => ({ tick: l.tick, e: l.e as SimEvents[K] }));
  return { sim, log, tick, stepTo, of, ticks: () => ticks };
}

type Dir = 'east' | 'west' | 'south' | 'north';
const PATH_TO_CHEST: Dir[] = ['south', 'north', 'east', 'east', 'east', 'east', 'east'];

/** Take `path` from the start with hazards ignored, wait `waitTicks`, then make hazards live. */
function walk(g: ReturnType<typeof setup>, path: readonly Dir[], waitTicks: number) {
  g.sim.ignoreHazards = true;
  for (const d of path) g.stepTo(d);
  g.tick(waitTicks);
  g.sim.ignoreHazards = false;
}

/** The level clock on the tick a step `last` lands, after `walk(path, waitTicks)` (dry run). */
function landingMs(path: readonly Dir[], waitTicks: number, last: Dir, key = KEY) {
  const g = setup({ key });
  walk(g, path, waitTicks);
  g.stepTo(last);
  const landed = g.of('landed').at(-1);
  if (!landed) throw new Error('no landing');
  return g.sim.snapshot().levelMs;
}

/**
 * A blade phase on `tile` whose contact zone covers the tile centre at `ms` but not one
 * tick earlier anywhere along the last ~half tile: it first touches the hero on that tick.
 */
function bladePhaseFirstTouchingAt(ms: number) {
  for (let phase = 0; phase < 3200; phase += 0.5) {
    const now = bladeTouches(bladeAngle(ms, phase), 0, 0);
    const before = bladeAngle(ms - TICK_MS, phase);
    // The tick before, the hero is within a few cm west of the centre.
    if (now && !bladeTouches(before, 0, 0) && !bladeTouches(before, 0, -0.3)) return phase;
  }
  throw new Error('no phase found');
}

const WAIT = 30;

describe('death cause', () => {
  it('a flame kill carries cause { kind: flame } with no from, and heroDeathCause() reports it', () => {
    const g = setup({ flames: [{ tile: NEXT, phase: 0 }] }); // on 500–2500
    expect(g.sim.heroDeathCause()).toBeNull();
    g.tick(36);
    g.stepTo('east');
    const [died] = g.of('died');
    expect(died?.e.cause).toEqual({ kind: 'flame' });
    expect(died?.e.cause).not.toHaveProperty('from');
    expect(g.sim.heroDeathCause()).toEqual({ kind: 'flame' });
  });

  it.each(['floorSpike', 'wallSpike'] as const)(
    'a %s kill carries cause { kind } with no from',
    (kind) => {
      const spike: Spike =
        kind === 'floorSpike'
          ? { kind, tile: NEXT, phase: 0 }
          : { kind, tile: NEXT, phase: 0, axis: 'ns' };
      const g = setup({ spikes: [spike] });
      // Wait for the spike to come up, then step on.
      for (let i = 0; i < 1000 && g.sim.spikes()[0]?.state !== 'up'; i++) g.tick();
      g.stepTo('east');
      const cause: DeathCause | undefined = g.of('died')[0]?.e.cause;
      expect(cause).toEqual({ kind });
      expect(cause).not.toHaveProperty('from');
      expect(g.sim.heroDeathCause()).toEqual({ kind });
    },
  );

  it('a blade kill carries cause { kind: blade } with no from', () => {
    const g = setup({ blades: [{ tile: NEXT, phase: 800 }] });
    g.stepTo('east');
    g.tick(60);
    expect(g.of('died')[0]?.e.cause).toEqual({ kind: 'blade' });
    expect(g.sim.heroDeathCause()).toEqual({ kind: 'blade' });
  });

  it('heroDeathCause() resets to null on load', () => {
    const g = setup({ flames: [{ tile: NEXT, phase: 0 }] });
    g.tick(36);
    g.stepTo('east');
    expect(g.sim.heroDeathCause()).not.toBeNull();
    g.sim.load({ map: MAP, coins: [], key: KEY, key2: null });
    expect(g.sim.heroDeathCause()).toBeNull();
  });
});

describe('kills resolve before the landing on the same tick', () => {
  it('a chest landing on the same tick as a go-live resolves as death', () => {
    const land = landingMs(PATH_TO_CHEST, WAIT, 'east');
    // On from 500 + phase: first lethal on the landing tick, not the one before.
    const g = setup({ flames: [{ tile: CHEST, phase: land - 500 - 1 }] });
    walk(g, PATH_TO_CHEST, WAIT);
    expect(g.of('hazardLive')).toHaveLength(0);
    g.stepTo('east');
    const [live] = g.of('hazardLive');
    const [died] = g.of('died');
    expect(died?.tick).toBe(live?.tick);
    expect(died?.e).toMatchObject({ tile: CHEST, cause: { kind: 'flame' } });
    expect(g.of('chestOpened')).toHaveLength(0);
    expect(g.of('landed').some((l) => l.e.tile.col === CHEST.col)).toBe(false);
  });

  it('a chest landing on the same tick as a blade contact resolves as death', () => {
    const land = landingMs(PATH_TO_CHEST, WAIT, 'east');
    const g = setup({ blades: [{ tile: CHEST, phase: bladePhaseFirstTouchingAt(land) }] });
    walk(g, PATH_TO_CHEST, WAIT);
    expect(g.of('died')).toHaveLength(0);
    g.stepTo('east');
    const [died] = g.of('died');
    expect(died?.e).toMatchObject({ tile: CHEST, cause: { kind: 'blade' } });
    expect(g.sim.snapshot().levelMs).toBeCloseTo(land, 6);
    expect(g.of('chestOpened')).toHaveLength(0);
  });

  it('a key landing on the same tick as a contact kill is not collected', () => {
    const path: Dir[] = [];
    const land = landingMs(path, WAIT, 'east', NEXT);
    const g = setup({
      key: NEXT,
      blades: [{ tile: NEXT, phase: bladePhaseFirstTouchingAt(land) }],
    });
    walk(g, path, WAIT);
    g.stepTo('east');
    expect(g.of('died')[0]?.e).toMatchObject({ tile: NEXT, cause: { kind: 'blade' } });
    expect(g.sim.snapshot().levelMs).toBeCloseTo(land, 6);
    expect(g.of('key')).toHaveLength(0);
    expect(g.sim.snapshot().keys).toBe(0);
    expect(g.sim.keyVisible(0)).toBe(true);
  });

  it('the first hero kill in a tick wins: a go-live (step 2) before a blade contact (step 4)', () => {
    // The hero stands on NEXT; a flame there goes live on the very tick a blade first touches.
    const g0 = setup();
    walk(g0, ['east'], WAIT);
    const t = g0.sim.snapshot().levelMs + 10 * TICK_MS;
    const g = setup({
      flames: [{ tile: NEXT, phase: t - 500 - 1 }],
      blades: [{ tile: NEXT, phase: bladePhaseFirstTouchingAt(t) }],
    });
    walk(g, ['east'], WAIT);
    g.tick(10);
    expect(g.sim.snapshot().levelMs).toBeCloseTo(t, 6);
    expect(g.of('died').map((d) => d.e.cause)).toEqual([{ kind: 'flame' }]);
    expect(g.sim.heroDeathCause()).toEqual({ kind: 'flame' });
  });
});
