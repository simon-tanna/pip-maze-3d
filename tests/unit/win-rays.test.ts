import { describe, expect, it } from 'vitest';
import { AdditiveBlending, Quaternion, Vector3 } from 'three';
import type { DataTexture, MeshBasicMaterial, Mesh, Object3D } from 'three';
import type { MachineState } from '@game/state';
import { look } from '@render/look';
import { color } from '@render/palette';
import { createWinRays, glowTexture, raysTexture, RAY_COUNT } from '@render/win-rays';
import type { WinRaysFrame } from '@render/win-rays';

const named = (root: Object3D, name: string) => {
  const o = root.getObjectByName(name);
  if (!o) throw new Error(`no ${name}`);
  return o as Mesh;
};

describe('win rays', () => {
  it('warms a zero-scale prototype at creation', () => {
    const rays = createWinRays();
    const proto = named(rays.group, 'win_rays_prototype');
    expect(proto.scale.x).toBe(0);
    expect(proto.visible).toBe(true);
    const meshes: Mesh[] = [];
    proto.traverse((o) => {
      if ((o as Mesh).isMesh) meshes.push(o as Mesh);
    });
    expect(meshes).toHaveLength(2);
    for (const m of meshes) expect(m.frustumCulled).toBe(false);
  });

  const frame = (over: Partial<WinRaysFrame> = {}): WinRaysFrame => ({
    state: 'win' as MachineState,
    final: false,
    timeMs: 10_000,
    hero: { x: 6, z: 8 },
    cameraQuaternion: new Quaternion(),
    reduced: false,
    ...over,
  });
  /** Draw every prototype mesh once, as the first frame does. */
  const warmDraw = (root: Object3D) =>
    named(root, 'win_rays_prototype').traverse((o) => {
      if ((o as Mesh).isMesh)
        o.onAfterRender(...([] as unknown as Parameters<Mesh['onAfterRender']>));
    });
  const mat = (m: Mesh) => m.material as MeshBasicMaterial;

  it('after a warm draw, the real meshes show on show() at full scale', () => {
    const view = createWinRays();
    warmDraw(view.group);
    expect(named(view.group, 'win_rays_prototype').visible).toBe(false);
    const rays = named(view.group, 'win_rays_rays');
    const glow = named(view.group, 'win_rays_glow');
    expect(rays.visible).toBe(false);
    view.show(false, 0);
    expect(rays.visible && glow.visible).toBe(true);
    expect(rays.scale.x).toBeCloseTo(look.shell.raySize);
    expect(glow.scale.x).toBeCloseTo(look.shell.raySize * look.shell.glowScale);
    expect(rays.frustumCulled).toBe(true); // never passed through warmOnce
  });

  it('the real meshes share the prototype’s geometry and materials (no new program)', () => {
    const view = createWinRays();
    const proto = [
      named(view.group, 'win_rays_prototype_rays'),
      named(view.group, 'win_rays_prototype_glow'),
    ];
    const real = [named(view.group, 'win_rays_rays'), named(view.group, 'win_rays_glow')];
    real.forEach((m, i) => {
      expect(m.material).toBe(proto[i]?.material);
      expect(m.geometry).toBe(proto[i]?.geometry);
      expect(m.renderOrder).toBe(2);
      expect(mat(m).blending).toBe(AdditiveBlending);
      expect(mat(m).depthWrite).toBe(false);
      expect(mat(m).transparent).toBe(true);
    });
  });

  it('shows in win and closing only', () => {
    const view = createWinRays();
    const rays = named(view.group, 'win_rays_rays');
    for (const state of ['playing', 'leaving'] as MachineState[]) {
      view.update(frame({ state }));
      expect(rays.visible, state).toBe(false);
    }
    view.update(frame({ state: 'win' }));
    expect(rays.visible).toBe(true);
    view.update(frame({ state: 'closing' }));
    expect(rays.visible).toBe(true);
    view.update(frame({ state: 'building' }));
    expect(rays.visible).toBe(false);
    expect(view.tint).toBeNull();
  });

  it('gold on an ordinary Win, fire on the Final Win, times the gains, behind Pip', () => {
    const view = createWinRays();
    const rays = named(view.group, 'win_rays_rays');
    const glow = named(view.group, 'win_rays_glow');
    const s = look.shell;
    view.update(frame({ reduced: true }));
    expect(view.tint).toBe('GOLD');
    expect(mat(rays).color.equals(color('GOLD').multiplyScalar(s.rayGain))).toBe(true);
    expect(mat(glow).color.equals(color('GOLD').multiplyScalar(s.glowGain))).toBe(true);
    expect(rays.position.toArray()).toEqual([6, s.centreLift, 8 - s.behindPip]);
    view.update(frame({ state: 'building' }));
    view.update(frame({ final: true, reduced: true }));
    expect(view.tint).toBe('FIRE');
    expect(mat(rays).color.equals(color('FIRE').multiplyScalar(s.rayGain))).toBe(true);
  });

  it('fades in over rayFadeMs and spins once per raySpinS, both from when they show', () => {
    const view = createWinRays();
    const rays = named(view.group, 'win_rays_rays');
    const s = look.shell;
    view.update(frame({ timeMs: 1000 }));
    expect(mat(rays).color.r).toBe(0);
    view.update(frame({ timeMs: 1000 + s.rayFadeMs / 2 }));
    expect(mat(rays).color.r).toBeCloseTo(color('GOLD').r * s.rayGain * 0.5);
    view.update(frame({ timeMs: 1000 + s.rayFadeMs }));
    expect(mat(rays).color.r).toBeCloseTo(color('GOLD').r * s.rayGain);
    view.update(frame({ timeMs: 1000 + (s.raySpinS * 1000) / 4 }));
    const up = new Vector3(0, 1, 0).applyQuaternion(rays.quaternion);
    expect(up.x).toBeCloseTo(-1); // a quarter turn about the view axis
    expect(named(view.group, 'win_rays_glow').quaternion.equals(new Quaternion())).toBe(true);
  });

  it('neither fades nor spins under reduced motion, and faces the camera', () => {
    const view = createWinRays();
    const rays = named(view.group, 'win_rays_rays');
    const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.2);
    view.update(frame({ timeMs: 1000, reduced: true, cameraQuaternion: q }));
    expect(mat(rays).color.r).toBeCloseTo(color('GOLD').r * look.shell.rayGain);
    view.update(frame({ timeMs: 20_000, reduced: true, cameraQuaternion: q }));
    expect(rays.quaternion.angleTo(q)).toBeCloseTo(0);
  });
});

