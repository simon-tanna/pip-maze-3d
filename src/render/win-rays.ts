/**
 * The Win's rays (M3 ticket 13; spec: Win and Final Win → Rays). Two camera-facing
 * additive billboards behind Pip: 14 spinning wedges and a glow core. Both maps are
 * white-to-black `DataTexture`s filled in JS (so the view builds in Node); the colour is
 * the material's: `GOLD` on an ordinary Win (pickup gold, the treasure) and `FIRE` on
 * the Final Win (a named exception to the fire reservation), times `look.shell`'s gains.
 * A tint change compiles nothing.
 *
 * Programs: a separate zero-scale prototype shares the real meshes' geometry and
 * materials and is warmed with `warmOnce`, so the boot precompile and first frame see the
 * program; the real meshes are hidden until a Win and never pass through `warmOnce`.
 *
 * Shown in `win` and `closing` (the iris closes over them), hidden otherwise. The fade-in
 * (`rayFadeMs`) and the spin (one turn per `raySpinS`) run on sim time from the moment
 * they show, and neither runs under reduced motion. No lights.
 */
import {
  AdditiveBlending,
  DataTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import type { Quaternion } from 'three';
import type { MachineState } from '@game/state';
import { look } from './look';
import { color, P } from './palette';
import { warmOnce } from './warm';

/** The rays' wedges (their shape is `look.shell`'s `rayShare` and `rayInner`). */
export const RAY_COUNT = 14;

/** States the rays show in. */
const SHOWN: ReadonlySet<MachineState> = new Set<MachineState>(['win', 'closing']);

export interface WinRaysFrame {
  state: MachineState;
  /** The Final Win: fire in place of gold. Read when the rays first show. */
  final: boolean;
  /** Sim time, ms. */
  timeMs: number;
  /** Pip's drawn position. */
  hero: { x: number; z: number };
  /** The camera's final orientation this frame (after the shell camera). */
  cameraQuaternion: Quaternion;
  reduced: boolean;
}

export interface WinRays {
  readonly group: Group;
  /** Show the rays (gold, or fire on the Final Win), fading in from `atMs`. */
  show(final: boolean, atMs: number): void;
  hide(): void;
  readonly visible: boolean;
  /** `'GOLD'` or `'FIRE'` while shown, else null (dev: e2e reads it). */
  readonly tint: 'GOLD' | 'FIRE' | null;
  /** Show or hide on the state, then face the camera, fade and spin. */
  update(frame: WinRaysFrame): void;
}

/** A white-to-black map, encoded as the prototype's canvas was (sRGB). */
function mapTexture(size: number, value: (x: number, y: number) => number): DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.round(255 * Math.min(1, Math.max(0, value(x, y))));
      data.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * 14 wedges, each `rayShare` of its slot, with a radial falloff from full (r ≤ `rayInner`
 * px of a 512² map) to none (r = 256). Reads `look.shell` when called.
 */
export function raysTexture(size = 512): DataTexture {
  const { rayShare, rayInner } = look.shell;
  const c = size / 2;
  const slot = (Math.PI * 2) / RAY_COUNT;
  const arc = slot * rayShare;
  const inner = (rayInner / 256) * c;
  return mapTexture(size, (x, y) => {
    const dx = x + 0.5 - c;
    const dy = y + 0.5 - c;
    const r = Math.hypot(dx, dy);
    if (r >= c) return 0;
    const falloff = r <= inner ? 1 : 1 - (r - inner) / (c - inner);
    const a = (Math.atan2(dy, dx) + Math.PI * 2) % slot;
    // Coverage across the wedge's two edges, a pixel wide (the canvas antialiased them).
    const inside = Math.min(a, arc - a) * Math.max(r, 1);
    return falloff * Math.min(1, Math.max(0, inside + 0.5));
  });
}

/** sRGB relative luminance of a palette colour, 0–1 in its own encoding. */
function luminance(hex: string): number {
  const ch = (i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
  return 0.2126 * ch(0) + 0.7152 * ch(1) + 0.0722 * ch(2);
}

/**
 * A radial falloff: full at the centre, `SHADOW`'s luminance at `glowMid` of the radius,
 * none at the edge. Reads `look.shell` when called.
 */
export function glowTexture(size = 256): DataTexture {
  const { glowMid } = look.shell;
  const c = size / 2;
  const mid = luminance(P.SHADOW);
  return mapTexture(size, (x, y) => {
    const t = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c;
    if (t >= 1) return 0;
    return t <= glowMid ? 1 + (mid - 1) * (t / glowMid) : mid * (1 - (t - glowMid) / (1 - glowMid));
  });
}

export function createWinRays(): WinRays {
  const geometry = new PlaneGeometry(1, 1);
  const material = (map: DataTexture) =>
    new MeshBasicMaterial({
      map,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
  const raysMaterial = material(raysTexture());
  const glowMaterial = material(glowTexture());
  const mesh = (m: MeshBasicMaterial, name: string) => {
    const o = new Mesh(geometry, m);
    o.name = name;
    o.renderOrder = 2;
    return o;
  };

  const group = new Group();
  group.name = 'win_rays';
  // Every program the rays draw with, from creation (`warm.ts`).
  const prototype = new Group();
  prototype.name = 'win_rays_prototype';
  prototype.add(
    mesh(raysMaterial, 'win_rays_prototype_rays'),
    mesh(glowMaterial, 'win_rays_prototype_glow'),
  );
  warmOnce(prototype);
  const rays = mesh(raysMaterial, 'win_rays_rays');
  const glow = mesh(glowMaterial, 'win_rays_glow');
  rays.visible = glow.visible = false;
  group.add(prototype, rays, glow);

  let tint: 'GOLD' | 'FIRE' | null = null;
  let shownAt = 0;
  const gold = color('GOLD');
  const fire = color('FIRE');

  const reveal = (final: boolean, atMs: number) => {
    tint = final ? 'FIRE' : 'GOLD';
    shownAt = atMs;
    rays.visible = glow.visible = true;
  };
  /** The billboards' size, live from `look.shell`. */
  const resize = () => {
    const s = look.shell;
    rays.scale.setScalar(s.raySize);
    glow.scale.setScalar(s.raySize * s.glowScale);
  };

  const api: WinRays = {
    group,
    show(final, atMs) {
      reveal(final, atMs);
      resize();
    },
    hide() {
      tint = null;
      rays.visible = glow.visible = false;
    },
    get visible() {
      return tint !== null;
    },
    get tint() {
      return tint;
    },
    update(f) {
      const want = SHOWN.has(f.state);
      if (want && tint === null) reveal(f.final, f.timeMs);
      else if (!want && tint !== null) api.hide();
      if (tint === null) return;
      const s = look.shell;
      const since = Math.max(0, f.timeMs - shownAt);
      const fade = f.reduced || s.rayFadeMs <= 0 ? 1 : Math.min(1, since / s.rayFadeMs);
      const base = tint === 'FIRE' ? fire : gold;
      raysMaterial.color.copy(base).multiplyScalar(s.rayGain * fade);
      glowMaterial.color.copy(base).multiplyScalar(s.glowGain * fade);
      for (const m of [rays, glow]) {
        m.position.set(f.hero.x, s.centreLift, f.hero.z - s.behindPip);
        m.quaternion.copy(f.cameraQuaternion);
      }
      resize();
      if (!f.reduced) rays.rotateZ((Math.PI * 2 * since) / 1000 / s.raySpinS);
    },
  };
  return api;
}
