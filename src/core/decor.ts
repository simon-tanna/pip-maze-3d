/**
 * Decor plan (slice ticket 16): v2's `planDecor` (environment.js). Purely visual: nothing
 * in play reads it, and it never mutates the level.
 *
 * Its rng is `tileRng(seed, col + 500, row + 500)` (`DECOR_STREAM`), a per-tile hash stream of its own, so
 * it never draws from the generator's `mulberry32` stream. The first two draws per tile are
 * v2's (the chance roll, then the kind), so the tiles and kinds match v2 seed for seed; the
 * 3D placement jitter comes from two more draws after them.
 */
import { criticalPath, SPAWN_SAFE_RADIUS, tileRng, tilesWithin } from './generator';
import type { Level, TileMap } from './generator';
import { tileKey } from './grid';
import { startTile } from './level';

/** Per-tile rng stream offsets (`tileRng(seed, col + N, row + N)`); `hazards.ts` uses 1000. */
export const DECOR_STREAM = 500;
export const CURTAIN_STREAM = 1500;
export const SPAN_STREAM = 2500;

/** v2's `DECOR_KINDS` (hazard-art.js), in its order: the kind draw indexes into it. */
export const DECOR_KINDS = ['bones', 'rubble', 'moss', 'pot'] as const;
export type DecorKind = (typeof DECOR_KINDS)[number];

/** Every prop the view instances: v2's kinds, then the vines (ticket 18, not a v2 port). */
export const PROP_KINDS = [...DECOR_KINDS, 'vine'] as const;
export type PropKind = (typeof PROP_KINDS)[number];

/** v2's `DECOR_CHANCE`: the share of eligible tiles that get a prop. */
export const DECOR_CHANCE = 0.12;

/** The default share of wall-north floor tiles that get a vine (`look.decor.vineChance`). */
export const VINE_CHANCE = 0.18;

/** The wall a prop hugs. v2 only dresses tiles with a wall north, west or east. */
export type DecorSide = 'n' | 'e' | 'w';

export interface DecorPlacement {
  col: number;
  row: number;
  kind: PropKind;
  side: DecorSide;
  /** Where along the wall the prop sits, in [0, 1) (render maps it to an offset). */
  shift: number;
  /** A jitter in [0, 1): a floor prop's yaw, a vine's length (render maps it). */
  turn: number;
}

/** v2's `isOpen`: inside the map and not a wall. */
function isOpen(map: TileMap, col: number, row: number): boolean {
  const v = map[row]?.[col];
  return v !== undefined && v !== 1;
}

/**
 * Tiles decor must leave clear, as `tileKey` strings: v2's set from Game.js (the critical
 * path, every trap tile and mummy patrol, the keys and the coins) plus the spawn zone.
 * A fresh set per call; `planProps` computes it once for both planners.
 */
export function decorAvoid(level: Level): Set<string> {
  const { map } = level;
  const start = startTile(map);
  const exit = { col: level.exitCol, row: level.exitRow };
  const avoid = criticalPath(map, start, level.key, level.key2, exit);
  for (const t of level.traps) {
    if (t.type === 'mummy') {
      for (let c = t.patrolCols[0]; c <= t.patrolCols[1]; c++) avoid.add(tileKey(c, t.row));
    } else avoid.add(tileKey(t.col, t.row));
  }
  for (const k of [level.key, level.key2, ...level.coins]) if (k) avoid.add(tileKey(k.col, k.row));
  for (const k of tilesWithin(map, start, SPAWN_SAFE_RADIUS)) avoid.add(k);
  return avoid;
}

/**
 * Sparse, wall-hugging decor for a level: only plain floor (map value 0) with a wall to the
 * north, west or east, never on a tile in `avoid` (default `decorAvoid(level)`). Moss only
 * grows under a wall to the north. Same level and seed, same plan.
 */
