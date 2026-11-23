import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { Material, Object3D, WebGLProgramParametersWithUniforms } from 'three';
import { gltfKit } from '@assets/models';
import type { Gltf } from '@assets/models';
import { CURTAIN_VARIANTS, SPAN_VARIANTS } from '@core/decor';
import type { CurtainPlacement, SpanPlacement } from '@core/decor';
import { MAP_COLS, MAP_ROWS } from '@core/generator';
import { TILE_SIZE, tileToWorld } from '@core/grid';
import { WALL_HEIGHT } from '@render/chamber-kit';
import { look } from '@render/look';
import type { VineUniforms } from '@render/vine-material';
import {
  CURTAIN_LENGTH,
  CURTAIN_PARTS,
  CURTAIN_WIDTH,
  SPAN_PARTS,
  VINES_MODEL,
  createVinesView,
  curtainMatrix,
  curtainNode,
  spanMatrix,
  spanNode,
} from '@render/vines';
import type { VinesView } from '@render/vines';
import { parseModel } from './support/glb';

let kit: Gltf;
beforeAll(async () => {
  kit = gltfKit(await parseModel(VINES_MODEL), VINES_MODEL);
});

const saved = { ...look.decor };
afterEach(() => {
  Object.assign(look.decor, saved);
});

const D = look.decor;
const CAPACITY = MAP_COLS * MAP_ROWS;

const span = (o: Partial<SpanPlacement> = {}): SpanPlacement => ({
  col: 5,
  row: 5,
  axis: 'ew',
  variant: 0,
  mirror: false,
  jitter: 0,
  ...o,
});
const curtain = (o: Partial<CurtainPlacement> = {}): CurtainPlacement => ({
  col: 8,
  row: 3,
  variant: 0,
  mirror: false,
  jitter: 0,
  shift: 0.5,
  ...o,
});

