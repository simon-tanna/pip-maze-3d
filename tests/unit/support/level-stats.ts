/**
 * The levels harness (M3 map ticket "Measure levels 5–10 headlessly"). Any level index, any
 * config list: per seed, the level runs headless for `seconds` of level time while the hero
 * walks the fair route with hazards off for it, then stands on the chest (the thinning
 * harness's walk). On every tick it reads the live mummies and records:
 *
 * - **Overlap**: two live mummies' bodies touching (`bodiesTouch`, ADR 0005's contact test),
 *   as episodes per pair, with their length and the pair's states when the episode began.
 * - **Awareness**: how many are in `alert`, `chase` or `search` at once.
 * - **On screen**: how many stand inside the game camera's frame, from the real camera rig
 *   (`createCameraRig`, `look.camera`, lag included) at 16:9. A mummy is on screen when its
 *   feet, chest or eyes project inside the frustum, walls ignored (M2's readability window).
 * - **Thinning**: `watchThinning`'s figures.
 *
 * Generator health is separate (`generatorHealth`): `generateLevelTraced` over many seeds.
 *
 * Seeds are real run seeds: run base `b` plays level `i` with `levelSeed(b, i)`. Consecutive
 * small seeds would share most of `generateLevel`'s six candidates (it tries seed + attempt).
 *
 * `pnpm sim:levels` runs the full report; `level-stats.test.ts` smoke-runs it.
 */
import { Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { bodiesTouch } from '@core/blade';
import { generateLevelTraced, LEVEL_CONFIGS, levelSeed, measureLevel } from '@core/generator';
import type { GenerationTrace, LevelConfig } from '@core/generator';
import type { MummyState } from '@core/mummy-ai';
import { TICK_MS } from '@game/sim';
import { createCameraRig } from '@render/camera-rig';
import { look } from '@render/look';
import { levelRun } from './level-sim';
import { walkThenWait, watchThinning } from './mummy-thinning';
import type { ThinningSeed } from './mummy-thinning';

/** The heights a mummy can be seen at: feet, chest, eyes (the 2.1 m figure, head craned). */
const SIGHT_HEIGHTS = [0, 1, 1.95] as const;
const ASPECT = 16 / 9;
const AWARE: ReadonlySet<MummyState> = new Set(['alert', 'chase', 'search']);
/** Counts the "at once" figures report: 2, 3, 4 and 5 or more. */
export const AT_ONCE = [2, 3, 4, 5] as const;

/** Run bases 1..n, each giving level `index` its real run seed. */
export const runSeeds = (index: number, n: number): number[] =>
  Array.from({ length: n }, (_, k) => levelSeed(k + 1, index));

export interface Overlap {
  /** Trap-order indices, low first. */
  pair: [number, number];
  startMs: number;
  /** How long the bodies stayed touching, ms, inclusive (one tick is `TICK_MS`; the run's end closes an open episode). */
  ms: number;
  /** The two states when the episode began, sorted, joined with "+". */
  states: string;
  /** Began before the hero reached the chest. */
  duringWalk: boolean;
  /** Either body was inside the camera's frame when it began. */
  onScreen: boolean;
}

/** Ticks in a phase, and how many of them had at least n mummies doing something. */
export interface AtOnce {
  ticks: number;
  /** Per n in `AT_ONCE`: ticks with ≥ n. */
  atLeast: Record<number, number>;
  max: number;
  /** Level time when `max` was first reached, ms. */
  maxAtMs: number;
}

export interface LevelSeedStats {
  seed: number;
  mummies: number;
  /** Level time the walk took (the chest opened), ms; null if it didn't finish. */
  walkMs: number | null;
  overlaps: Overlap[];
  /** Whole run, and walk only. */
  aware: { all: AtOnce; walk: AtOnce };
  onScreen: { all: AtOnce; walk: AtOnce };
  /** Aware and on screen; aware and off screen (the edge markers' load). */
  awareOnScreen: AtOnce;
  awareOffScreen: AtOnce;
  /** Live at the end. */
  aliveAtEnd: number;
  thinning: ThinningSeed;
}

const atOnce = (): AtOnce => ({
  ticks: 0,
  atLeast: Object.fromEntries(AT_ONCE.map((n) => [n, 0])),
  max: 0,
  maxAtMs: 0,
});

const count = (a: AtOnce, n: number, atMs: number) => {
  a.ticks++;
  if (n > a.max) {
    a.max = n;
    a.maxAtMs = atMs;
  }
  for (const k of AT_ONCE) if (n >= k) a.atLeast[k] = (a.atLeast[k] ?? 0) + 1;
};

export function levelSeedStats(
  index: number,
  seed: number,
  seconds: number,
  configs: readonly LevelConfig[] = LEVEL_CONFIGS,
): LevelSeedStats {
  const run = levelRun(index, seed, configs);
  const { sim } = run;
  sim.ignoreHazards = true;
  const thinning = watchThinning(run, seed);
  let walkMs: number | null = null;
  sim.on('chestOpened', () => {
    walkMs ??= sim.levelAt(0);
  });

  const camera = new PerspectiveCamera(look.camera.fov, ASPECT, look.camera.near, look.camera.far);
  const rig = createCameraRig(camera);
  const frustum = new Frustum();
  const viewProj = new Matrix4();
  const point = new Vector3();

  const out: LevelSeedStats = {
    seed,
    mummies: sim.mummies().length,
    walkMs: null,
    overlaps: [],
    aware: { all: atOnce(), walk: atOnce() },
    onScreen: { all: atOnce(), walk: atOnce() },
    awareOnScreen: atOnce(),
    awareOffScreen: atOnce(),
    aliveAtEnd: 0,
    thinning,
  };
  /** Open overlap episodes by pair key. */
  const open = new Map<string, Overlap>();

  const onTick = () => {
    const t = sim.levelAt(0);
    rig.update(sim.heroPosition(0), sim.heroFacing(), sim.timeAt(0));
    camera.updateMatrixWorld();
    viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProj);

    const live = sim.mummies().filter((m) => m.alive);
    const pos = live.map((m) => sim.mummyPosition(m.index, 0));
    let aware = 0;
    let seen = 0;
    let awareSeen = 0;
    const inFrame = pos.map((p) =>
      SIGHT_HEIGHTS.some((y) => frustum.containsPoint(point.set(p.x, y, p.z))),
    );
    for (const [k, m] of live.entries()) {
      const visible = inFrame[k] ?? false;
      const isAware = AWARE.has(m.state);
      if (isAware) aware++;
      if (visible) seen++;
      if (isAware && visible) awareSeen++;
    }
    const walking = walkMs === null;
    count(out.aware.all, aware, t);
    count(out.onScreen.all, seen, t);
    count(out.awareOnScreen, awareSeen, t);
    count(out.awareOffScreen, aware - awareSeen, t);
    if (walking) {
      count(out.aware.walk, aware, t);
      count(out.onScreen.walk, seen, t);
    }

    const touching = new Set<string>();
    for (let a = 0; a < live.length; a++) {
      for (let b = a + 1; b < live.length; b++) {
        const pa = pos[a];
        const pb = pos[b];
        const ma = live[a];
        const mb = live[b];
        if (!pa || !pb || !ma || !mb || !bodiesTouch(pa, pb)) continue;
        const key = `${ma.index},${mb.index}`;
        touching.add(key);
        if (!open.has(key)) {
          open.set(key, {
            pair: [ma.index, mb.index],
            startMs: t,
            ms: TICK_MS,
            states: [ma.state, mb.state].sort().join('+'),
            duringWalk: walking,
            onScreen: (inFrame[a] ?? false) || (inFrame[b] ?? false),
          });
        }
      }
    }
    for (const [key, o] of open) {
      if (touching.has(key)) o.ms = t - o.startMs + TICK_MS;
      else {
        out.overlaps.push(o);
        open.delete(key);
      }
    }
  };

  walkThenWait(run, seconds, onTick);
  for (const o of open.values()) out.overlaps.push(o);
  out.walkMs = walkMs;
  out.aliveAtEnd = sim.mummies().filter((m) => m.alive).length;
  return out;
}

