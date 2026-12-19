/**
 * The levels harness (`support/level-stats.ts`). By default a smoke run on a few seeds;
 * `LEVELS=1` (`pnpm sim:levels`) runs the full report for levels 4–8 and the candidate
 * levels 9–10, prints it, and writes it to `LEVELS_OUT` when that is set.
 *
 * Candidate a, the linear continuation of v2's curve, is what shipped: levels 9 and 10 are
 * `LEVEL_CONFIGS[9..10]` (ADR 0006). Candidates b and c stay here as sweep entries only,
 * never in `LEVEL_CONFIGS`.
 */
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateLevel, LEVEL_CONFIGS } from '@core/generator';
import type { LevelConfig } from '@core/generator';
import baseline from '../fixtures/generator-baseline.json';
import {
  formatAtOnce,
  formatConfigs,
  formatGenerator,
  formatOverlap,
  formatThinningTable,
  formatWorst,
  generatorHealth,
  levelReport,
  runSeeds,
} from './support/level-stats';

const FULL = process.env['LEVELS'] === '1';
const config = (i: number): LevelConfig => {
  const c = LEVEL_CONFIGS[i];
  if (!c) throw new RangeError(`no config at ${i}`);
  return c;
};

/** v2's per-level steps continued: targetCrit 50 + 4.375 i, targetDensity 1.3 + 0.075 i. */
const targets = (i: number) => ({
  targetCrit: Math.round(50 + 4.375 * i),
  targetDensity: Math.round((1.3 + 0.075 * i) * 100) / 100,
});

/** v2's nine levels, then levels 9–10 varied. Slicing keeps the variants at indices 9–10. */
const v2 = LEVEL_CONFIGS.slice(0, 9);
const shipped = LEVEL_CONFIGS.slice(9);

/** The ticket's sweep: (a) linear, as shipped, (b) mummies held at 5, (c) traps held at 25. */
export const CANDIDATES: Record<'a' | 'b' | 'c', readonly LevelConfig[]> = {
  a: LEVEL_CONFIGS,
  b: [...v2, ...shipped.map((c) => ({ ...c, mummies: 5 }))],
  c: [...v2, ...shipped.map((c) => ({ ...c, trapCount: 25 }))],
};

