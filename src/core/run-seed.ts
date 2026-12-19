/**
 * Which level a run starts on, and with what seed (spec: Scope and run → Seeds).
 *
 * Dev builds only (`main.ts` passes production an empty query, so a production run always
 * starts at level 0 on a fresh base seed): `?seed=S&level=i` pins a run: level i is
 * generated with S as its own seed, so any v2 (index, seed) pair reproduces as-is, and S is
 * the run's base seed for later levels.
 * Without params, the caller draws a base seed (`crypto.getRandomValues` in the browser).
 * Invalid input warns and falls back to an unpinned level 0. Never `Math.random`.
 */
import { LEVEL_CONFIGS, levelSeed } from './generator';

/** Levels a run plays: every config, `LEVEL_CONFIGS[0 … LEVEL_COUNT − 1]`. */
export const LEVEL_COUNT = LEVEL_CONFIGS.length;

export interface RunStart {
  /** The run's base seed. */
  base: number;
  /** Level the run starts on. */
  level: number;
  /** That level's seed. */
  seed: number;
  /** True when `?seed=` pinned the run. */
  pinned: boolean;
  /** Why URL input was ignored, if it was. */
  warnings: string[];
}

interface Params {
  get(name: string): string | null;
}

const UINT32_MAX = 0xffffffff;

function parseSeed(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return n <= UINT32_MAX ? n : null;
}

function parseLevel(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return n < LEVEL_COUNT ? n : null;
}

/**
 * Dev-only `?shell=off` (M3 spec: Dev bypass): skip the Player and Title screens, so every
 * `entering` leads straight into play, on the in-memory dev guest. Absent: the shell is on.
 * Any other value warns and leaves it on. `main.ts` calls it only under
 * `import.meta.env.DEV`; production always has the shell.
 */
export function resolveShell(params: Params): { shell: boolean; warnings: string[] } {
  const raw = params.get('shell');
  if (raw === null) return { shell: true, warnings: [] };
  if (raw === 'off') return { shell: false, warnings: [] };
  return { shell: true, warnings: [`ignoring ?shell=${raw}: only shell=off is understood`] };
}

/**
 * Dev-only `?last=N` (0 to `LEVEL_COUNT - 1`): the level whose chest is the Final Win, so
 * a journey can end early (M1's 0 → 1 journeys run with `?last=1`). Absent or
 * invalid leaves `lastLevel` undefined (the director's default, the last level);
 * invalid also warns. `main.ts` calls it only under `import.meta.env.DEV`.
 */
export function resolveLastLevel(params: Params): {
  lastLevel: number | undefined;
  warnings: string[];
} {
  const raw = params.get('last');
  if (raw === null) return { lastLevel: undefined, warnings: [] };
  const n = parseLevel(raw);
  if (n !== null) return { lastLevel: n, warnings: [] };
  const range = `0–${LEVEL_COUNT - 1}`;
  return {
    lastLevel: undefined,
    warnings: [`last=${JSON.stringify(raw)} must be ${range}; lastLevel override ignored`],
  };
}

export function resolveRun(params: Params, drawSeed: () => number): RunStart {
  const rawSeed = params.get('seed');
  const rawLevel = params.get('level');
  const seed = rawSeed === null ? null : parseSeed(rawSeed);
  const level = rawLevel === null ? 0 : parseLevel(rawLevel);

  // Each param is checked on its own, so every reason is logged; any invalid one falls
  // back to the unpinned level 0, and a valid param that fallback drops is logged too.
  const warnings: string[] = [];
  const badSeed = rawSeed !== null && seed === null;
  const badLevel = level === null;
  if (badSeed) warnings.push(`seed=${JSON.stringify(rawSeed)} is not a decimal uint32`);
  if (badLevel) warnings.push(`level=${JSON.stringify(rawLevel)} must be 0–${LEVEL_COUNT - 1}`);
  if (badSeed || badLevel) {
    if (!badSeed && seed !== null) warnings.push(`seed=${seed} ignored`);
    if (!badLevel && rawLevel !== null) warnings.push(`level=${level} ignored`);
    const fallback = 'falling back to an unpinned level 0 with a random seed';
    warnings.forEach((w, i) => (warnings[i] = `${w}; ${fallback}`));
  }

  if (warnings.length === 0 && seed !== null && level !== null) {
    return { base: seed, level, seed, pinned: true, warnings };
  }
  const base = drawSeed() >>> 0;
  const start = warnings.length === 0 && level !== null ? level : 0;
  return { base, level: start, seed: levelSeed(base, start), pinned: false, warnings };
}

/**
 * The run after a Final Win: a pinned run replays as it is (same level, same seed); an
 * unpinned one starts over at level 0 with a freshly drawn base seed.
 */
export function restartRun(run: RunStart, drawSeed: () => number): RunStart {
  if (run.pinned) return run;
  const base = drawSeed() >>> 0;
  return { base, level: 0, seed: levelSeed(base, 0), pinned: false, warnings: [] };
}

/** Seed of level `i` in this run: the pinned level keeps S, every other uses `levelSeed`. */
export function seedForLevel(run: RunStart, i: number): number {
  return run.pinned && i === run.level ? run.seed : levelSeed(run.base, i);
}
