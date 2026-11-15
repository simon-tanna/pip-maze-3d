import { Vector3 } from 'three';
import type { BufferGeometry, Light, Mesh, MeshStandardMaterial, Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CURTAIN_VARIANTS, SPAN_VARIANTS } from '@core/decor';
import { LIP_BOTTOM, LIP_REACH, WALL_HEIGHT } from '@render/chamber-kit';
import { color } from '@render/palette';
import type { ColorName } from '@render/palette';
import type { SpanPart } from '@render/vines';
import {
  CURTAIN_LENGTH,
  CURTAIN_PARTS,
  CURTAIN_REACH,
  CURTAIN_WIDTH,
  SPAN_ANCHOR_REACH,
  SPAN_GAP_HALF,
  SPAN_HALF_DEPTH,
  SPAN_MIN_Y,
  SPAN_PARTS,
  VINES_MODEL,
  curtainNode,
  spanNode,
} from '@render/vines';
import { parseModel } from './support/glb';

let root: Object3D;

beforeAll(async () => {
  root = (await parseModel(VINES_MODEL)).scene;
});

const variants = (n: number) => Array.from({ length: n }, (_, i) => i);
const spanNames = variants(SPAN_VARIANTS).flatMap((v) => SPAN_PARTS.map((p) => spanNode(v, p)));
const curtainNames = variants(CURTAIN_VARIANTS).flatMap((v) =>
  CURTAIN_PARTS.map((p) => curtainNode(v, p)),
);

const mesh = (name: string): Mesh => {
  const node = root.getObjectByName(name) as Mesh | undefined;
  expect(node?.isMesh, `${name} is a mesh`).toBe(true);
  return node as Mesh;
};

/** Every vertex of the named meshes, in the node's own frame. */
function points(names: string[]): Vector3[] {
  return names.flatMap((name) => {
    const p = mesh(name).geometry.getAttribute('position');
    return Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i));
  });
}
const eps = 0.02;

/** Triangles per span variant and per curtain variant, all parts summed (Task 4b's budget). */
const TRIANGLE_BUDGET = 2_500;

const triangles = (name: string): number => {
  const g = mesh(name).geometry;
  return (g.getIndex()?.count ?? g.getAttribute('position').count) / 3;
};

/** Area of the triangles facing south (+z), projected onto the x/y (wall) plane. */
function southArea(g: BufferGeometry): number {
  const p = g.getAttribute('position');
  const index = g.getIndex();
  const n = index ? index.count : p.count;
  const at = (i: number) => new Vector3().fromBufferAttribute(p, index ? index.getX(i) : i);
  let area = 0;
  for (let i = 0; i < n; i += 3) {
    const a = at(i);
    const z = new Vector3()
      .subVectors(at(i + 1), a)
      .cross(new Vector3().subVectors(at(i + 2), a)).z;
    if (z > 0) area += z / 2;
  }
  return area;
}

