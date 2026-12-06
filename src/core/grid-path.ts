// Grid pathfinding and sight for actors on the tile map: a port of v2's
// `lib/grid-path.js`. Flat typed arrays and a head index instead of string keys
// and `queue.shift()`; the BFS buffers are allocated once per map and reused.
//
// The generator keeps its own `bfsPath` / `tilesWithin` (seed parity); don't merge them.
import type { TileMap } from './generator';
import type { GridPos } from './grid';

/** Vetoes a tile for `path`. Never consulted for the goal tile. */
export type IsBlocked = (col: number, row: number) => boolean;

export interface GridPathfinder {
  /**
   * BFS route from `from` (exclusive) to `to` (inclusive): `[]` when they are the
   * same tile, `null` when `to` is unreachable. Walls (`1`) always block;
   * `isBlocked(col, row)` vetoes any other tile except the goal.
   */
  path(from: GridPos, to: GridPos, isBlocked?: IsBlocked | null): GridPos[] | null;
  /** BFS step counts from `from` to every tile, through walls only (no `isBlocked`). */
  distanceField(from: GridPos): DistanceField;
  /** Row-major flat index of a tile (`row * cols + col`), for comparing tiles cheaply. */
  index(col: number, row: number): number;
}

export interface DistanceField {
  /** Steps from the origin to (col, row); `-1` for walls and unreachable tiles. */
  at(col: number, row: number): number;
}

// Same-row neighbours first, so patrollers prefer to stay on their row.
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const UNSEEN = -2;
const ROOT = -1;

const isWall = (map: TileMap, col: number, row: number): boolean => map[row]?.[col] === 1;

/**
 * A pathfinder bound to one map. Build it once per level (the map must not change
 * afterwards); every call reuses its buffers.
 */
export function createGridPathfinder(map: TileMap): GridPathfinder {
  const ROWS = map.length;
  const COLS = map[0]?.length ?? 0;
  const N = ROWS * COLS;
  const wall = new Uint8Array(N);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) wall[r * COLS + c] = isWall(map, c, r) ? 1 : 0;
  const parent = new Int32Array(N);
  const queue = new Int32Array(N);

  const index = (c: number, r: number): number => r * COLS + c;

  function path(from: GridPos, to: GridPos, isBlocked: IsBlocked | null = null): GridPos[] | null {
    const start = index(from.col, from.row);
    const goal = index(to.col, to.row);
    if (start === goal) return [];
    parent.fill(UNSEEN);
    parent[start] = ROOT;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    while (head < tail) {
      const cur = queue[head++] as number;
      if (cur === goal) {
        const out: GridPos[] = [];
        for (let i = cur; i !== start; i = parent[i] as number)
          out.push({ col: i % COLS, row: (i / COLS) | 0 });
        return out.reverse();
      }
      const c = cur % COLS;
      const r = (cur / COLS) | 0;
      for (const [dc, dr] of DIRS) {
        const nc = c + dc;
        const nr = r + dr;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const next = index(nc, nr);
        if (parent[next] !== UNSEEN || wall[next] === 1) continue;
        if (next !== goal && isBlocked && isBlocked(nc, nr)) continue;
        parent[next] = cur;
        queue[tail++] = next;
      }
    }
    return null;
  }

  function distanceField(from: GridPos): DistanceField {
    // Its own array, so the field outlives later calls; only the queue is shared.
    const dist = new Int16Array(N).fill(-1);
    const start = index(from.col, from.row);
    dist[start] = 0;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    while (head < tail) {
      const cur = queue[head++] as number;
      const c = cur % COLS;
      const r = (cur / COLS) | 0;
      for (const [dc, dr] of DIRS) {
        const nc = c + dc;
        const nr = r + dr;
        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
        const next = index(nc, nr);
        if (dist[next] !== -1 || wall[next] === 1) continue;
        dist[next] = (dist[cur] as number) + 1;
        queue[tail++] = next;
      }
    }
    return { at: (c, r) => dist[index(c, r)] as number };
  }

  return { path, distanceField, index };
}

/**
 * Bresenham sight line from `a` to `b` within `range` tiles (Euclidean, inclusive).
 * Walls (`1`) strictly between the ends block, and so does squeezing diagonally
 * between two wall corners. A tile never sees itself. v2's `MUMMY_SIGHT` is 5.
 */
export function hasLineOfSight(map: TileMap, a: GridPos, b: GridPos, range: number): boolean {
  let x = a.col;
  let y = a.row;
  const dx = Math.abs(b.col - x);
  const dy = Math.abs(b.row - y);
  if (dx === 0 && dy === 0) return false;
  if (dx * dx + dy * dy > range * range) return false;
  const sx = x < b.col ? 1 : -1;
  const sy = y < b.row ? 1 : -1;
  let err = dx - dy;
  while (x !== b.col || y !== b.row) {
    const e2 = 2 * err;
    const stepX = e2 > -dy;
    const stepY = e2 < dx;
    if (stepX && stepY && isWall(map, x + sx, y) && isWall(map, x, y + sy)) return false;
    if (stepX) {
      err -= dy;
      x += sx;
    }
    if (stepY) {
      err += dx;
      y += sy;
    }
    if ((x !== b.col || y !== b.row) && isWall(map, x, y)) return false;
  }
  return true;
}