export function planDecor(
  level: Level,
  seed: number,
  chance = DECOR_CHANCE,
  avoid: ReadonlySet<string> = decorAvoid(level),
): DecorPlacement[] {
  const { map } = level;
  const out: DecorPlacement[] = [];
  for (let row = 0; row < map.length; row++) {
    const cells = map[row] ?? [];
    for (let col = 0; col < cells.length; col++) {
      if (cells[col] !== 0 || avoid.has(tileKey(col, row))) continue;
      const wallN = !isOpen(map, col, row - 1);
      const wallW = !isOpen(map, col - 1, row);
      const wallE = !isOpen(map, col + 1, row);
      if (!wallN && !wallW && !wallE) continue;
      const rng = tileRng(seed, col + DECOR_STREAM, row + DECOR_STREAM);
      if (rng() >= chance) continue;
      const kinds = wallN ? DECOR_KINDS : DECOR_KINDS.filter((k) => k !== 'moss');
      const kind = kinds[Math.floor(rng() * kinds.length)] ?? 'bones';
      const side: DecorSide = wallN ? 'n' : wallW ? 'w' : 'e';
      out.push({ col, row, kind, side, shift: rng(), turn: rng() });
    }
  }
  return out;
}

/**
 * Vines (ticket 18, not a v2 port) hanging from the cap of a wall to the north, over any
 * plain floor tile, never on a tile in `avoid` (default `decorAvoid(level)`). Their rng is
 * `tileRng(seed, col + 1500, row + 1500)` (`CURTAIN_STREAM`), a per-tile stream of their own, so they never
 * touch v2's draws (or the generator's): a vine may share its tile with moss or any other
 * prop, or have it to itself. Same level, seed and chance, same vines.
 */
export function planVines(
  level: Level,
  seed: number,
  chance = VINE_CHANCE,
  avoid: ReadonlySet<string> = decorAvoid(level),
): DecorPlacement[] {
  const { map } = level;
  const out: DecorPlacement[] = [];
  for (let row = 0; row < map.length; row++) {
    const cells = map[row] ?? [];
    for (let col = 0; col < cells.length; col++) {
      if (cells[col] !== 0 || isOpen(map, col, row - 1) || avoid.has(tileKey(col, row))) continue;
      const rng = tileRng(seed, col + CURTAIN_STREAM, row + CURTAIN_STREAM);
      if (rng() >= chance) continue;
      out.push({ col, row, kind: 'vine', side: 'n', shift: rng(), turn: rng() });
    }
  }
  return out;
}

export const SPAN_VARIANTS = 4;
export const CURTAIN_VARIANTS = 4;

/** The share of eligible corridor tiles that get a span (tuned to 15-25 per test level). */
export const SPAN_CHANCE = 0.11;

/** The share of wall-north floor tiles that get a curtain, besides those under a span. */
export const CURTAIN_CHANCE = 0.22;

/** 'ns': the span runs north-south (walls north and south of its tile); 'ew': west-east. */
export type SpanAxis = 'ns' | 'ew';

export interface SpanPlacement {
  col: number;
  row: number;
  axis: SpanAxis;
  variant: number;
  mirror: boolean;
  /** A jitter in [0, 1) (render maps it to a scale). */
  jitter: number;
}

export interface CurtainPlacement {
  col: number;
  row: number;
  variant: number;
  mirror: boolean;
  /** A jitter in [0, 1) (render maps it to a length). */
  jitter: number;
  /** Where along the wall the curtain sits, in [0, 1) (render maps it to an offset). */
  shift: number;
}

/**
 * Tiles spans and curtains must leave clear: every non-mummy trap tile, every mummy patrol
 * tile, the keys, the coins and the chest. Unlike `decorAvoid`, not the critical path or the
 * spawn zone: a span hangs high enough to walk under. A fresh set per call.
 */
export function spanAvoid(level: Level): Set<string> {
  const avoid = new Set<string>();
  for (const t of level.traps) {
    if (t.type === 'mummy') {
      for (let c = t.patrolCols[0]; c <= t.patrolCols[1]; c++) avoid.add(tileKey(c, t.row));
    } else avoid.add(tileKey(t.col, t.row));
  }
  for (const k of [level.key, level.key2, ...level.coins]) if (k) avoid.add(tileKey(k.col, k.row));
  avoid.add(tileKey(level.exitCol, level.exitRow));
  return avoid;
}

