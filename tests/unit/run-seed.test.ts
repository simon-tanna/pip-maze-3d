import { describe, expect, it } from 'vitest';
import { LEVEL_CONFIGS, levelSeed } from '@core/generator';
import {
  LEVEL_COUNT,
  resolveLastLevel,
  resolveShell,
  restartRun,
  resolveRun,
  seedForLevel,
} from '@core/run-seed';

const draw = () => 777;
const run = (query: string) => resolveRun(new URLSearchParams(query), draw);

describe('resolveRun', () => {
  it('pins ?seed=S&level=i: level i is generated with S itself', () => {
    const r = run('seed=4242&level=1');
    expect(r).toMatchObject({ base: 4242, level: 1, seed: 4242, pinned: true, warnings: [] });
    expect(seedForLevel(r, 1)).toBe(4242);
    expect(seedForLevel(r, 0)).toBe(4242);
  });

  it('gives later levels levelSeed(S, j)', () => {
    const r = run('seed=4242&level=0');
    expect(seedForLevel(r, 1)).toBe(levelSeed(4242, 1));
  });

  it('defaults the pinned level to 0', () => {
    expect(run('seed=9')).toMatchObject({ level: 0, seed: 9, pinned: true, warnings: [] });
  });

  it('draws a base seed without params, and it is level 0’s seed', () => {
    const r = run('');
    expect(r).toMatchObject({ base: 777, level: 0, seed: 777, pinned: false, warnings: [] });
    expect(seedForLevel(r, 1)).toBe(levelSeed(777, 1));
  });

  it('starts an unpinned run at ?level=i alone, on levelSeed(base, i)', () => {
    const r = run('level=1');
    expect(r).toMatchObject({ base: 777, level: 1, pinned: false, warnings: [] });
    expect(r.seed).toBe(levelSeed(777, 1));
  });

  it('plays every level config: LEVEL_COUNT is LEVEL_CONFIGS.length', () => {
    expect(LEVEL_COUNT).toBe(LEVEL_CONFIGS.length);
  });

  it('pins any level 0 … LEVEL_COUNT − 1', () => {
    for (const level of [2, 5, LEVEL_COUNT - 1]) {
      expect(run(`seed=9&level=${level}`)).toMatchObject({
        level,
        seed: 9,
        pinned: true,
        warnings: [],
      });
    }
  });

  it('accepts the full uint32 range', () => {
    expect(run('seed=0').seed).toBe(0);
    expect(run('seed=4294967295').seed).toBe(4294967295);
  });

  it.each([
    `level=${LEVEL_COUNT}`,
    'seed=abc',
    'seed=-1',
    'seed=4294967296',
    'seed=1.5',
    'seed=0x10',
    'seed=',
  ])('warns on %s and falls back to an unpinned level 0', (query) => {
    const r = run(query);
    expect(r).toMatchObject({ base: 777, level: 0, seed: 777, pinned: false });
    expect(r.warnings).toHaveLength(1);
  });

  it.each([
    ['seed=abc&level=one', ['seed="abc"', 'level="one"']],
    ['seed=abc&level=1', ['seed="abc"', 'level=1']],
    [`seed=12&level=${LEVEL_COUNT}`, [`level="${LEVEL_COUNT}"`, 'seed=12']],
    ['seed=12&level=one', ['level="one"', 'seed=12']],
  ])('on %s, warns about each param it does not use, then falls back', (query, reasons) => {
    const r = run(query);
    expect(r).toMatchObject({ base: 777, level: 0, seed: 777, pinned: false });
    expect(r.warnings).toHaveLength(reasons.length);
    reasons.forEach((reason, i) => expect(r.warnings[i]).toContain(reason));
  });
});

describe('resolveLastLevel (dev ?last=N)', () => {
  const last = (query: string) => resolveLastLevel(new URLSearchParams(query));

  it('is absent without ?last', () => {
    expect(last('seed=1&level=0')).toEqual({ lastLevel: undefined, warnings: [] });
  });

  it.each([
    ['last=0', 0],
    ['last=1', 1],
    ['last=4', 4],
    [`last=${LEVEL_COUNT - 1}`, LEVEL_COUNT - 1],
  ])('%s overrides the last level', (query, n) => {
    expect(last(query)).toEqual({ lastLevel: n, warnings: [] });
  });

  it.each([`last=${LEVEL_COUNT}`, 'last=-1', 'last=one', 'last=', 'last=1.5'])(
    'warns on %s and keeps the default last level',
    (query) => {
      const r = last(query);
      expect(r.lastLevel).toBeUndefined();
      expect(r.warnings).toHaveLength(1);
      expect(r.warnings[0]).toContain('last=');
    },
  );
});

describe('restartRun', () => {
  it('keeps a pinned run as it is', () => {
    const r = run('seed=4242&level=1');
    expect(restartRun(r, () => 5)).toBe(r);
  });

  it('starts an unpinned run over at level 0 with a fresh base seed', () => {
    expect(restartRun(run('level=1'), () => 5)).toEqual({
      base: 5,
      level: 0,
      seed: 5,
      pinned: false,
      warnings: [],
    });
  });
});

describe('resolveShell (dev ?shell=off)', () => {
  const shell = (query: string) => resolveShell(new URLSearchParams(query));

  it('is on without the parameter', () => {
    expect(shell('')).toEqual({ shell: true, warnings: [] });
    expect(shell('seed=42&level=4')).toEqual({ shell: true, warnings: [] });
  });

  it('is off with shell=off', () => {
    expect(shell('shell=off')).toEqual({ shell: false, warnings: [] });
  });

  it('stays on and warns on any other value', () => {
    const r = shell('shell=no');
    expect(r.shell).toBe(true);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toMatch(/shell=no/);
  });
});
