/**
 * The self-thinning harness (`support/mummy-thinning.ts`). By default a smoke run on a few
 * level-4 seeds; `THINNING=1` (`pnpm sim:thinning`) runs the full 100 seeds and prints the
 * report.
 */
import { describe, expect, it } from 'vitest';
import { formatThinning, thinning } from './support/mummy-thinning';

const FULL = process.env['THINNING'] === '1';

describe('mummy self-thinning harness', () => {
  it('smoke: runs level-4 seeds headless and reports the shares', () => {
    const r = thinning(4, [1, 2, 3], 60);
    expect(r.seeds).toHaveLength(3);
    for (const s of r.seeds) {
      expect(s.mummies).toBe(1); // level 4 has one mummy
      expect(s.reachedChest).toBe(true);
      expect(s.bladeDeaths.length + s.otherDeaths).toBeLessThanOrEqual(s.mummies);
    }
    expect(r.leftPatrol).toBeGreaterThanOrEqual(0);
    expect(r.leftPatrol).toBeLessThanOrEqual(1);
    expect(formatThinning(r)).toContain('mummy leaves patrol');
    // Deterministic: the same seeds give the same report.
    expect(thinning(4, [1, 2, 3], 60)).toEqual(r);
  });

  it.runIf(FULL)('full: 100 level-4 seeds', { timeout: 600_000 }, () => {
    const seeds = Array.from({ length: 100 }, (_, i) => i + 1);
    const r = thinning(4, seeds, 60);
    console.log(formatThinning(r));
    expect(r.seeds).toHaveLength(100);
  });
});
