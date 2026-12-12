/**
 * M2 ticket 01: the single-sample post buffer changes no pixel. Fixed frames of seed 42's
 * level 0 (the start's kit frame, a coin, the key, a live flame, a blade) are drawn through
 * the live chain and through M1's shipped chain (`__game.legacyPost`, both buffers 4×,
 * vignette off = pass disabled), each read back with `readPixels` in the draw's own task,
 * with the vignette on and off. Zero tolerance.
 *
 * Runs on SwiftShader (`chromium`) and on the real GPU (`gpu`, at 1920×1080):
 *   DEV_PORT=5201 pnpm exec playwright test --project=gpu post-identity
 */
import type { Page } from '@playwright/test';
import { expect, LEVEL_0, test } from './fixtures/game';
import type { DevGameWindow } from './fixtures/game';
import { tileToWorld } from '../../src/core/grid';
import type { WorldXZ } from '../../src/core/grid';

const TELEGRAPH_MS = 500; // HAZARD_TIMING.telegraph
const FLAME_CYCLE = 4500;
const FLAME = { col: 19, row: 7 };

/** Frame name → the tile the chase camera poses on (null: the rig's own start pose). */
const FRAMES: [string, { col: number; row: number } | null][] = [
  ['kit (start)', null],
  ['coin', { col: 4, row: 1 }],
  ['key', { col: 15, row: 3 }],
  ['flame (live)', FLAME],
  ['blade', { col: 24, row: 1 }],
];

interface Chain {
  render(): void;
}
interface Win extends DevGameWindow {
  __game: DevGameWindow['__game'] & {
    renderer: { domElement: HTMLCanvasElement; getContext(): WebGL2RenderingContext };
    camera: DevGameWindow['__game']['camera'] & {
      position: { set(x: number, y: number, z: number): void };
      lookAt(x: number, y: number, z: number): void;
      updateMatrixWorld(): void;
    };
    look: {
      camera: { lead: number; up: number; back: number };
      post: { vignette: boolean };
    };
    renderPost(): void;
    legacyPost(): Promise<Chain>;
    guard: { violations: unknown[] };
  };
  __legacy?: Chain;
}

interface Diff {
  width: number;
  height: number;
  /** Pixels that differ between the live and the legacy chain. */
  mismatched: number;
  maxChannelDiff: number;
  /** The live chain drawn twice: any difference means the frame isn't fixed. */
  repeatMismatched: number;
  /** Distinct-ish content check: the frame isn't blank. */
  litPixels: number;
}

async function compare(page: Page, tile: WorldXZ | null, vignette: boolean): Promise<Diff> {
  return page.evaluate(
    ({ tile, vignette }) => {
      const w = window as unknown as Win;
      const g = w.__game;
      const legacy = w.__legacy;
      if (!legacy) throw new Error('legacy chain not built');
      if (tile) {
        const cam = g.look.camera;
        const fz = tile.z - cam.lead;
        g.camera.position.set(tile.x, cam.up, fz + cam.back);
        g.camera.lookAt(tile.x, 0, fz);
        g.camera.updateMatrixWorld();
      }
      g.look.post.vignette = vignette;
      const gl = g.renderer.getContext();
      const { width, height } = g.renderer.domElement;
      const read = () => {
        const px = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return px;
      };
      g.renderPost();
      const live = read();
      legacy.render();
      const old = read();
      g.renderPost();
      const again = read();
      g.look.post.vignette = true;
      let mismatched = 0;
      let maxChannelDiff = 0;
      let repeatMismatched = 0;
      let litPixels = 0;
      for (let i = 0; i < live.length; i += 4) {
        let differs = false;
        let repeat = false;
        for (let c = 0; c < 4; c++) {
          const a = live[i + c] ?? 0;
          const d = Math.abs(a - (old[i + c] ?? 0));
          if (d > 0) differs = true;
          if (d > maxChannelDiff) maxChannelDiff = d;
          if (a !== again[i + c]) repeat = true;
        }
        if (differs) mismatched++;
        if (repeat) repeatMismatched++;
        if ((live[i] ?? 0) + (live[i + 1] ?? 0) + (live[i + 2] ?? 0) > 30) litPixels++;
      }
      return { width, height, mismatched, maxChannelDiff, repeatMismatched, litPixels };
    },
    { tile, vignette },
  );
}

test.setTimeout(180_000);

test("the single-sample post buffer is pixel-identical to M1's chain", async ({ game }) => {
  const { page } = game;
  // The legacy chain compiles a program the game never uses; its draws re-arm the rig
  // guard, so it must log no violation (the programs NFR stays clean in full runs).
  const guardErrors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && m.text().includes('[rig-guard]')) guardErrors.push(m.text());
  });
  await game.boot(LEVEL_0);
  await game.hazardsOff(true);
  await game.advance(100);
  await page.evaluate(async () => {
    const w = window as unknown as Win;
    w.__legacy = await w.__game.legacyPost();
  });

  for (const [name, at] of FRAMES) {
    if (name.startsWith('flame')) {
      // Advance into the flame's live window (1 s past its go-live).
      const flame = (
        await page.evaluate(() => (window as unknown as Win).__game.sim.flames())
      ).find((f) => f.tile.col === FLAME.col && f.tile.row === FLAME.row);
      if (!flame) throw new Error('no flame at the fixture tile');
      const now = (await game.snapshot()).levelMs;
      const cycles = Math.max(0, Math.ceil((now - flame.phase - TELEGRAPH_MS) / FLAME_CYCLE));
      const live = flame.phase + TELEGRAPH_MS + cycles * FLAME_CYCLE + 1000;
      await game.advance(live - now);
      const state = (
        await page.evaluate(() => (window as unknown as Win).__game.sim.flames())
      ).find((f) => f.tile.col === FLAME.col && f.tile.row === FLAME.row)?.state;
      expect(state).toBe('on');
    }
    const tile = at ? tileToWorld(at.col, at.row) : null;
    for (const vignette of [true, false]) {
      const d = await compare(page, tile, vignette);
      const label = `${name}, vignette ${vignette ? 'on' : 'off'} (${d.width}×${d.height})`;
      console.log(`[post-identity] ${label}: ${JSON.stringify(d)}`);
      expect(d.litPixels, `${label}: frame is drawn`).toBeGreaterThan(d.width * d.height * 0.05);
      expect(d.repeatMismatched, `${label}: frame is fixed`).toBe(0);
      expect(d.mismatched, `${label}: pixels differ (max ${d.maxChannelDiff})`).toBe(0);
    }
  }
  // Two rAF frames after the last legacy draw: the guard has checked them.
  const violations = await page.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
    return (window as unknown as Win).__game.guard.violations.length;
  });
  expect({ violations, guardErrors }).toEqual({ violations: 0, guardErrors: [] });
});
