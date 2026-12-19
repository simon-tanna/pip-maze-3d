import { describe, expect, it } from 'vitest';
import type { MummyState } from '@core/mummy-ai';
import { sidesteps } from '@render/mummy-sidestep';
import type { SidestepMummy, SidestepTunables } from '@render/mummy-sidestep';

/** The mummies-meet ticket's values (and `look.mummy`'s). */
const TUNE: SidestepTunables = {
  sidestepReach: 2,
  sidestepTouch: 0.8,
  sidestepMax: 0.6,
  sidestepChaseMax: 0.3,
  sidestepYaw: 0.2,
};

const NORTH = { x: 0, z: -1 };
const SOUTH = { x: 0, z: 1 };
const EAST = { x: 1, z: 0 };

const m = (
  state: MummyState,
  x: number,
  z: number,
  dir = NORTH,
  over: Partial<SidestepMummy> = {},
): SidestepMummy => ({ x, z, state, dirX: dir.x, dirZ: dir.z, live: true, ...over });

describe('mummy sidestep: who yields', () => {
  it('a lone mummy is untouched', () => {
    expect(sidesteps([m('chase', 3, 3)], TUNE)).toEqual([{ x: 0, z: 0, yaw: 0 }]);
  });

  it('at contact the lower rank takes the whole 0.6 m and the higher keeps its line', () => {
    // Both walking north, side by side 0.5 m apart: the patroller (west) steps west.
    const [patrol, chase] = sidesteps([m('patrol', 0, 0), m('chase', 0.5, 0)], TUNE);
    expect(patrol?.x).toBeCloseTo(-0.6, 9);
    expect(patrol?.z).toBeCloseTo(0, 9);
    expect(chase).toEqual({ x: 0, z: 0, yaw: 0 });
  });

  it('ranks chase > alert > search > return > patrol, for every pair of states', () => {
    const order: MummyState[] = ['chase', 'alert', 'search', 'return', 'patrol'];
    for (const [hi, high] of order.entries()) {
      for (const low of order.slice(hi + 1)) {
        for (const flip of [false, true]) {
          const pair = [m(high, 0, 0), m(low, 0.5, 0)];
          const [first, second] = sidesteps(flip ? [...pair].reverse() : pair, TUNE);
          const [h, l] = flip ? [second, first] : [first, second];
          expect(Math.hypot(h?.x ?? NaN, h?.z ?? NaN), `${high} keeps its line`).toBe(0);
          expect(Math.hypot(l?.x ?? NaN, l?.z ?? NaN), `${low} yields`).toBeCloseTo(0.6, 9);
        }
      }
    }
  });

  it('equal ranks split it: 0.3 m each at contact, apart', () => {
    for (const state of ['patrol', 'return', 'search', 'alert', 'chase'] as const) {
      const [a, b] = sidesteps([m(state, 0, 0), m(state, 0.5, 0)], TUNE);
      expect(a?.x, state).toBeCloseTo(-0.3, 9);
      expect(b?.x, state).toBeCloseTo(0.3, 9);
    }
  });
});

describe('mummy sidestep: distance', () => {
  /** The yielder's offset with a chaser `d` m east of it. */
  const at = (d: number) => {
    const [patrol] = sidesteps([m('patrol', 0, 0), m('chase', d, 0)], TUNE);
    return Math.hypot(patrol?.x ?? NaN, patrol?.z ?? NaN);
  };

  it('weights 0 at 2 m, half at 1.4 m and full at 0.8 m (smoothstep)', () => {
    expect(at(2)).toBe(0);
    expect(at(2.5)).toBe(0);
    expect(at(1.4)).toBeCloseTo(0.3, 9);
    expect(at(0.8)).toBeCloseTo(0.6, 9);
    expect(at(0.2)).toBeCloseTo(0.6, 9);
    // Eased: a quarter of the way in (1.7 m) is 0.15625 of the way out, not a quarter.
    expect(at(1.7)).toBeCloseTo(0.6 * 0.15625, 9);
  });
});

