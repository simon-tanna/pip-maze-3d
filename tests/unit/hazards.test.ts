import { describe, expect, it } from 'vitest';
import { generateLevel, tileRng } from '@core/generator';
import {
  FLAME_CYCLE,
  flameClock,
  flamePhase,
  flameState,
  HAZARD_TIMING,
  levelFlames,
  levelSpikes,
  SPIKE_CYCLE,
  spikeClock,
  spikeState,
} from '@core/hazards';

describe('flame cycle', () => {
  it('ports v2’s flame timing unchanged, plus the blade’s spin', () => {
    expect(HAZARD_TIMING).toEqual({
      telegraph: 500,
      flameOn: 2000,
      flameOff: 2000,
      spikeRise: 150,
      spikeUp: 2000,
      spikeOff: 2000,
      bladeSpin: 1600,
    });
    expect(FLAME_CYCLE).toBe(4500);
  });

  it('runs telegraph → on → off over one cycle after its phase', () => {
    const phase = 700;
    const at = (ms: number) => flameState(phase + ms, phase);
    expect(at(0)).toBe('telegraph');
    expect(at(499)).toBe('telegraph');
    expect(at(500)).toBe('on');
    expect(at(2499)).toBe('on');
    expect(at(2500)).toBe('off');
    expect(at(4499)).toBe('off');
    expect(at(4500)).toBe('telegraph');
    expect(at(4500 * 7 + 600)).toBe('on');
  });

  it('every flame is off for t < phase', () => {
    for (const phase of [1, 500, 2500, 4499]) {
      for (const t of [0, phase / 2, phase - 0.001]) expect(flameState(t, phase)).toBe('off');
    }
  });

  it('a zero phase starts in the telegraph at t = 0', () => {
    expect(flameState(0, 0)).toBe('telegraph');
  });
});

describe('flame clock (how long a flame has been in its state)', () => {
  it('agrees with flameState and counts ms into the current state', () => {
    const phase = 700;
    const at = (ms: number) => flameClock(phase + ms, phase);
    expect(at(0)).toEqual({ state: 'telegraph', intoMs: 0 });
    expect(at(300).intoMs).toBeCloseTo(300, 6);
    expect(at(500).state).toBe('on');
    expect(at(500).intoMs).toBeCloseTo(0, 6);
    expect(at(2600).state).toBe('off');
    expect(at(2600).intoMs).toBeCloseTo(100, 6);
    expect(at(4500 * 3 + 520).intoMs).toBeCloseTo(20, 6);
    for (let t = 0; t < 12000; t += 37) {
      expect(flameClock(t, phase).state).toBe(flameState(t, phase));
    }
  });

  it('before its phase a flame has been off for at least a whole off window (settled)', () => {
    expect(flameClock(0, 900)).toEqual({ state: 'off', intoMs: HAZARD_TIMING.flameOff });
    expect(flameClock(400, 900).intoMs).toBe(HAZARD_TIMING.flameOff + 400);
  });

  it('a threshold reached by tick arithmetic counts as reached, at intoMs ≥ 0', () => {
    const t = (1000 / 60) * 30; // 500 ms in ticks
    const c = flameClock(t, 0);
    expect(c.state).toBe('on');
    expect(c.intoMs).toBeGreaterThanOrEqual(0);
  });
});

describe('flame phases', () => {
  it('match v2’s derivation: floor(tileRng(seed, col + 1000, row + 1000)() × 4500)', () => {
    const seed = 2067236868;
    expect(flamePhase(seed, { col: 5, row: 1 })).toBe(
      Math.floor(tileRng(seed, 1005, 1001)() * 4500),
    );
    const phase = flamePhase(seed, { col: 13, row: 1 });
    expect(Number.isInteger(phase)).toBe(true);
    expect(phase).toBeGreaterThanOrEqual(0);
    expect(phase).toBeLessThan(4500);
  });

  it('levelFlames lists every flame trap (and only flames) with its seeded phase', () => {
    const seed = 42;
    const level = generateLevel(0, seed);
    const flames = levelFlames(level.traps, seed);
    const traps = level.traps.filter((t) => t.type === 'flame');
    expect(flames.map((f) => f.tile)).toEqual(traps.map((t) => ({ col: t.col, row: t.row })));
    for (const f of flames) expect(f.phase).toBe(flamePhase(seed, f.tile));
    // They ripple: not every flame shares one phase.
    expect(new Set(flames.map((f) => f.phase)).size).toBeGreaterThan(1);
  });
});

