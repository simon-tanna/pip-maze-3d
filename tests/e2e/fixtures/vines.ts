/**
 * vines.spec and vines-captures' shared steps: the dev window's vine view, the live
 * chances, and the walk from the start to the first reachable span.
 */
import type { Page } from '@playwright/test';
import { expect, LEVEL_0, LEVEL_1 } from './game';
import type { DevGameWindow, GameDriver, Move, Route, SimSnapshot } from './game';
import { planProps } from '../../../src/core/decor';
import type { PropChances, SpanPlacement } from '../../../src/core/decor';
import { bfsPath, generateLevel } from '../../../src/core/generator';
import type { Level } from '../../../src/core/generator';
import { tileKey } from '../../../src/core/grid';
import type { Dir } from '../../../src/core/grid-input';
import { startTile } from '../../../src/core/level';

export interface VineMesh {
  name: string;
  count: number;
  visible: boolean;
}

export interface VinesWindow extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    vines: {
      group: { children: VineMesh[] };
      motion(): { swayAmp: number };
      fades(): readonly number[];
    };
    hero: { visible: boolean };
    guard: { violations: unknown[] };
    composer: { render(): void };
    renderer: {
      domElement: HTMLCanvasElement;
      info: { programs: { cacheKey: string }[] | null };
    };
    camera: {
      position: { set(x: number, y: number, z: number): void };
      lookAt(x: number, y: number, z: number): void;
      updateMatrixWorld(): void;
    };
    look: {
      camera: { up: number; back: number; lead: number };
      decor: PropChances & { spanFadeMs: number };
    };
  };
}

/** `look.decor`'s chances and fade time, live. */
export const chances = (page: Page) =>
  page.evaluate(() => {
    const { vineChance, spanChance, curtainChance, spanFadeMs } = (window as unknown as VinesWindow)
      .__game.look.decor;
    return { vineChance, spanChance, curtainChance, spanFadeMs };
  });

const DIR_OF: Record<string, Dir> = {
  '0,-1': 'north',
  '0,1': 'south',
  '-1,0': 'west',
  '1,0': 'east',
};

/** BFS from the start to `span`, never through a trap tile, a mummy patrol or the chest. */
function movesTo(level: Level, span: SpanPlacement): Move[] | null {
  const blocked = new Set<string>([tileKey(level.exitCol, level.exitRow)]);
  for (const t of level.traps) {
    if (t.type === 'mummy') {
      for (let c = t.patrolCols[0]; c <= t.patrolCols[1]; c++) blocked.add(tileKey(c, t.row));
    } else blocked.add(tileKey(t.col, t.row));
  }
  const start = startTile(level.map);
  const path = bfsPath(level.map, start.col, start.row, span.col, span.row, blocked);
  if (!path) return null;
  const moves: [Dir, number][] = [];
  for (let i = 1; i < path.length; i++) {
    const [c0, r0] = path[i - 1] as [number, number];
    const [c1, r1] = path[i] as [number, number];
    const dir = DIR_OF[`${c1 - c0},${r1 - r0}`] as Dir;
    const last = moves.at(-1);
    if (last?.[0] === dir) last[1]++;
    else moves.push([dir, 1]);
  }
  return moves;
}

export interface UnderSpan {
  route: Route;
  index: number;
  span: SpanPlacement;
  moves: Move[];
}

/** The first span on level 0 (else level 1), in plan order, reachable from the start. */
export function firstReachableSpan(c: PropChances): UnderSpan {
  for (const route of [LEVEL_0, LEVEL_1]) {
    const level = generateLevel(route.level, route.seed);
    const { spans } = planProps(level, route.seed, c);
    for (const [index, span] of spans.entries()) {
      const moves = movesTo(level, span);
      if (moves) return { route, index, span, moves };
    }
  }
  throw new Error(
    `seed ${LEVEL_0.seed}: no span on level 0 or 1 is reachable from the start without crossing a hazard`,
  );
}

/** Boot the span's level, walk under it (hazards off as a belt to the BFS's braces), let the fade run out. */
export async function walkUnder(game: GameDriver): Promise<UnderSpan & { at: SimSnapshot }> {
  const page = game.page;
  await game.boot(LEVEL_0);
  let c = await chances(page);
  const under = firstReachableSpan(c);
  if (under.route !== LEVEL_0) {
    await game.boot(under.route);
    c = await chances(page);
  }
  await game.hazardsOff(true);
  const at = await game.walk(under.moves, { frames: 'last' });
  expect(at.tile).toEqual({ col: under.span.col, row: under.span.row });
  await game.advance(c.spanFadeMs + 50);
  return { ...under, at };
}