describe('mummy sidestep: side', () => {
  it('across the yielder’s travel, away from the other centre', () => {
    // Walking east with the chaser north-east of it: it steps south.
    const [p] = sidesteps([m('patrol', 0, 0, EAST), m('chase', 0.5, -0.5)], TUNE);
    expect(p?.x).toBeCloseTo(0, 9);
    expect(p?.z).toBeGreaterThan(0);
  });

  it('head-on (exactly in line), each to its own right', () => {
    // Patroller walking north meets a chaser walking south: it steps east, its right.
    const [p] = sidesteps([m('patrol', 0, 0, NORTH), m('chase', 0, -1, SOUTH)], TUNE);
    expect(p?.x).toBeGreaterThan(0);
    expect(p?.z).toBeCloseTo(0, 9);
    // Equal ranks head-on: north-goer east, south-goer west, so they pass.
    const [n, s] = sidesteps([m('return', 0, 0, NORTH), m('return', 0, -1, SOUTH)], TUNE);
    expect(n?.x).toBeGreaterThan(0);
    expect(s?.x).toBeLessThan(0);
    // Facing east, its right is south.
    const [e] = sidesteps([m('patrol', 0, 0, EAST), m('chase', 1, 0)], TUNE);
    expect(e?.z).toBeGreaterThan(0);
  });

  it('two equal mummies in line one behind the other part to opposite sides', () => {
    const [front, back] = sidesteps([m('chase', 0, -0.5, NORTH), m('chase', 0, 0, NORTH)], TUNE);
    expect(Math.sign(front?.x ?? NaN)).toBe(-Math.sign(back?.x ?? NaN));
    expect(Math.abs(front?.x ?? NaN)).toBeCloseTo(0.3, 9);
    expect(Math.abs(back?.x ?? NaN)).toBeCloseTo(0.3, 9);
  });
});

describe('mummy sidestep: several pairs', () => {
  const len = (s: { x: number; z: number } | undefined) => Math.hypot(s?.x ?? NaN, s?.z ?? NaN);

  it('offsets sum, clamped to 0.6 m', () => {
    // Two chasers on the same side, both at contact: 0.6 + 0.6 clamps to 0.6.
    const [p] = sidesteps([m('patrol', 0, 0), m('chase', 0.5, 0), m('chase', 0.4, 0.3)], TUNE);
    expect(p?.x).toBeCloseTo(-0.6, 9);
    expect(p?.z).toBeCloseTo(0, 9);
  });

  it('a chaser is never more than 0.3 m off its line', () => {
    // A chaser between two chasers, each at contact on the same side: 0.3 + 0.3 → 0.3.
    const [c] = sidesteps([m('chase', 0, 0), m('chase', 0.5, 0), m('chase', 0.4, 0.3)], TUNE);
    expect(c?.x).toBeCloseTo(-0.3, 9);
    expect(len(c)).toBeCloseTo(0.3, 9);
    // Searchers are not chasers: 0.6.
    const [s] = sidesteps([m('search', 0, 0), m('search', 0.5, 0), m('search', 0.4, 0.3)], TUNE);
    expect(len(s)).toBeCloseTo(0.6, 9);
  });
});

describe('mummy sidestep: the shoulder turn', () => {
  it('turns up to sidestepYaw towards the side it steps, scaled the same way', () => {
    // Walking north and stepping west (left): a positive yaw turns the body left.
    const full = sidesteps([m('patrol', 0, 0), m('chase', 0.5, 0)], TUNE);
    expect(full[0]?.yaw).toBeCloseTo(0.2, 9);
    expect(full[1]?.yaw).toBe(0);
    const half = sidesteps([m('patrol', 0, 0), m('chase', 1.4, 0)], TUNE);
    expect(half[0]?.yaw).toBeCloseTo(0.1, 9);
    // Stepping right (east): negative.
    const right = sidesteps([m('patrol', 0, 0), m('chase', -0.5, 0)], TUNE);
    expect(right[0]?.yaw).toBeCloseTo(-0.2, 9);
    // A chaser's equal share at contact: half the turn.
    const pair = sidesteps([m('chase', 0, 0), m('chase', 0.5, 0)], TUNE);
    expect(pair[0]?.yaw).toBeCloseTo(0.1, 9);
    expect(pair[1]?.yaw).toBeCloseTo(-0.1, 9); // facing north, stepping east
  });
});

describe('mummy sidestep: who takes part', () => {
  it('a crumbling mummy neither steps nor makes another step', () => {
    const out = sidesteps([m('patrol', 0, 0), m('chase', 0.5, 0, NORTH, { live: false })], TUNE);
    expect(out).toEqual([
      { x: 0, z: 0, yaw: 0 },
      { x: 0, z: 0, yaw: 0 },
    ]);
  });

  it('mummies out of reach of each other are untouched', () => {
    const out = sidesteps([m('patrol', 0, 0), m('chase', 4, 0), m('alert', 0, 4)], TUNE);
    expect(out).toEqual([
      { x: 0, z: 0, yaw: 0 },
      { x: 0, z: 0, yaw: 0 },
      { x: 0, z: 0, yaw: 0 },
    ]);
  });

  it('the same input gives the same output', () => {
    const input = [
      m('patrol', 0, 0),
      m('chase', 0.7, -0.2, EAST),
      m('search', -0.4, 0.9, SOUTH),
      m('return', 0.1, 0.3, NORTH),
    ];
    expect(sidesteps(input, TUNE)).toEqual(
      sidesteps(
        input.map((x) => ({ ...x })),
        TUNE,
      ),
    );
  });
});