describe('vines GLB', () => {
  it('has every span and curtain part node, each one single-material mesh, and nothing else', () => {
    const meshes: string[] = [];
    root.traverse((o) => {
      if ((o as Mesh).isMesh) {
        meshes.push(o.name);
        expect(Array.isArray((o as Mesh).material), o.name).toBe(false);
      }
    });
    expect(meshes.length).toBe(SPAN_VARIANTS * 3 + CURTAIN_VARIANTS * 2);
    expect(meshes.sort()).toEqual([...spanNames, ...curtainNames].sort());
  });

  it('keeps each span and curtain variant within the triangle budget, no part empty', () => {
    const groups: [variant: string, names: string[]][] = [
      ...variants(SPAN_VARIANTS).map((v): [string, string[]] => [
        `span ${v}`,
        SPAN_PARTS.map((p) => spanNode(v, p)),
      ]),
      ...variants(CURTAIN_VARIANTS).map((v): [string, string[]] => [
        `curtain ${v}`,
        CURTAIN_PARTS.map((p) => curtainNode(v, p)),
      ]),
    ];
    for (const [variant, names] of groups) {
      for (const name of names) expect(triangles(name), name).toBeGreaterThanOrEqual(1);
      const total = names.reduce((sum, name) => sum + triangles(name), 0);
      expect(total, variant).toBeLessThanOrEqual(TRIANGLE_BUDGET);
    }
  });

  it('carries no lights', () => {
    const lights: string[] = [];
    root.traverse((o) => {
      if ((o as Light).isLight) lights.push(o.name);
    });
    expect(lights).toEqual([]);
  });

  it('keeps each span inside the gap above 1.6 m', () => {
    expect(WALL_HEIGHT + SPAN_MIN_Y).toBeCloseTo(1.6, 5);
    for (const v of variants(SPAN_VARIANTS)) {
      for (const p of points(SPAN_PARTS.map((part) => spanNode(v, part)))) {
        const at = `span ${v} at (${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)})`;
        expect(Math.abs(p.x), at).toBeLessThanOrEqual(SPAN_ANCHOR_REACH);
        expect(Math.abs(p.z), at).toBeLessThanOrEqual(SPAN_HALF_DEPTH);
        if (Math.abs(p.x) < SPAN_GAP_HALF) expect(p.y, at).toBeGreaterThanOrEqual(SPAN_MIN_Y);
        else expect(p.y, at).toBeGreaterThanOrEqual(-0.05);
      }
    }
  });

  it('sags each span variant 0.3–0.6 m', () => {
    for (const v of variants(SPAN_VARIANTS)) {
      const low = Math.min(
        ...points([spanNode(v, 'bark')])
          .filter((p) => Math.abs(p.x) < SPAN_GAP_HALF)
          .map((p) => p.y),
      );
      expect(low, `span ${v}`).toBeGreaterThanOrEqual(-0.6);
      expect(low, `span ${v}`).toBeLessThanOrEqual(-0.3);
    }
  });

  it('hangs each curtain from the cap edge, down the face, clear of the lip', () => {
    const lipDepth = WALL_HEIGHT - LIP_BOTTOM;
    expect(CURTAIN_LENGTH).toBeLessThan(WALL_HEIGHT);
    for (const v of variants(CURTAIN_VARIANTS)) {
      const names = CURTAIN_PARTS.map((part) => curtainNode(v, part));
      const ps = points(names);
      const ys = ps.map((p) => p.y);
      const zs = ps.map((p) => p.z);
      const xs = ps.map((p) => Math.abs(p.x));
      expect(Math.max(...ys), `curtain ${v}`).toBeLessThanOrEqual(0.05);
      expect(Math.min(...ys), `curtain ${v}`).toBeGreaterThanOrEqual(-CURTAIN_LENGTH);
      expect(Math.min(...ys), `curtain ${v}`).toBeLessThan(-CURTAIN_LENGTH * 0.85);
      expect(Math.min(...zs), `curtain ${v}`).toBeGreaterThanOrEqual(0);
      expect(Math.max(...zs), `curtain ${v}`).toBeLessThanOrEqual(CURTAIN_REACH);
      expect(Math.max(...xs), `curtain ${v}`).toBeLessThanOrEqual(CURTAIN_WIDTH / 2);
      // Beside the cap lip (its top WALL_HEIGHT − LIP_BOTTOM), the curtain stays in front of it.
      for (const p of ps) {
        if (p.y > -lipDepth - eps) expect(p.z, `curtain ${v}`).toBeGreaterThanOrEqual(LIP_REACH);
      }
      const area = names.reduce((sum, name) => sum + southArea(mesh(name).geometry), 0);
      expect(area, `curtain ${v}`).toBeGreaterThan(CURTAIN_WIDTH * CURTAIN_LENGTH * 0.2);
    }
  });

  it('colours bark BARK, leaves MOSS_LIGHT and drips MOSS', () => {
    const expected: Record<SpanPart, ColorName> = {
      bark: 'BARK',
      leaf: 'MOSS_LIGHT',
      drip: 'MOSS',
    };
    const nodes: [string, SpanPart][] = [
      ...variants(SPAN_VARIANTS).flatMap((v) =>
        SPAN_PARTS.map((p): [string, SpanPart] => [spanNode(v, p), p]),
      ),
      ...variants(CURTAIN_VARIANTS).flatMap((v) =>
        CURTAIN_PARTS.map((p): [string, SpanPart] => [curtainNode(v, p), p]),
      ),
    ];
    for (const [name, part] of nodes) {
      const m = mesh(name).material as MeshStandardMaterial;
      const want = color(expected[part]);
      expect(m.color.r, name).toBeCloseTo(want.r, 3);
      expect(m.color.g, name).toBeCloseTo(want.g, 3);
      expect(m.color.b, name).toBeCloseTo(want.b, 3);
      expect(m.metalness, name).toBe(0);
      expect(m.map, name).toBeNull();
    }
  });
});
