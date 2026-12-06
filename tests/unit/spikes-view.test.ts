import { describe, expect, it } from 'vitest';
import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import type { InstancedMesh, Material, Mesh, Object3D } from 'three';
import type { SpikeState } from '@core/hazards';
import { tileToWorld } from '@core/grid';
import { look } from '@render/look';
import { createSpikesView, SPIKE_CAPACITY } from '@render/spikes';

const SPIKES = [
  { tile: { col: 3, row: 2 }, phase: 0 },
  { tile: { col: 8, row: 5 }, phase: 900 },
];
const now = (states: SpikeState[]) =>
  SPIKES.map((s, i) => ({ ...s, state: states[i] ?? 'off', intoMs: 0 }));

const floor = (root: Object3D) => root.getObjectByName('spikes_floor') as InstancedMesh;

/** Instance `i`'s world-space base centre and height. */
const placed = (mesh: InstancedMesh, i: number) => {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  const p = new Vector3();
  const s = new Vector3();
  m.decompose(p, new Quaternion(), s);
  return { x: p.x, y: p.y, z: p.z, height: s.y };
};

/** What decides a program: material type and custom key, instancing, instance colour. */
const programKeys = (root: Object3D) => {
  const keys = new Set<string>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const im = o as InstancedMesh;
    const mat = mesh.material as Material;
    keys.add(
      [mat.type, mat.customProgramCacheKey(), !!im.isInstancedMesh, !!im.instanceColor].join('|'),
    );
  });
  return keys;
};

describe('spikes view (greybox)', () => {
  it('holds the max trapCount over levels 0–4 (17)', () => {
    expect(SPIKE_CAPACITY).toBe(17);
    expect(floor(createSpikesView().group).instanceMatrix.count).toBe(17);
  });

  it('puts one box on each spike’s tile centre', () => {
    const view = createSpikesView();
    view.build(SPIKES);
    view.update(now(['up', 'up']));
    const mesh = floor(view.group);
    expect(mesh.count).toBe(2);
    SPIKES.forEach((s, i) => {
      const w = tileToWorld(s.tile.col, s.tile.row);
      const p = placed(mesh, i);
      expect(p.x).toBeCloseTo(w.x, 6);
      expect(p.z).toBeCloseTo(w.z, 6);
      expect(p.y).toBeCloseTo(0, 6);
    });
  });

  it('sizes and colours each box by state: up full height, telegraph a peek, off nearly flat', () => {
    const view = createSpikesView();
    view.build(SPIKES);
    const mesh = floor(view.group);
    const sample = (state: SpikeState) => {
      view.update(now([state, 'off']));
      const c = new Color();
      mesh.getColorAt(0, c);
      return { height: placed(mesh, 0).height, color: c.getHexString() };
    };
    const up = sample('up');
    const telegraph = sample('telegraph');
    const off = sample('off');
    const rise = sample('rise');
    const retract = sample('retract');
    expect(up.height).toBeCloseTo(look.spike.floorHeight, 6);
    expect(rise.height).toBeCloseTo(look.spike.floorHeight, 6);
    expect(telegraph.height).toBeCloseTo(look.spike.peek * look.spike.floorHeight, 6);
    expect(retract.height).toBeCloseTo(look.spike.peek * look.spike.floorHeight, 6);
    expect(off.height).toBeCloseTo(look.spike.offProud, 6);
    expect(new Set([up, telegraph, off, rise, retract].map((s) => s.color)).size).toBe(5);
  });

  it('warms at creation: a zero-scale, never-culled prototype', () => {
    const view = createSpikesView();
    const proto = view.group.getObjectByName('spikes_prototype');
    expect(proto?.scale.x).toBe(0);
    let culled = true;
    proto?.traverse((o) => {
      if ((o as Mesh).isMesh) culled = o.frustumCulled;
    });
    expect(culled).toBe(false);
  });

  it('an empty view holds every program key a full one draws', () => {
    const full = createSpikesView({ truth: true });
    full.build(SPIKES);
    full.update(now(['up', 'telegraph']));
    const empty = createSpikesView({ truth: true });
    empty.build([]);
    expect(programKeys(full.group).size).toBeGreaterThan(1); // the boxes and the truth slabs
    expect([...programKeys(empty.group)]).toEqual(
      expect.arrayContaining([...programKeys(full.group)]),
    );
  });

  it('teardown empties the level; geometry and material are shared, never disposed', () => {
    const a = createSpikesView();
    const b = createSpikesView();
    a.build(SPIKES);
    expect(floor(a.group).geometry).toBe(floor(b.group).geometry);
    expect(floor(a.group).material).toBe(floor(b.group).material);
    a.teardown();
    expect(floor(a.group).count).toBe(0);
  });

  it('the truth overlay shows a spike tile only while it is up, and only when shown', () => {
    const view = createSpikesView({ truth: true });
    view.build(SPIKES);
    const slab = (i: number) => view.group.getObjectByName(`spike_truth_${i}`);
    view.update(now(['up', 'telegraph']));
    expect(slab(0)?.visible).toBe(false);
    view.showTruth = true;
    view.update(now(['up', 'telegraph']));
    expect(slab(0)?.visible).toBe(true);
    expect(slab(1)?.visible).toBe(false);
    view.update(now(['retract', 'up']));
    expect(slab(0)?.visible).toBe(false);
    expect(slab(1)?.visible).toBe(true);
    view.teardown();
    expect(slab(0)).toBeUndefined();
  });
});
