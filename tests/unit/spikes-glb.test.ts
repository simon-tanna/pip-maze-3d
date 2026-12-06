import { Box3, Vector3 } from 'three';
import type { Mesh, MeshStandardMaterial, Object3D } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { TILE_SIZE } from '@core/grid';
import { look } from '@render/look';
import { color } from '@render/palette';
import type { ColorName } from '@render/palette';
import { SPIKE_KIT_SIZES, SPIKE_MODEL, SPIKE_NODES, SPIKE_PLATE_TOP } from '@render/spike-kit';
import { parseModel } from './support/glb';

let root: Object3D;
beforeAll(async () => {
  root = (await parseModel(SPIKE_MODEL)).scene;
});

const mesh = (name: string) => {
  const o = root.getObjectByName(name) as Mesh | undefined;
  expect(o?.isMesh, `${name} is a mesh`).toBe(true);
  return o as Mesh;
};
const bounds = (name: string) => new Box3().setFromObject(mesh(name));
const vertices = (name: string) => {
  const pos = mesh(name).geometry.getAttribute('position');
  return Array.from({ length: pos.count }, (_, i) => new Vector3().fromBufferAttribute(pos, i));
};
const material = (name: string) => mesh(name).material as MeshStandardMaterial;

describe('hazards/spikes.glb (the floor spike)', () => {
  it('is built at the preset the human tuned (map ticket 07, look/spike.ts)', () => {
    expect(SPIKE_KIT_SIZES).toEqual({
      plateSize: 1.76,
      frameWidth: 0.07,
      frameHeight: 0.07,
      floorConeRadius: 0.115,
      floorHeight: 1.25,
    });
    for (const [k, v] of Object.entries(SPIKE_KIT_SIZES)) {
      expect(look.spike[k as keyof typeof SPIKE_KIT_SIZES], k).toBe(v);
    }
  });

  it('has exactly the contract’s nodes, each modelled in place (identity transforms)', () => {
    const meshes: string[] = [];
    root.traverse((o) => {
      if ((o as Mesh).isMesh) {
        meshes.push(o.name);
        expect(o.matrix.equals(o.matrix.clone().identity()), `${o.name} transform`).toBe(true);
      }
    });
    expect(meshes.sort()).toEqual([...SPIKE_NODES].sort());
  });

  it('the plate is 1.76 m square, centred on the floor, with a 0.07 × 0.07 raised frame', () => {
    const b = bounds('floor_plate');
    const half = 1.76 / 2;
    expect(b.min.x).toBeCloseTo(-half, 4);
    expect(b.max.x).toBeCloseTo(half, 4);
    expect(b.min.z).toBeCloseTo(-half, 4);
    expect(b.max.z).toBeCloseTo(half, 4);
    expect(b.min.y).toBeCloseTo(0, 4);
    expect(b.max.y).toBeCloseTo(SPIKE_PLATE_TOP + 0.07, 4);
    expect(half).toBeLessThan(TILE_SIZE / 2);
    // The frame's inner edge: top vertices 0.07 m in from the plate's edge.
    const inner = half - 0.07;
    const top = SPIKE_PLATE_TOP + 0.07;
    const vs = vertices('floor_plate');
    const onInnerTop = vs.some(
      (v) => Math.abs(v.y - top) < 1e-4 && Math.abs(Math.abs(v.x) - inner) < 1e-4,
    );
    expect(onInnerTop).toBe(true);
    // Inside the frame the plate's top is at SPIKE_PLATE_TOP, nothing higher.
    for (const v of vs) {
      if (Math.abs(v.x) < inner - 1e-4 && Math.abs(v.z) < inner - 1e-4) {
        expect(v.y).toBeLessThanOrEqual(SPIKE_PLATE_TOP + 1e-4);
      }
    }
  });

  it('the cone is r 0.115, 1.25 m tall, its base centred on the origin', () => {
    const b = bounds('floor_cone');
    expect(b.min.y).toBeCloseTo(0, 4);
    expect(b.max.y).toBeCloseTo(1.25, 4);
    for (const v of [b.max.x, -b.min.x, b.max.z, -b.min.z]) {
      expect(v).toBeLessThanOrEqual(0.115 + 1e-4);
      expect(v).toBeGreaterThan(0.115 * 0.95);
    }
    // Pointed: the apex is on the axis.
    const apex = vertices('floor_cone').filter((v) => v.y > 1.25 - 1e-4);
    expect(apex.length).toBeGreaterThan(0);
    for (const v of apex) expect(Math.hypot(v.x, v.z)).toBeLessThan(1e-4);
  });

  it('materials are palette keys: STEEL_LIGHT cones at 0.35 / 0.35, a STEEL_DARK plate', () => {
    const want: Record<string, ColorName> = {
      floor_plate: 'STEEL_DARK',
      floor_cone: 'STEEL_LIGHT',
    };
    for (const name of SPIKE_NODES) {
      const m = material(name);
      expect(m.name, name).toBe(want[name]);
      expect(m.color.getHex(), name).toBe(color(m.name as ColorName).getHex());
    }
    expect(material('floor_cone').metalness).toBeCloseTo(0.35, 4);
    expect(material('floor_cone').roughness).toBeCloseTo(0.35, 4);
  });
});