const parts = (m: Matrix4) => {
  const p = new Vector3();
  const q = new Quaternion();
  const s = new Vector3();
  m.decompose(p, q, s);
  return { p, s, yaw: new Euler().setFromQuaternion(q, 'YXZ').y };
};
/** Where the matrix sends local +x, as a world direction. */
const localX = (m: Matrix4) => new Vector3(1, 0, 0).transformDirection(m);
const angleDiff = (a: number, b: number) => {
  const d = (((a - b) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return Math.min(d, 2 * Math.PI - d);
};

const meshOf = (group: Object3D, name: string) => group.getObjectByName(name) as InstancedMesh;
const meshes = (group: Object3D) => {
  const out: InstancedMesh[] = [];
  group.traverse((o) => {
    if ((o as InstancedMesh).isInstancedMesh) out.push(o as InstancedMesh);
  });
  return out;
};
const matrixAt = (mesh: InstancedMesh, i: number) => {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  return m;
};
/** `xs[i]`, failing the test if it is missing. */
function at<T>(xs: readonly T[], i: number): T {
  const x = xs[i];
  if (x === undefined) throw new Error(`no element ${i}`);
  return x;
}
/** The uniforms a view's patched materials hand to the shader. */
function uniformsOf(view: VinesView) {
  const material = at(meshes(view.group), 0).material as Material;
  const shader = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <clipping_planes_fragment>',
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, null as never);
  return shader.uniforms as unknown as VineUniforms;
}

describe('spanMatrix', () => {
  it('sits on the corridor centre at cap height', () => {
    const { p } = parts(spanMatrix(span(), new Matrix4()));
    const t = tileToWorld(5, 5);
    expect(p.x).toBeCloseTo(t.x);
    expect(p.y).toBeCloseTo(WALL_HEIGHT);
    expect(p.z).toBeCloseTo(t.z);
  });

  it("runs the gap along world x for 'ew' and along world z for 'ns'", () => {
    const ew = localX(spanMatrix(span({ axis: 'ew' }), new Matrix4()));
    expect(ew.x).toBeCloseTo(1);
    expect(ew.z).toBeCloseTo(0);
    const ns = localX(spanMatrix(span({ axis: 'ns' }), new Matrix4()));
    expect(ns.x).toBeCloseTo(0);
    expect(Math.abs(ns.z)).toBeCloseTo(1);
  });

  it('mirror adds π of yaw', () => {
    for (const axis of ['ew', 'ns'] as const) {
      const plain = parts(spanMatrix(span({ axis }), new Matrix4())).yaw;
      const flipped = parts(spanMatrix(span({ axis, mirror: true }), new Matrix4())).yaw;
      expect(angleDiff(flipped, plain + Math.PI), axis).toBeCloseTo(0);
    }
  });

  it('scales (1, s, s) with s = 1 − spanScaleJitter · jitter, never mirrored', () => {
    D.spanScaleJitter = 0.3;
    for (const axis of ['ew', 'ns'] as const) {
      const m = spanMatrix(span({ axis, jitter: 0.5, mirror: true }), new Matrix4());
      const { s } = parts(m);
      const want = 1 - 0.3 * 0.5;
      expect(s.x).toBeCloseTo(1);
      expect(s.y).toBeCloseTo(want);
      expect(s.z).toBeCloseTo(want);
      expect(m.determinant()).toBeGreaterThan(0);
    }
  });
});

describe('curtainMatrix', () => {
  it('hangs from the top of the south face, slid along it by shift', () => {
    const t = tileToWorld(8, 3);
    const reach = Math.max(0, (TILE_SIZE - CURTAIN_WIDTH) / 2);
    for (const shift of [0, 0.5, 0.99]) {
      const { p, yaw } = parts(curtainMatrix(curtain({ shift }), new Matrix4()));
      expect(p.x).toBeCloseTo(t.x + (shift - 0.5) * 2 * reach);
      expect(p.y).toBeCloseTo(WALL_HEIGHT);
      expect(p.z).toBeCloseTo(t.z - TILE_SIZE / 2);
      expect(yaw).toBeCloseTo(0);
    }
  });

  it('is as long as look.decor says, capped at the wall height', () => {
    D.curtainLength = 1.5;
    D.curtainJitter = 0.4;
    const { s } = parts(curtainMatrix(curtain({ jitter: 0.5 }), new Matrix4()));
    expect(s.y).toBeCloseTo(Math.min(1.5 * (1 - 0.4 * 0.5), WALL_HEIGHT) / CURTAIN_LENGTH);
    expect(s.x).toBeCloseTo(1);
    expect(s.z).toBeCloseTo(1);
    D.curtainLength = 2.2;
    D.curtainJitter = 0;
    const long = parts(curtainMatrix(curtain(), new Matrix4())).s;
    expect(long.y).toBeCloseTo(WALL_HEIGHT / CURTAIN_LENGTH);
  });

  it('ignores mirror: a flip would hang the curtain behind the south face', () => {
    const plain = curtainMatrix(curtain({ jitter: 0.3, shift: 0.2 }), new Matrix4());
    const mirrored = curtainMatrix(
      curtain({ jitter: 0.3, shift: 0.2, mirror: true }),
      new Matrix4(),
    );
    expect(mirrored.equals(plain)).toBe(true);
  });
});

describe('vines view', () => {
  it('one InstancedMesh per part node, none casting shadows', () => {
    const v = createVinesView(kit, { reducedMotion: () => false });
    const names = [
      ...Array.from({ length: SPAN_VARIANTS }, (_, i) => SPAN_PARTS.map((p) => spanNode(i, p))),
      ...Array.from({ length: CURTAIN_VARIANTS }, (_, i) =>
        CURTAIN_PARTS.map((p) => curtainNode(i, p)),
      ),
    ].flat();
    const all = meshes(v.group);
    expect(all.map((m) => m.name).sort()).toEqual([...names].sort());
    for (const mesh of all) {
      expect(mesh).toBeInstanceOf(InstancedMesh);
      expect(mesh.castShadow, mesh.name).toBe(false);
      expect(mesh.instanceMatrix.count, mesh.name).toBe(CAPACITY);
    }
  });

  it("each variant's parts share the same slot order", () => {
    const v = createVinesView(kit, { reducedMotion: () => false });
    v.build(
      [
        span({ col: 3, row: 3, variant: 1 }),
        span({ col: 7, row: 3, variant: 2, axis: 'ns' }),
        span({ col: 11, row: 3, variant: 1, mirror: true, jitter: 0.5 }),
      ],
      [curtain({ variant: 3 }), curtain({ col: 12, variant: 3, shift: 0.1 })],
    );
    for (let variant = 0; variant < SPAN_VARIANTS; variant++) {
      const ps = SPAN_PARTS.map((p) => meshOf(v.group, spanNode(variant, p)));
      for (const mesh of ps) {
        expect(mesh.count, mesh.name).toBe(at(ps, 0).count);
        for (let i = 0; i < mesh.count; i++) {
          expect(matrixAt(mesh, i).equals(matrixAt(at(ps, 0), i)), mesh.name).toBe(true);
        }
      }
    }
    expect(meshOf(v.group, spanNode(1, 'bark')).count).toBe(2);
    expect(meshOf(v.group, spanNode(2, 'leaf')).count).toBe(1);
    const cs = CURTAIN_PARTS.map((p) => meshOf(v.group, curtainNode(3, p)));
    expect(cs.map((m) => m.count)).toEqual([2, 2]);
    expect(matrixAt(at(cs, 1), 1).equals(matrixAt(at(cs, 0), 1))).toBe(true);
  });

  it('every mesh has a patched material on the one program, and no fade attribute', () => {
    const v = createVinesView(kit, { reducedMotion: () => false });
    for (const mesh of meshes(v.group)) {
      expect((mesh.material as Material).customProgramCacheKey(), mesh.name).toBe('vine');
      expect(mesh.geometry.getAttribute('instanceFade'), mesh.name).toBeUndefined();
    }
  });

  it('two views share no uniforms, materials or geometries', () => {
    const a = createVinesView(kit, { reducedMotion: () => false });
    const b = createVinesView(kit, { reducedMotion: () => true });
    const am = meshes(a.group);
    const bm = meshes(b.group);
    am.forEach((mesh, i) => {
      const other = at(bm, i);
      const node = kit.getNode(mesh.name);
      expect(mesh.material).not.toBe(other.material);
      expect(mesh.geometry).not.toBe(other.geometry);
      expect(mesh.material).not.toBe(node.material);
      expect(mesh.geometry).not.toBe(node.geometry);
    });
    expect(uniformsOf(a).swayAmp).not.toBe(uniformsOf(b).swayAmp);
    D.swayAmp = 0.1;
    a.update({ timeMs: 0 });
    b.update({ timeMs: 0 });
    expect(a.motion().swayAmp).toBeCloseTo(0.1);
    expect(b.motion().swayAmp).toBe(0);
    expect(uniformsOf(a).swayAmp.value).toBeCloseTo(0.1);
  });

  it('a second, smaller build leaves no stale instances', () => {
    const v = createVinesView(kit, { reducedMotion: () => false });
    v.build(
      Array.from({ length: 5 }, (_, i) => span({ col: 2 + 3 * i, variant: 0 })),
      [curtain(), curtain({ col: 14 })],
    );
    v.update({ timeMs: 0 });
    v.build([span({ variant: 1 }), span({ col: 20, variant: 1 })], []);
    for (const p of SPAN_PARTS) {
      expect(meshOf(v.group, spanNode(0, p)).count).toBe(0);
      expect(meshOf(v.group, spanNode(1, p)).count).toBe(2);
    }
    for (const p of CURTAIN_PARTS) expect(meshOf(v.group, curtainNode(0, p)).count).toBe(0);
    v.update({ timeMs: 16 });
    for (const p of SPAN_PARTS) {
      expect(meshOf(v.group, spanNode(0, p)).count).toBe(0);
      expect(meshOf(v.group, spanNode(1, p)).count).toBe(2);
    }
  });

  it('reduced motion zeroes the sway on the next frame', () => {
    let reduced = false;
    D.swayAmp = 0.05;
    const v = createVinesView(kit, { reducedMotion: () => reduced });
    v.update({ timeMs: 0 });
    expect(v.motion().swayAmp).toBeCloseTo(0.05);
    reduced = true;
    v.update({ timeMs: 16 });
    expect(v.motion().swayAmp).toBe(0);
    expect(uniformsOf(v).swayAmp.value).toBe(0);
  });

  it('look values are live', () => {
    const v = createVinesView(kit, { reducedMotion: () => false });
    v.build([span({ jitter: 0.5 })], [curtain({ jitter: 0.5 })]);
    v.update({ timeMs: 2500 });
    const u = uniformsOf(v);
    expect(u.swayTime.value).toBeCloseTo(2.5);
    D.swayAmp = 0.12;
    D.swayHz = 1.1;
    D.swayDepth = 0.9;
    v.update({ timeMs: 2516 });
    expect(u.swayAmp.value).toBeCloseTo(0.12);
    expect(u.swayHz.value).toBeCloseTo(1.1);
    expect(u.swayDepth.value).toBeCloseTo(0.9);

    const bark = meshOf(v.group, spanNode(0, 'bark'));
    const leaf = meshOf(v.group, curtainNode(0, 'leaf'));
    D.spanScaleJitter = 0.4;
    D.curtainLength = 1.2;
    v.update({ timeMs: 2532 });
    expect(parts(matrixAt(bark, 0)).s.y).toBeCloseTo(1 - 0.4 * 0.5);
    expect(parts(matrixAt(leaf, 0)).s.y).toBeCloseTo(
      (1.2 * (1 - D.curtainJitter * 0.5)) / CURTAIN_LENGTH,
    );
    D.curtainJitter = 0;
    v.update({ timeMs: 2548 });
    expect(parts(matrixAt(leaf, 0)).s.y).toBeCloseTo(1.2 / CURTAIN_LENGTH);
  });
});
