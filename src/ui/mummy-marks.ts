/**
 * Mummy pops and edge markers (spec: HUD and overlays; map ticket 08), in the DOM, so the
 * post chain never touches them and they show through walls (nothing here is depth-tested).
 *
 * - **Pops:** "!" when a mummy goes `alert`, "?" when it goes `search` (v2's
 *   `setMummyAlert`). Each sits at the mummy's head plus `popLift` (re-projected every
 *   frame, so it rides with the mummy and the camera), and rises `popRise` px over `popMs`,
 *   Cubic-out, fading the same way. Reduced motion: the fade, no rise. A pop whose anchor is
 *   off the canvas isn't drawn (the marker covers that).
 * - **Edge markers:** an aware mummy (alert, chase or search) whose eyes are off the canvas
 *   gets its mark ("!" for alert and chase, "?" for search) pinned `edgeInset` px inside the
 *   canvas edge, on the ray from the centre towards it, with a chevron pointing out at it.
 *   It hands over to the in-world pop and eyes once the eyes are in frame. A patrolling or
 *   returning mummy gets none. Markers never animate, so reduced motion changes nothing.
 *
 * `src/ui` never imports three.js or `@render`: `main.ts` injects the projection
 * (`projectPoint`: NDC plus `behind`), the canvas rectangle, the mummies' head and eye
 * world positions (the mummy view's accessor), and the live tunables. Colours are the
 * palette's CSS variables (`--curse` fill, `--ink` stroke). Every pop runs on the injected
 * clock, so it pauses with the simulation.
 */
import { ease } from '@core/ease';
import type { MummyState } from '@core/mummy-ai';
import './mummy-marks.css';

/** A projected point: normalised device coordinates, and whether it is behind the camera. */
export interface ProjectedPoint {
  ndcX: number;
  ndcY: number;
  behind: boolean;
}

/** The canvas in viewport CSS px. */
export interface CanvasRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** In frame: where, in viewport CSS px. Off-screen: the inset edge point and the ray's angle. */
export type EdgePlacement =
  | { onScreen: true; x: number; y: number }
  /** `angle`: radians in CSS px space (0 right, π/2 down), from the centre towards the point. */
  | { onScreen: false; x: number; y: number; angle: number };

/**
 * Place a projected point for the HUD. In the view volume's x/y range (and in front of the
 * camera), its viewport CSS px. Otherwise the point `inset` px inside the canvas edge where
 * the ray from the canvas centre towards it crosses, and that ray's angle. A point behind
 * the camera comes out of the perspective divide mirrored, so its NDC is flipped first; it
 * is never in frame. One dead behind the centre pins to the bottom edge (behind a north
 * chase camera is south, which is down the screen).
 */
export function edgePlacement(
  ndc: { ndcX: number; ndcY: number },
  behind: boolean,
  rect: CanvasRect,
  inset: number,
): EdgePlacement {
  const nx = behind ? -ndc.ndcX : ndc.ndcX;
  const ny = behind ? -ndc.ndcY : ndc.ndcY;
  const hw = rect.width / 2;
  const hh = rect.height / 2;
  const cx = rect.left + hw;
  const cy = rect.top + hh;
  if (!behind && Math.abs(nx) <= 1 && Math.abs(ny) <= 1) {
    return { onScreen: true, x: cx + nx * hw, y: cy - ny * hh };
  }
  const dx = nx * hw;
  let dy = ny === 0 ? 0 : -ny * hh; // never −0: it would flip atan2's sign
  if (dx === 0 && dy === 0) dy = 1;
  const reachX = Math.max(0, hw - inset);
  const reachY = Math.max(0, hh - inset);
  const t = Math.min(
    dx === 0 ? Infinity : reachX / Math.abs(dx),
    dy === 0 ? Infinity : reachY / Math.abs(dy),
  );
  return { onScreen: false, x: cx + dx * t, y: cy + dy * t, angle: Math.atan2(dy, dx) };
}

export type Mark = '!' | '?';

/** The mark an aware state shows ("!" alert and chase, "?" search); null when unaware. */
export function awareMark(state: MummyState): Mark | null {
  if (state === 'alert' || state === 'chase') return '!';
  if (state === 'search') return '?';
  return null;
}

export interface EdgeMarker {
  mark: Mark;
  x: number;
  y: number;
  angle: number;
}

/**
 * The marker rule: a live, aware mummy whose eyes are off the canvas (`eyes`, from
 * `edgePlacement`) gets a marker at the edge; anything else gets none.
 */
export function mummyMarker(
  mummy: { state: MummyState; alive: boolean },
  eyes: EdgePlacement,
): EdgeMarker | null {
  const mark = awareMark(mummy.state);
  if (!mummy.alive || mark === null || eyes.onScreen) return null;
  return { mark, x: eyes.x, y: eyes.y, angle: eyes.angle };
}

export interface PopTiming {
  popRise: number;
  popMs: number;
}

/**
 * A pop `ms` after it started: its rise (px) and opacity, both Cubic-out (v2's 600 ms
 * `Cubic.easeOut` y and alpha tween); no rise under reduced motion. Null outside its life.
 */
export function popFrame(
  ms: number,
  { popRise, popMs }: PopTiming,
  reducedMotion: boolean,
): { rise: number; opacity: number } | null {
  if (ms < 0 || ms >= popMs) return null;
  const k = ease.cubicOut(ms / popMs);
  return { rise: reducedMotion ? 0 : popRise * k, opacity: 1 - k };
}