/**
 * Liana spans across corridors: plain floor with walls on two opposite sides (north and
 * south give 'ns', else west and east give 'ew'), never in `avoid` (default
 * `spanAvoid(level)`) and never 4-adjacent to another span. Scans row-major, from a
 * per-tile stream of its own (`SPAN_STREAM`). Same level, seed and chance, same spans.
 */
export function planSpans(
  level: Level,
  seed: number,
  chance = SPAN_CHANCE,
  avoid: ReadonlySet<string> = spanAvoid(level),
): SpanPlacement[] {
  const { map } = level;
  const out: SpanPlacement[] = [];
  const placed = new Set<string>();
  for (let row = 0; row < map.length; row++) {
    const cells = map[row] ?? [];
    for (let col = 0; col < cells.length; col++) {
      if (cells[col] !== 0 || avoid.has(tileKey(col, row))) continue;
      if (placed.has(tileKey(col - 1, row)) || placed.has(tileKey(col, row - 1))) continue;
      const axis: SpanAxis | null =
        !isOpen(map, col, row - 1) && !isOpen(map, col, row + 1)
          ? 'ns'
          : !isOpen(map, col - 1, row) && !isOpen(map, col + 1, row)
            ? 'ew'
            : null;
      if (!axis) continue;
      const rng = tileRng(seed, col + SPAN_STREAM, row + SPAN_STREAM);
      if (rng() >= chance) continue;
      const variant = Math.floor(rng() * SPAN_VARIANTS);
      const mirror = rng() < 0.5;
      out.push({ col, row, axis, variant, mirror, jitter: rng() });
      placed.add(tileKey(col, row));
    }
  }
  return out;
}

/**
 * Curtains on south faces: plain floor with a wall to the north, never in `avoid` (default
 * `spanAvoid(level)`). A tile gets one when its roll beats `chance`, or when an 'ns' span
 * (default `planSpans(level, seed)`) is on it. The roll is always drawn first, from a
 * per-tile stream of its own (`CURTAIN_STREAM`).
 */
export function planCurtains(
  level: Level,
  seed: number,
  chance = CURTAIN_CHANCE,
  avoid: ReadonlySet<string> = spanAvoid(level),
  spans: readonly SpanPlacement[] = planSpans(level, seed),
): CurtainPlacement[] {
  const { map } = level;
  const nsSpans = new Set(spans.filter((s) => s.axis === 'ns').map((s) => tileKey(s.col, s.row)));
  const out: CurtainPlacement[] = [];
  for (let row = 0; row < map.length; row++) {
    const cells = map[row] ?? [];
    for (let col = 0; col < cells.length; col++) {
      if (cells[col] !== 0 || isOpen(map, col, row - 1) || avoid.has(tileKey(col, row))) continue;
      const rng = tileRng(seed, col + CURTAIN_STREAM, row + CURTAIN_STREAM);
      if (rng() >= chance && !nsSpans.has(tileKey(col, row))) continue;
      const variant = Math.floor(rng() * CURTAIN_VARIANTS);
      const mirror = rng() < 0.5;
      out.push({ col, row, variant, mirror, jitter: rng(), shift: rng() });
    }
  }
  return out;
}

/** The chances `planProps` rolls with (`look.decor` satisfies it). */
export interface PropChances {
  vineChance: number;
  spanChance: number;
  curtainChance: number;
}

/**
 * A level's whole prop plan: `planDecor` then `planVines`, sharing one `decorAvoid` set,
 * and `planSpans` then `planCurtains` (fed the spans), sharing one `spanAvoid` set.
 */
export function planProps(
  level: Level,
  seed: number,
  chances: PropChances,
): { decor: DecorPlacement[]; spans: SpanPlacement[]; curtains: CurtainPlacement[] } {
  const avoid = decorAvoid(level);
  const decor = [
    ...planDecor(level, seed, DECOR_CHANCE, avoid),
    ...planVines(level, seed, chances.vineChance, avoid),
  ];
  const clear = spanAvoid(level);
  const spans = planSpans(level, seed, chances.spanChance, clear);
  const curtains = planCurtains(level, seed, chances.curtainChance, clear, spans);
  return { decor, spans, curtains };
}