describe('spike cycle (v2 parity)', () => {
  it('one cycle is 4800 ms: telegraph 500, rise 150, up 2000, retract 150, off 2000', () => {
    expect(SPIKE_CYCLE).toBe(4800);
  });

  it('runs telegraph → rise → up → retract → off over one cycle after its phase', () => {
    const phase = 900;
    const at = (ms: number) => spikeState(phase + ms, phase);
    expect(at(0)).toBe('telegraph');
    expect(at(499)).toBe('telegraph');
    expect(at(500)).toBe('rise');
    expect(at(649)).toBe('rise');
    expect(at(650)).toBe('up');
    expect(at(2649)).toBe('up');
    expect(at(2650)).toBe('retract');
    expect(at(2799)).toBe('retract');
    expect(at(2800)).toBe('off');
    expect(at(4799)).toBe('off');
    expect(at(4800)).toBe('telegraph');
    expect(at(4800 * 5 + 1000)).toBe('up');
  });

  it('every spike is off for t < phase', () => {
    for (const phase of [1, 650, 2800, 4799]) {
      for (const t of [0, phase / 2, phase - 0.001]) expect(spikeState(t, phase)).toBe('off');
    }
  });

  it('spikeClock agrees with spikeState and counts ms into the current state', () => {
    const phase = 300;
    const at = (ms: number) => spikeClock(phase + ms, phase);
    expect(at(0)).toEqual({ state: 'telegraph', intoMs: 0 });
    expect(at(560).state).toBe('rise');
    expect(at(560).intoMs).toBeCloseTo(60, 6);
    expect(at(1650).state).toBe('up');
    expect(at(1650).intoMs).toBeCloseTo(1000, 6);
    expect(at(2700).intoMs).toBeCloseTo(50, 6);
    expect(at(3000).state).toBe('off');
    expect(at(3000).intoMs).toBeCloseTo(200, 6);
    for (let t = 0; t < 12000; t += 37) {
      expect(spikeClock(t, phase).state).toBe(spikeState(t, phase));
    }
    // Before its phase a spike reads as long settled.
    expect(spikeClock(100, 700)).toEqual({ state: 'off', intoMs: 2100 });
  });

  it('a threshold reached by tick arithmetic counts as reached', () => {
    const t = (1000 / 60) * 39; // 650 ms in ticks
    const c = spikeClock(t, 0);
    expect(c.state).toBe('up');
    expect(c.intoMs).toBeGreaterThanOrEqual(0);
  });
});

describe('spike phases', () => {
  it('match v2’s hazardPhase over the spike cycle: floor(tileRng(seed, col + 1000, row + 1000)() × 4800)', () => {
    const seed = 4231632130;
    const level = generateLevel(2, seed);
    const spikes = levelSpikes(level.traps, seed).filter((s) => s.kind === 'floorSpike');
    const traps = level.traps.filter((t) => t.type === 'spike');
    expect(traps.length).toBeGreaterThan(0);
    expect(spikes.map((s) => s.tile)).toEqual(traps.map((t) => ({ col: t.col, row: t.row })));
    for (const s of spikes) {
      expect(s.phase).toBe(
        Math.floor(tileRng(seed, s.tile.col + 1000, s.tile.row + 1000)() * 4800),
      );
      expect(s.phase).toBeLessThan(4800);
    }
  });

  it('levelSpikes lists the floor and wall spikes in trap order, wall spikes with their axis', () => {
    const seed = 4231632130;
    const level = generateLevel(2, seed);
    const traps = level.traps.filter((t) => t.type === 'spike' || t.type === 'wallSpike');
    expect(traps.some((t) => t.type === 'wallSpike')).toBe(true);
    const spikes = levelSpikes(level.traps, seed);
    expect(spikes.map((s) => s.kind)).toEqual(
      traps.map((t) => (t.type === 'spike' ? 'floorSpike' : 'wallSpike')),
    );
    traps.forEach((t, i) => {
      const s = spikes[i];
      expect(s?.tile).toEqual({ col: t.col, row: t.row });
      expect(s?.phase).toBe(Math.floor(tileRng(seed, t.col + 1000, t.row + 1000)() * 4800));
      if (t.type === 'wallSpike') expect(s).toMatchObject({ kind: 'wallSpike', axis: t.axis });
    });
  });

  it('levelSpikes is empty on a level without spikes', () => {
    expect(levelSpikes(generateLevel(0, 42).traps, 42)).toEqual([]);
  });
});