export interface MummyMarksTiming extends PopTiming {
  /** The pop's font size, px. */
  popSize: number;
  /** The pop's height above the crown, m. */
  popLift: number;
  /** The marker's distance inside the canvas edge, and its font size, px. */
  edgeInset: number;
  edgeSize: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface MummyAnchors {
  /** The crown, world m (the pop sits `popLift` above it). */
  head: Vec3;
  /** Between the eyes, world m (the marker rule's on-screen test). */
  eyes: Vec3;
}

export interface MummyMarksOptions {
  root: HTMLElement;
  /** The HUD clock, ms (pops start at `now()` and run on `update(now)`). */
  now(): number;
  /** The mummies this frame (`sim.mummies()`). */
  mummies(): readonly { index: number; state: MummyState; alive: boolean }[];
  /** Mummy `index`'s head and eyes as drawn this frame; null when it isn't drawn. */
  anchors(index: number): MummyAnchors | null;
  projectPoint(p: Vec3): ProjectedPoint;
  canvasRect(): CanvasRect;
  /** Live tunables, read every update. */
  timing: MummyMarksTiming;
  reducedMotion(): boolean;
}

export interface MummyMarks {
  /** A mummy changed state (`mummyState`): "!" on alert, "?" on search. */
  state(event: { index: number; state: MummyState }): void;
  /** A new level: drop every pop and marker. */
  level(): void;
  /** Place this frame's pops and markers (after the camera and the mummy view update). */
  update(now: number): void;
}

const CHEVRON = `<svg viewBox="0 0 12 16" aria-hidden="true"><path d="M2 2 L10 8 L2 14"/></svg>`;

interface Pop {
  index: number;
  at: number;
  el: HTMLElement;
}

export function createMummyMarks(opts: MummyMarksOptions): MummyMarks {
  const { timing } = opts;
  const layer = document.createElement('div');
  layer.className = 'mummy-marks';
  opts.root.append(layer);
  let pops: Pop[] = [];
  /** One marker element per mummy index, made on first use. */
  const markers = new Map<number, { el: HTMLElement; mark: HTMLElement; chevron: HTMLElement }>();

  const hide = (el: HTMLElement) => {
    el.style.visibility = 'hidden';
  };

  const marker = (index: number) => {
    let m = markers.get(index);
    if (!m) {
      const el = document.createElement('div');
      el.className = 'mummy-marker';
      el.dataset['hud'] = 'mummy-marker';
      const mark = document.createElement('span');
      mark.className = 'mummy-marker-mark';
      const chevron = document.createElement('span');
      chevron.className = 'mummy-marker-chevron';
      chevron.innerHTML = CHEVRON;
      el.append(chevron, mark);
      hide(el);
      layer.append(el);
      m = { el, mark, chevron };
      markers.set(index, m);
    }
    return m;
  };

  return {
    state({ index, state }) {
      const text = state === 'alert' ? '!' : state === 'search' ? '?' : null;
      if (text === null) return;
      // A new pop replaces the mummy's last (an alert straight after a search, say).
      for (const p of pops) if (p.index === index) p.el.remove();
      pops = pops.filter((p) => p.index !== index);
      const el = document.createElement('div');
      el.className = 'mummy-pop';
      el.dataset['hud'] = 'mummy-pop';
      el.textContent = text;
      hide(el);
      layer.append(el);
      pops.push({ index, at: opts.now(), el });
    },
    level() {
      for (const p of pops) p.el.remove();
      pops = [];
      for (const m of markers.values()) hide(m.el);
    },
    update(now) {
      const rect = opts.canvasRect();
      const reduced = opts.reducedMotion();
      layer.style.setProperty('--pop-size', `${timing.popSize}px`);
      layer.style.setProperty('--edge-size', `${timing.edgeSize}px`);

      pops = pops.filter((p) => {
        const f = popFrame(now - p.at, timing, reduced);
        if (!f) {
          p.el.remove();
          return false;
        }
        const a = opts.anchors(p.index);
        const at = a
          ? opts.projectPoint({ x: a.head.x, y: a.head.y + timing.popLift, z: a.head.z })
          : null;
        const placed = at ? edgePlacement(at, at.behind, rect, 0) : null;
        if (!placed?.onScreen) {
          hide(p.el);
          return true;
        }
        p.el.style.visibility = '';
        p.el.style.opacity = String(f.opacity);
        p.el.style.transform = `translate(${placed.x}px, ${placed.y - f.rise}px) translate(-50%, -100%)`;
        return true;
      });

      const seen = new Set<number>();
      for (const m of opts.mummies()) {
        const a = opts.anchors(m.index);
        if (!a) continue;
        const p = opts.projectPoint(a.eyes);
        const on = mummyMarker(m, edgePlacement(p, p.behind, rect, timing.edgeInset));
        if (!on) continue;
        seen.add(m.index);
        const { el, mark, chevron } = marker(m.index);
        mark.textContent = on.mark;
        el.dataset['mark'] = on.mark;
        el.style.visibility = '';
        el.style.transform = `translate(${on.x}px, ${on.y}px) translate(-50%, -50%)`;
        // The chevron sits on the ray, outboard of the mark, pointing out at the mummy.
        const r = timing.edgeSize * 0.6;
        chevron.style.transform = `translate(${Math.cos(on.angle) * r}px, ${Math.sin(on.angle) * r}px) rotate(${on.angle}rad)`;
      }
      for (const [index, m] of markers) if (!seen.has(index)) hide(m.el);
    },
  };
}