export interface LevelReport {
  label: string;
  index: number;
  config: LevelConfig;
  seconds: number;
  seeds: LevelSeedStats[];
}

export function levelReport(
  label: string,
  index: number,
  seeds: readonly number[],
  seconds = 60,
  configs: readonly LevelConfig[] = LEVEL_CONFIGS,
): LevelReport {
  const config = configs[index];
  if (!config) throw new RangeError(`no config at ${index}`);
  return {
    label,
    index,
    config,
    seconds,
    seeds: seeds.map((s) => levelSeedStats(index, s, seconds, configs)),
  };
}

// ---------------------------------------------------------------------------------------
// Generator health

export interface GenSeed {
  seed: number;
  trace: GenerationTrace;
  ms: number;
  /** Mummies placed (the generator places what fits; the config asks for `mummies`). */
  mummies: number;
  critLen: number;
  /** Hazards per 10 critical tiles, as the generator scores it (before wall spikes). */
  density: number;
  /** The same with the wall spikes the player meets. */
  densityWithWallSpikes: number;
  wallSpikesDropped: boolean;
}

export interface GenReport {
  label: string;
  index: number;
  config: LevelConfig;
  seeds: GenSeed[];
}

export function generatorHealth(
  label: string,
  index: number,
  seeds: readonly number[],
  configs: readonly LevelConfig[] = LEVEL_CONFIGS,
): GenReport {
  const config = configs[index];
  if (!config) throw new RangeError(`no config at ${index}`);
  const rows = seeds.map((seed): GenSeed => {
    const t0 = performance.now();
    const { level, trace } = generateLevelTraced(index, seed, configs);
    const ms = performance.now() - t0;
    const played = measureLevel(level);
    const scored = measureLevel({
      ...level,
      traps: level.traps.filter((t) => t.type !== 'wallSpike'),
    });
    return {
      seed,
      trace,
      ms,
      mummies: played.mummies,
      critLen: scored.critLen,
      density: scored.hazardDensity,
      densityWithWallSpikes: played.hazardDensity,
      wallSpikesDropped: level.wallSpikesDropped,
    };
  });
  return { label, index, config, seeds: rows };
}

// ---------------------------------------------------------------------------------------
// Formatting (markdown tables for `docs/sim/levels-5-10.md`)

const pct = (x: number) => `${(x * 100).toFixed(x > 0 && x < 0.01 ? 1 : 0)}%`;
const fix = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '–');
const mean = (xs: readonly number[]) =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
const quantile = (xs: readonly number[], q: number) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? NaN;
};
const share = <T>(xs: readonly T[], f: (x: T) => boolean) =>
  xs.length ? xs.filter(f).length / xs.length : 0;