describe('levels harness', () => {
  it('every config’s targets continue v2’s curve exactly, levels 9–10 included', () => {
    for (let i = 0; i < LEVEL_CONFIGS.length; i++) {
      const { targetCrit, targetDensity } = targets(i);
      expect(targetCrit).toBe(config(i).targetCrit);
      expect(targetDensity).toBe(config(i).targetDensity);
    }
    expect(targets(9)).toEqual({ targetCrit: 89, targetDensity: 1.98 });
    expect(targets(10)).toEqual({ targetCrit: 94, targetDensity: 2.05 });
  });

  it('candidates b and c vary levels 9–10 only, at indices 9–10', () => {
    for (const k of ['b', 'c'] as const) {
      expect(CANDIDATES[k]).toHaveLength(LEVEL_CONFIGS.length);
      expect(CANDIDATES[k].slice(0, 9)).toEqual(LEVEL_CONFIGS.slice(0, 9));
    }
    expect(CANDIDATES.b.slice(9).map((c) => c.mummies)).toEqual([5, 5]);
    expect(CANDIDATES.c.slice(9).map((c) => c.trapCount)).toEqual([25, 25]);
  });

  it('every candidate list leaves levels 0–8 seed-identical (the baseline seeds)', () => {
    for (const configs of Object.values(CANDIDATES)) {
      for (const b of baseline) {
        expect(generateLevel(b.i, b.seed, configs)).toEqual(generateLevel(b.i, b.seed));
      }
    }
  }, 60_000); // ~2.3 s alone; past the 5 s default when the machine is loaded

  it('smoke: runs a several-mummy level and a candidate level headless', () => {
    const r5 = levelReport('5', 5, runSeeds(5, 3), 30);
    const r9 = levelReport('9a', 9, runSeeds(9, 2), 30, CANDIDATES.a);
    for (const r of [r5, r9]) {
      for (const s of r.seeds) {
        expect(s.mummies).toBeGreaterThan(0);
        expect(s.mummies).toBeLessThanOrEqual(r.config.mummies);
        expect(s.thinning.reachedChest).toBe(true);
        // Hit-stops (keys, chest) tick without advancing the level clock.
        expect(s.aware.all.ticks).toBeGreaterThanOrEqual(30 * 60);
        expect(s.aware.all.max).toBeLessThanOrEqual(s.mummies);
        expect(s.onScreen.all.max).toBeLessThanOrEqual(s.mummies);
        expect(s.awareOnScreen.max + s.awareOffScreen.max).toBeGreaterThanOrEqual(s.aware.all.max);
        for (const o of s.overlaps) expect(o.ms).toBeGreaterThanOrEqual(0);
      }
    }
    // Deterministic: the same seeds give the same report.
    expect(levelReport('5', 5, runSeeds(5, 3), 30)).toEqual(r5);
    const text = [formatOverlap([r5, r9]), formatThinningTable([r5, r9])].join('\n');
    expect(text).toContain('overlaps / min');
  });

  it('smoke: reports generator health', () => {
    const g = generatorHealth('9c', 9, runSeeds(9, 3), CANDIDATES.c);
    expect(g.seeds).toHaveLength(3);
    for (const s of g.seeds) expect(s.trace.attempts).toBeGreaterThanOrEqual(1);
    expect(formatGenerator([g])).toContain('fair candidate kept');
  });

  it.runIf(FULL)('full: levels 4–8 and the candidates for 9–10', { timeout: 3_600_000 }, () => {
    const GEN_SEEDS = 1000;
    const PLAY_SEEDS = 200;
    const SECONDS = 60;
    const levels: { label: string; index: number; configs: readonly LevelConfig[] }[] = [
      ...[4, 5, 6, 7, 8].map((i) => ({ label: String(i), index: i, configs: LEVEL_CONFIGS })),
      ...(['a', 'b', 'c'] as const).flatMap((k) =>
        [9, 10].map((i) => ({ label: `${i}${k}`, index: i, configs: CANDIDATES[k] })),
      ),
    ];
    const t0 = performance.now();
    const gen = levels.map((l) =>
      generatorHealth(l.label, l.index, runSeeds(l.index, GEN_SEEDS), l.configs),
    );
    const play = levels.map((l) =>
      levelReport(l.label, l.index, runSeeds(l.index, PLAY_SEEDS), SECONDS, l.configs),
    );
    const secs = ((performance.now() - t0) / 1000).toFixed(0);
    const out = [
      `<!-- generated by pnpm sim:levels in ${secs} s: ${GEN_SEEDS} run seeds per level for the generator, ${PLAY_SEEDS} for play, ${SECONDS} s each -->`,
      '### Configs',
      formatConfigs(gen),
      '### Generator health',
      formatGenerator(gen),
      '### 1. Mummy overlap',
      formatOverlap(play),
      '### 2. Awareness at once',
      'Whole run (walk, then standing on the chest):',
      formatAtOnce(play, 'aware', (s) => s.aware.all),
      'The walk only (start to chest):',
      formatAtOnce(play, 'aware', (s) => s.aware.walk),
      'Aware and off screen at once (edge markers):',
      formatAtOnce(play, 'aware off screen', (s) => s.awareOffScreen),
      '### 3. On screen at once',
      'Whole run:',
      formatAtOnce(play, 'on screen', (s) => s.onScreen.all),
      'The walk only:',
      formatAtOnce(play, 'on screen', (s) => s.onScreen.walk),
      'Aware and on screen at once (pops and lit eyes in frame together):',
      formatAtOnce(play, 'aware on screen', (s) => s.awareOnScreen),
      'Worst cases (the first run base to reach the maximum; `seed` is the level seed, `?seed=S&level=i`):',
      formatWorst(play),
      '### 4. Self-thinning',
      formatThinningTable(play),
    ].join('\n\n');
    console.log(out);
    const path = process.env['LEVELS_OUT'];
    if (path) writeFileSync(path, `${out}\n`);
    expect(play.every((r) => r.seeds.length === PLAY_SEEDS)).toBe(true);
  });
});
