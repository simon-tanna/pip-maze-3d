/**
 * The self-thinning harness (ADR 0004 consequences; spec: Mummies). Mummies are blind to
 * blades, so a mummy that chases across one, or returns home across one, can die there with
 * no help from the hero. Per seed: the level runs headless for `seconds` of level time while
 * the hero walks the fair route with hazards off for it (it can't die, so it never resets),
 * then stands on the chest. It counts the seeds where a mummy leaves patrol, and the seeds
 * where a mummy dies on a blade, by the state it died in.
 *
 * Run the full report with `pnpm sim:thinning`; `mummy-thinning.test.ts` smoke-runs it.
 */
import type { Dir } from '@core/grid-input';
import type { MummyState } from '@core/mummy-ai';
import { levelRun } from './level-sim';
import type { LevelRun } from './level-sim';

export interface ThinningSeed {
  seed: number;
  mummies: number;
  /** Some mummy left patrol (it spotted the hero). */
  leftPatrol: boolean;
  /** The state each blade death happened in, in order (empty: none). */
  bladeDeaths: MummyState[];
  /** Mummy deaths on whole-tile hazards (flames, spikes). */
  otherDeaths: number;
  /** The hero opened the chest (the walk completed inside the time). */
  reachedChest: boolean;
}

export interface ThinningReport {
  level: number;
  seconds: number;
  seeds: ThinningSeed[];
  /** Shares of seeds (0–1). */
  leftPatrol: number;
  bladeDeath: number;
  bladeDeathIn: Partial<Record<MummyState, number>>;
}

/**
 * Count this run's thinning from now on: listeners on its sim fill the returned row as it
 * plays (the levels harness reads it after its own pass).
 */
export function watchThinning(run: LevelRun, seed: number): ThinningSeed {
  const { sim } = run;
  const out: ThinningSeed = {
    seed,
    mummies: sim.mummies().length,
    leftPatrol: false,
    bladeDeaths: [],
    otherDeaths: 0,
    reachedChest: false,
  };
  sim.on('chestOpened', () => {
    out.reachedChest = true;
  });
  sim.on('mummyState', (e) => {
    if (e.state !== 'patrol') out.leftPatrol = true;
  });
  sim.on('mummyDied', (e) => {
    if (e.cause !== 'blade') out.otherDeaths++;
    else out.bladeDeaths.push(sim.mummies()[e.index]?.state ?? 'patrol');
  });
  return out;
}

/**
 * Walk the fair route (stopping at `seconds` of level time), then stand on the chest until
 * `seconds`. `onTick` runs after every update.
 */
export function walkThenWait(run: LevelRun, seconds: number, onTick: () => void = () => {}): void {
  const { sim } = run;
  const endMs = seconds * 1000;
  const tick = () => {
    run.tick();
    onTick();
  };
  const inner: LevelRun = { ...run, tick };
  for (const dir of run.moves) {
    if (sim.snapshot().levelMs >= endMs) break;
    stepWith(inner, dir);
  }
  while (sim.snapshot().levelMs < endMs) tick();
}

/** `run.step`, through `run.tick` (so a wrapped tick sees every update). */
function stepWith(run: LevelRun, dir: Dir): void {
  const { sim } = run;
  while (sim.snapshot().hitStop) run.tick();
  sim.input.press(dir);
  sim.input.release(dir);
  run.tick();
  while (sim.snapshot().moving) run.tick();
}

export function thinSeed(level: number, seed: number, seconds: number): ThinningSeed {
  const run = levelRun(level, seed);
  run.sim.ignoreHazards = true;
  const out = watchThinning(run, seed);
  walkThenWait(run, seconds);
  return out;
}

export function thinning(level: number, seeds: readonly number[], seconds = 60): ThinningReport {
  const rows = seeds.map((s) => thinSeed(level, s, seconds));
  const share = (f: (r: ThinningSeed) => boolean) =>
    rows.length === 0 ? 0 : rows.filter(f).length / rows.length;
  const states: MummyState[] = ['patrol', 'alert', 'chase', 'search', 'return'];
  const bladeDeathIn: Partial<Record<MummyState, number>> = {};
  for (const st of states) {
    const s = share((r) => r.bladeDeaths.includes(st));
    if (s > 0) bladeDeathIn[st] = s;
  }
  return {
    level,
    seconds,
    seeds: rows,
    leftPatrol: share((r) => r.leftPatrol),
    bladeDeath: share((r) => r.bladeDeaths.length > 0),
    bladeDeathIn,
  };
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

export function formatThinning(r: ThinningReport): string {
  const split = Object.entries(r.bladeDeathIn)
    .map(([st, s]) => `${st} ${pct(s)}`)
    .join(', ');
  return [
    `level ${r.level}, ${r.seeds.length} seeds, ${r.seconds} s each, hero walks the fair route (hazards off for it)`,
    `mummy leaves patrol: ${pct(r.leftPatrol)} of seeds`,
    `mummy dies on a blade within ${r.seconds} s: ${pct(r.bladeDeath)} of seeds (${split || 'none'})`,
    `mummy dies on a flame or spike: ${pct(r.seeds.filter((s) => s.otherDeaths > 0).length / Math.max(1, r.seeds.length))} of seeds`,
  ].join('\n');
}