const row = (cells: readonly (string | number)[]) => `| ${cells.join(' | ')} |`;
const table = (head: readonly string[], rows: readonly (readonly (string | number)[])[]) =>
  [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');

export const configCell = (c: LevelConfig) =>
  `${c.mummies} m, ${c.trapCount} t, ${c.rooms} r, lf ${c.loopFactor}, ` +
  `p ${c.patrolRange[0]}–${c.patrolRange[1]}, crit ${c.targetCrit}, dens ${c.targetDensity}`;

export function formatConfigs(reports: readonly { label: string; config: LevelConfig }[]): string {
  return table(
    ['level', 'mummies', 'traps', 'rooms', 'loopFactor', 'patrol', 'targetCrit', 'targetDensity'],
    reports.map(({ label, config: c }) => [
      label,
      c.mummies,
      c.trapCount,
      c.rooms,
      c.loopFactor,
      `${c.patrolRange[0]}–${c.patrolRange[1]}`,
      c.targetCrit,
      c.targetDensity,
    ]),
  );
}

export function formatGenerator(reports: readonly GenReport[]): string {
  return table(
    [
      'level',
      'seeds',
      'fair candidate kept',
      'wider / level 0',
      'attempts (mean, max)',
      'fair of 6',
      'ms (median, p95, max)',
      'mummies placed (mean; < asked)',
      'critLen (mean ± sd) vs target',
      'density vs target',
      'with wall spikes',
      'wall spikes dropped',
    ],
    reports.map((r) => {
      const s = r.seeds;
      const ms = s.map((x) => x.ms);
      const crit = s.map((x) => x.critLen);
      const critMean = mean(crit);
      const sd = Math.sqrt(mean(crit.map((c) => (c - critMean) ** 2)));
      return [
        r.label,
        s.length,
        pct(share(s, (x) => x.trace.path === 'candidate')),
        `${pct(share(s, (x) => x.trace.path === 'wider'))} / ${pct(share(s, (x) => x.trace.path === 'level0'))}`,
        `${fix(mean(s.map((x) => x.trace.attempts)), 2)}, ${Math.max(...s.map((x) => x.trace.attempts))}`,
        fix(mean(s.map((x) => x.trace.fairCandidates)), 2),
        `${fix(quantile(ms, 0.5))}, ${fix(quantile(ms, 0.95))}, ${fix(Math.max(...ms))}`,
        `${fix(mean(s.map((x) => x.mummies)), 2)}; ${pct(share(s, (x) => x.mummies < r.config.mummies))}`,
        `${fix(critMean)} ± ${fix(sd)} vs ${r.config.targetCrit}`,
        `${fix(mean(s.map((x) => x.density)), 2)} vs ${r.config.targetDensity}`,
        fix(mean(s.map((x) => x.densityWithWallSpikes)), 2),
        pct(share(s, (x) => x.wallSpikesDropped)),
      ];
    }),
  );
}

const minutes = (r: LevelReport) => (r.seeds.length * r.seconds) / 60;

export function formatOverlap(reports: readonly LevelReport[]): string {
  const main = table(
    [
      'level',
      'seeds with any overlap',
      'overlaps / min',
      'duration ms (median, p90, max)',
      'begun during the walk',
      'on screen at onset',
      'per seed with any (mean, max)',
      'pairs that met (seed mean)',
    ],
    reports.map((r) => {
      const all = r.seeds.flatMap((s) => s.overlaps);
      const ms = all.map((o) => o.ms);
      const pairs = r.seeds.map((s) => new Set(s.overlaps.map((o) => o.pair.join())).size);
      const hit = r.seeds.filter((s) => s.overlaps.length > 0).map((s) => s.overlaps.length);
      return [
        r.label,
        pct(share(r.seeds, (s) => s.overlaps.length > 0)),
        fix(all.length / minutes(r), 2),
        all.length
          ? `${fix(quantile(ms, 0.5), 0)}, ${fix(quantile(ms, 0.9), 0)}, ${fix(Math.max(...ms), 0)}`
          : '–',
        all.length
          ? `${all.filter((o) => o.duringWalk).length} (${pct(share(all, (o) => o.duringWalk))})`
          : '–',
        all.length ? pct(share(all, (o) => o.onScreen)) : '–',
        hit.length ? `${fix(mean(hit))}, ${Math.max(...hit)}` : '–',
        fix(mean(pairs), 2),
      ];
    }),
  );
  const states = [
    ...new Set(reports.flatMap((r) => r.seeds.flatMap((s) => s.overlaps.map((o) => o.states)))),
  ].sort();
  const byState = table(
    ['level', 'overlaps', ...states],
    reports.map((r) => {
      const all = r.seeds.flatMap((s) => s.overlaps);
      return [
        r.label,
        all.length,
        ...states.map((st) => (all.length ? pct(share(all, (o) => o.states === st)) : '–')),
      ];
    }),
  );
  return `${main}\n\nThe pair's states when each overlap began (share of that level's overlaps):\n\n${byState}`;
}

function atOnceCells(r: LevelReport, pick: (s: LevelSeedStats) => AtOnce): (string | number)[] {
  const per = r.seeds.map(pick);
  const ticks = per.reduce((a, x) => a + x.ticks, 0);
  return [
    Math.max(...per.map((x) => x.max)),
    ...AT_ONCE.flatMap((n) => {
      const seeds = share(per, (x) => (x.atLeast[n] ?? 0) > 0);
      const time = ticks ? per.reduce((a, x) => a + (x.atLeast[n] ?? 0), 0) / ticks : 0;
      return [`${pct(seeds)} / ${pct(time)}`];
    }),
  ];
}

const atOnceHead = (what: string) => [
  'level',
  `most ${what} at once`,
  ...AT_ONCE.map((n) => `≥ ${n}: seeds / time`),
];

export function formatAtOnce(
  reports: readonly LevelReport[],
  what: string,
  pick: (s: LevelSeedStats) => AtOnce,
): string {
  return table(
    atOnceHead(what),
    reports.map((r) => [r.label, ...atOnceCells(r, pick)]),
  );
}

export function formatThinningTable(reports: readonly LevelReport[]): string {
  const states: MummyState[] = ['patrol', 'alert', 'chase', 'search', 'return'];
  return table(
    [
      'level',
      'walk s (median)',
      'chest reached',
      'a mummy leaves patrol',
      'a mummy dies on a blade',
      'blade deaths by state',
      'a mummy dies on a flame or spike',
      'mummies dead at 60 s (mean of placed)',
    ],
    reports.map((r) => {
      const t = r.seeds.map((s) => s.thinning);
      const deaths = t.flatMap((x) => x.bladeDeaths);
      const byState = states
        .filter((st) => deaths.includes(st))
        .map((st) => `${st} ${deaths.filter((d) => d === st).length}`)
        .join(', ');
      const placed = r.seeds.reduce((a, s) => a + s.mummies, 0);
      const dead = r.seeds.reduce((a, s) => a + s.mummies - s.aliveAtEnd, 0);
      const walks = r.seeds.flatMap((s) => (s.walkMs === null ? [] : [s.walkMs / 1000]));
      return [
        r.label,
        fix(quantile(walks, 0.5)),
        pct(share(t, (x) => x.reachedChest)),
        pct(share(t, (x) => x.leftPatrol)),
        pct(share(t, (x) => x.bladeDeaths.length > 0)),
        byState || 'none',
        pct(share(t, (x) => x.otherDeaths > 0)),
        `${fix(dead / Math.max(1, r.seeds.length), 2)} of ${fix(placed / Math.max(1, r.seeds.length), 2)}`,
      ];
    }),
  );
}

/**
 * The seed (and level time) where each level first reaches its worst case: the prototype
 * for "Do several mummies read at once?" pins these.
 */
export function formatWorst(reports: readonly LevelReport[]): string {
  const worst = (r: LevelReport, pick: (s: LevelSeedStats) => AtOnce) => {
    let best: LevelSeedStats | undefined;
    for (const s of r.seeds) if (!best || pick(s).max > pick(best).max) best = s;
    if (!best) return '–';
    const a = pick(best);
    return `${a.max}: seed ${best.seed} at ${fix(a.maxAtMs / 1000)} s`;
  };
  return table(
    ['level', 'most aware', 'most on screen', 'most aware on screen', 'most aware off screen'],
    reports.map((r) => [
      r.label,
      worst(r, (s) => s.aware.all),
      worst(r, (s) => s.onScreen.all),
      worst(r, (s) => s.awareOnScreen),
      worst(r, (s) => s.awareOffScreen),
    ]),
  );
}
