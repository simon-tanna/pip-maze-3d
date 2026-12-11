import { describe, expect, it } from 'vitest';
import { HAZARD_TIMING } from '@core/hazards';
import { look } from '@render/look';
import { spikeVisual } from '@render/spike-visual';

// The preset (map ticket 07): peek 0.1 over 120 ms, off 0.015 proud, a 120 ms back-out
// pop (overshoot 1.4), a 120 ms sink, frame heat holding 0.3 while up, a 470 ms cool.
const FULL = 1.25;
const at = (state: Parameters<typeof spikeVisual>[0], intoMs: number) =>
  spikeVisual(state, intoMs, FULL);

describe('spikeVisual (the floor spike’s four states)', () => {
  it('uses the preset', () => {
    const s = look.spike;
    expect([s.peek, s.peekMs, s.offProud, s.popMs, s.popOvershoot, s.sinkMs, s.coolMs]).toEqual([
      0.1, 120, 0.015, 120, 1.4, 120, 470,
    ]);
    expect(s.heatWhileUp).toBe(0.3);
  });

  it('off: tips 0.015 m proud and stone cold, long after the last cycle', () => {
    expect(at('off', 5000)).toEqual({ extension: 0.015, heat: 0 });
    // Before its phase, a spike is off for `spikeOff + t`.
    expect(at('off', HAZARD_TIMING.spikeOff)).toEqual({ extension: 0.015, heat: 0 });
  });

  it('telegraph: a 10% peek over 120 ms, the frame heating 0 → 1 over the telegraph', () => {
    expect(at('telegraph', 0).extension).toBeCloseTo(0.015, 6);
    expect(at('telegraph', 60).extension).toBeGreaterThan(0.015);
    expect(at('telegraph', 60).extension).toBeLessThan(0.125);
    expect(at('telegraph', 120).extension).toBeCloseTo(0.125, 6);
    expect(at('telegraph', 400).extension).toBeCloseTo(0.125, 6);
    expect(at('telegraph', 0).heat).toBeCloseTo(0, 6);
    expect(at('telegraph', 250).heat).toBeCloseTo(0.5, 6);
    expect(at('telegraph', 499).heat).toBeGreaterThan(0.99);
  });

  it('rise: a back-out pop from the peek that overshoots and holds full height from 120 ms', () => {
    expect(at('rise', 0).extension).toBeCloseTo(0.125, 6);
    const pop = [20, 40, 60, 80, 100].map((ms) => at('rise', ms).extension);
    expect(Math.max(...pop)).toBeGreaterThan(FULL);
    expect(at('rise', 120).extension).toBeCloseTo(FULL, 6);
    expect(at('rise', 149).extension).toBeCloseTo(FULL, 6);
    expect(at('rise', 75).heat).toBe(1);
  });

  it('up: full height, the frame cooling from 1 to hold 0.3 over 470 ms', () => {
    expect(at('up', 0)).toEqual({ extension: FULL, heat: 1 });
    expect(at('up', 235).heat).toBeCloseTo(0.65, 6);
    expect(at('up', 470).heat).toBeCloseTo(0.3, 6);
    expect(at('up', 1999)).toEqual({ extension: FULL, heat: 0.3 });
  });

  it('retract: back to the peek, then a 120 ms sink in off, the frame cooling to cold', () => {
    expect(at('retract', 0).extension).toBeCloseTo(FULL, 6);
    expect(at('retract', HAZARD_TIMING.spikeRise).extension).toBeCloseTo(0.125, 6);
    expect(at('retract', 0).heat).toBeCloseTo(0.3, 6);
    expect(at('off', 0).extension).toBeCloseTo(0.125, 6);
    expect(at('off', 60).extension).toBeLessThan(0.125);
    expect(at('off', 120).extension).toBeCloseTo(0.015, 6);
    // Cools over 470 ms from the retract's start: 150 ms of retract, then 320 in off.
    expect(at('off', 0).heat).toBeGreaterThan(0);
    expect(at('off', 320).heat).toBeCloseTo(0, 6);
  });

  it('never lifts the off tips above the peek, whatever the panel says', () => {
    const peek = look.spike.peek;
    look.spike.peek = 0.005;
    try {
      expect(at('off', 5000).extension).toBeCloseTo(0.005 * FULL, 6);
    } finally {
      look.spike.peek = peek;
    }
  });
});
