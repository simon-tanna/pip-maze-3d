import { describe, expect, it } from 'vitest';
import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import type { InstancedMesh, Material, Mesh, Object3D } from 'three';
import type { Spike, SpikeState } from '@core/hazards';
import { tileToWorld } from '@core/grid';
import { look } from '@render/look';
import { createSpikesView, SPIKE_CAPACITY } from '@render/spikes';

const SPIKES: Spike[] = [
  { kind: 'floorSpike', tile: { col: 3, row: 2 }, phase: 0 },
  { kind: 'floorSpike', tile: { col: 8, row: 5 }, phase: 900 },
];
const nowOf = (spikes: readonly Spike[], states: SpikeState[]) =>
  spikes.map((s, i) => ({ ...s, state: states[i] ?? 'off', intoMs: 0 }));
const now = (states: SpikeState[]) => nowOf(SPIKES, states);

/** A floor spike, then wall spikes on each axis: walls north-south at (5,4), west-east at (9,7). */
const MIXED: Spike[] = [
  { kind: 'floorSpike', tile: { col: 3, row: 2 }, phase: 0 },
  { kind: 'wallSpike', tile: { col: 5, row: 4 }, phase: 0, axis: 'ns' },
  { kind: 'wallSpike', tile: { col: 9, row: 7 }, phase: 0, axis: 'ew' },
];

const floor = (root: Object3D) => root.getObjectByName('spikes_floor') as InstancedMesh;
const wall = (root: Object3D) => root.getObjectByName('spikes_wall') as InstancedMesh;

/** Instance `i`'s world-space box: centre in x and z, base and top in y, size per axis. */
const box = (mesh: InstancedMesh, i: number) => {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  const p = new Vector3();
  const s = new Vector3();
  m.decompose(p, new Quaternion(), s);
  return { x: p.x, z: p.z, bottom: p.y, top: p.y + s.y, sx: s.x, sz: s.z };
};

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

  it('draws a wall spike as two boxes facing each other along its axis, not as a floor box', () => {
    const view = createSpikesView();
    view.build(MIXED);
    view.update(nowOf(MIXED, ['up', 'up', 'up']));
    expect(floor(view.group).count).toBe(1);
    const mesh = wall(view.group);
    expect(mesh.count).toBe(4);
    const s = look.spike;

    // 'ns' at (5,4): centre (11, 9); boxes out of the north (z 8) and south (z 10) walls.
    const [north, south] = [box(mesh, 0), box(mesh, 1)].sort((a, b) => a.z - b.z);
    for (const b of [north, south]) {
      expect(b?.x).toBeCloseTo(11, 6);
      expect(b?.bottom).toBeCloseTo(s.wallLow, 6);
      expect(b?.top).toBeCloseTo(s.wallHigh, 6);
      expect(b?.sz).toBeCloseTo(s.wallReach, 6);
    }
    expect((north?.z ?? 0) - (north?.sz ?? 0) / 2).toBeCloseTo(8, 6); // flush with the wall
    expect((south?.z ?? 0) + (south?.sz ?? 0) / 2).toBeCloseTo(10, 6);

    // 'ew' at (9,7): centre (19, 15); boxes out of the west (x 18) and east (x 20) walls.
    const [west, east] = [box(mesh, 2), box(mesh, 3)].sort((a, b) => a.x - b.x);
    for (const b of [west, east]) {
      expect(b?.z).toBeCloseTo(15, 6);
      expect(b?.sx).toBeCloseTo(s.wallReach, 6);
    }
    expect((west?.x ?? 0) - (west?.sx ?? 0) / 2).toBeCloseTo(18, 6);
    expect((east?.x ?? 0) + (east?.sx ?? 0) / 2).toBeCloseTo(20, 6);
  });

  it('a wall spike reaches by state, coloured as a floor spike in the same state', () => {
    const view = createSpikesView();
    view.build(MIXED);
    const reach = (state: SpikeState) => {
      view.update(nowOf(MIXED, [state, state, 'off']));
      const fc = new Color();
      const wc = new Color();
      floor(view.group).getColorAt(0, fc);
      wall(view.group).getColorAt(0, wc);
      expect(wc.getHexString()).toBe(fc.getHexString());
      return box(wall(view.group), 0).sz;
    };
    const s = look.spike;
    expect(reach('up')).toBeCloseTo(s.wallReach, 6);
    expect(reach('rise')).toBeCloseTo(s.wallReach, 6);
    expect(reach('telegraph')).toBeCloseTo(s.peek * s.wallReach, 6);
    expect(reach('retract')).toBeCloseTo(s.peek * s.wallReach, 6);
    expect(reach('off')).toBeCloseTo(s.offProud, 6);
  });

  it('holds the capacity for each kind: 17 floor boxes, 17 pairs of wall boxes', () => {
    expect(wall(createSpikesView().group).instanceMatrix.count).toBe(34);
  });

  it('teardown empties the level; geometry and material are shared, never disposed', () => {
    const a = createSpikesView();
    const b = createSpikesView();
    a.build(SPIKES);
    expect(floor(a.group).geometry).toBe(floor(b.group).geometry);
    expect(floor(a.group).material).toBe(floor(b.group).material);
    expect(wall(a.group).material).toBe(floor(b.group).material);
    a.build(MIXED);
    a.teardown();
    expect(floor(a.group).count).toBe(0);
    expect(wall(a.group).count).toBe(0);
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