describe('win rays textures', () => {
  const at = (t: DataTexture, x: number, y: number) => {
    const { data, width } = t.image as { data: Uint8Array; width: number };
    return data[(y * width + x) * 4] ?? -1;
  };

  it('the rays: 14 wedges, full near the centre and none at the rim', () => {
    const t = raysTexture();
    expect(t.image.width).toBe(512);
    // Walk a ring at r = 120 and count the lit runs.
    let runs = 0;
    let prev = false;
    const N = 3600;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.PI / RAY_COUNT; // start in a gap
      const lit =
        at(t, Math.floor(256 + 120 * Math.cos(a)), Math.floor(256 + 120 * Math.sin(a))) > 64;
      if (lit && !prev) runs++;
      prev = lit;
    }
    expect(runs).toBe(RAY_COUNT);
    // Inside a wedge (its middle, angle π/14/2.6): full within 20 px, falling to none.
    const mid = Math.PI / RAY_COUNT / 2.6;
    const px = (r: number) =>
      at(t, Math.floor(256 + r * Math.cos(mid)), Math.floor(256 + r * Math.sin(mid)));
    expect(px(16)).toBeGreaterThan(245);
    expect(px(138)).toBeGreaterThan(120);
    expect(px(138)).toBeLessThan(135);
    expect(px(255)).toBeLessThan(3);
    expect(at(t, 0, 0)).toBe(0);
  });

  it('the glow: full at the centre, SHADOW’s luminance at 0.35, none at the rim', () => {
    const t = glowTexture();
    expect(t.image.width).toBe(256);
    expect(at(t, 128, 128)).toBeGreaterThan(250);
    const shadow = color('SHADOW').convertLinearToSRGB();
    const lum = 0.2126 * shadow.r + 0.7152 * shadow.g + 0.0722 * shadow.b;
    expect(at(t, 128 + Math.round(0.35 * 128), 128)).toBeCloseTo(255 * lum, -1);
    expect(at(t, 255, 128)).toBeLessThan(3);
  });

  it('takes its shape from look.shell when built (rayShare, rayInner, glowMid)', () => {
    const s = look.shell;
    const saved = { rayShare: s.rayShare, rayInner: s.rayInner, glowMid: s.glowMid };
    try {
      s.glowMid = 0.6;
      const shadow = color('SHADOW').convertLinearToSRGB();
      const lum = 0.2126 * shadow.r + 0.7152 * shadow.g + 0.0722 * shadow.b;
      expect(at(glowTexture(), 128 + Math.round(0.6 * 128), 128)).toBeCloseTo(255 * lum, -1);
      s.rayInner = 100;
      s.rayShare = 0.5;
      const t = raysTexture();
      // A wedge's middle is now at π/14/2: full out to 100 px.
      const mid = Math.PI / RAY_COUNT / 2;
      const px = (r: number) =>
        at(t, Math.floor(256 + r * Math.cos(mid)), Math.floor(256 + r * Math.sin(mid)));
      expect(px(90)).toBeGreaterThan(245);
    } finally {
      Object.assign(s, saved);
    }
  });
});
