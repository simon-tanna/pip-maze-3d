import { describe, expect, it } from 'vitest';
import { Box3, Color, Matrix4 } from 'three';
import type { InstancedMesh, Material, Mesh, Object3D } from 'three';
import { BODY_CAPSULE } from '@core/blade';
import type { WorldXZ } from '@core/grid';
import type { MummyState } from '@core/mummy-ai';
import type { MummyNow } from '@game/sim';
import { look } from '@render/look';
import { createMummiesView, MUMMY_CAPACITY } from '@render/mummies';

const mummy = (index: number, state: MummyState, alive = true): MummyNow => ({
  index,
  state,
  from: { col: 0, row: 0 },
  to: { col: 0, row: 0 },
  progress: 1,
  facing: 'south',
  alive,
});
const AT: WorldXZ = { x: 7, z: 3 };
const frame = (levelMs: number, at: WorldXZ = AT) => ({ levelMs, position: () => at });

const capsules = (root: Object3D) => root.getObjectByName('mummies') as InstancedMesh;

/** Instance `i`'s world-space bounds (the capsule geometry under its instance matrix). */
const bounds = (mesh: InstancedMesh, i: number) => {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  mesh.geometry.computeBoundingBox();
  return (mesh.geometry.boundingBox as Box3).clone().applyMatrix4(m);
};
/** Instance `i`'s drawn height (0: collapsed, hidden). */
const heightOf = (mesh: InstancedMesh, i: number) => {
  const b = bounds(mesh, i);
  return b.max.y - b.min.y;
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

describe('mummies view (greybox capsule)', () => {
  it('holds the most mummies a slice level places (1, on level 4)', () => {
    expect(MUMMY_CAPACITY).toBe(1);
    expect(capsules(createMummiesView().group).instanceMatrix.count).toBe(1);
  });

  it('stands a 0.8 m × 2.1 m capsule on the floor at the mummy’s position', () => {
    const view = createMummiesView();
    view.build([mummy(0, 'patrol')]);
    view.update([mummy(0, 'patrol')], frame(0));
    const mesh = capsules(view.group);
    expect(mesh.count).toBe(1);
    const b = bounds(mesh, 0);
    expect(b.min.y).toBeCloseTo(0, 6);
    expect(b.max.y).toBeCloseTo(look.mummy.height, 6);
    expect(b.max.x - b.min.x).toBeCloseTo(2 * BODY_CAPSULE.radius, 6);
    expect(b.max.z - b.min.z).toBeCloseTo(2 * BODY_CAPSULE.radius, 6);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(AT.x, 6);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(AT.z, 6);
  });

  it('follows the position it is handed each frame (mid-step included)', () => {
    const view = createMummiesView();
    view.build([mummy(0, 'chase')]);
    view.update([mummy(0, 'chase')], frame(0, { x: 4.5, z: 9.25 }));
    const b = bounds(capsules(view.group), 0);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(4.5, 6);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(9.25, 6);
  });

  it('colours each state differently', () => {
    const view = createMummiesView();
    view.build([mummy(0, 'patrol')]);
    const mesh = capsules(view.group);
    const states: MummyState[] = ['patrol', 'alert', 'chase', 'search', 'return'];
    const colours = states.map((s) => {
      view.update([mummy(0, s)], frame(0));
      const c = new Color();
      mesh.getColorAt(0, c);
      return c.getHexString();
    });
    expect(new Set(colours).size).toBe(states.length);
  });

  it('draws nothing while the sim reports no mummies (mummiesOff)', () => {
    const view = createMummiesView();
    view.build([mummy(0, 'patrol')]);
    view.update([], frame(0));
    expect(capsules(view.group).count).toBe(0);
  });

  it('crumbles from the kill time: squashes and sinks over crumbleMs, then hides', () => {
    const { crumbleMs, crumbleSquash, crumbleSink } = look.mummy;
    const view = createMummiesView();
    view.build([mummy(0, 'chase')]);
    view.died(0, 1000);
    const mesh = capsules(view.group);
    const dead = [mummy(0, 'chase', false)];
    view.update(dead, frame(1000));
    expect(bounds(mesh, 0).max.y).toBeCloseTo(look.mummy.height, 6);
    view.update(dead, frame(1000 + crumbleMs / 2));
    const half = bounds(mesh, 0);
    expect(half.max.y).toBeLessThan(look.mummy.height);
    expect(half.max.y).toBeGreaterThan(look.mummy.height * crumbleSquash - crumbleSink);
    view.update(dead, frame(1000 + crumbleMs - 1e-6));
    const end = bounds(mesh, 0);
    expect(end.max.y).toBeCloseTo(look.mummy.height * crumbleSquash - crumbleSink, 3);
    view.update(dead, frame(1000 + crumbleMs + 1));
    expect(heightOf(mesh, 0)).toBe(0);
  });

  it('the crumble runs on sim time: the same level time draws the same frame', () => {
    const view = createMummiesView();
    view.build([mummy(0, 'chase')]);
    view.died(0, 500);
    const dead = [mummy(0, 'chase', false)];
    const mesh = capsules(view.group);
    view.update(dead, frame(600));
    const a = bounds(mesh, 0).max.y;
    view.update(dead, frame(600)); // a paused sim (hit-stop, dev pause) holds the frame
    expect(bounds(mesh, 0).max.y).toBe(a);
  });

  it('a mummy reported dead with no kill time is hidden', () => {
    const view = createMummiesView();
    view.build([mummy(0, 'patrol')]);
    view.update([mummy(0, 'patrol', false)], frame(0));
    expect(heightOf(capsules(view.group), 0)).toBe(0);
  });

  it('a new level forgets the last one’s kills', () => {
    const view = createMummiesView();
    view.build([mummy(0, 'chase')]);
    view.died(0, 0);
    view.build([mummy(0, 'patrol')]);
    view.update([mummy(0, 'patrol')], frame(5000));
    expect(bounds(capsules(view.group), 0).max.y).toBeCloseTo(look.mummy.height, 6);
  });

  it('warms at creation: a zero-scale, never-culled prototype', () => {
    const view = createMummiesView({ truth: true });
    const proto = view.group.getObjectByName('mummies_prototype');
    expect(proto?.scale.x).toBe(0);
    let meshes = 0;
    proto?.traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      meshes++;
      expect(o.frustumCulled).toBe(false);
      expect(o.visible).toBe(true);
    });
    expect(meshes).toBe(2); // the capsule and the contact circle
  });

  it('an empty view holds every program key a full one draws', () => {
    const full = createMummiesView({ truth: true });
    full.build([mummy(0, 'chase')]);
    full.showTruth = true;
    full.update([mummy(0, 'chase')], frame(0));
    const empty = createMummiesView({ truth: true });
    empty.build([]);
    expect(programKeys(full.group).size).toBeGreaterThan(1); // the capsules and the circles
    expect([...programKeys(empty.group)]).toEqual(
      expect.arrayContaining([...programKeys(full.group)]),
    );
  });

  it('teardown empties the level; geometry and material are shared, never disposed', () => {
    const a = createMummiesView();
    const b = createMummiesView();
    a.build([mummy(0, 'patrol')]);
    a.update([mummy(0, 'patrol')], frame(0));
    expect(capsules(a.group).geometry).toBe(capsules(b.group).geometry);
    expect(capsules(a.group).material).toBe(capsules(b.group).material);
    a.teardown();
    expect(capsules(a.group).count).toBe(0);
  });

  it('the G overlay rings each live mummy with its contact circle (r 0.8 m), only when shown', () => {
    const view = createMummiesView({ truth: true });
    view.build([mummy(0, 'patrol')]);
    const circle = () => view.group.getObjectByName('mummy_contact_0') as Mesh;
    view.update([mummy(0, 'patrol')], frame(0));
    expect(circle().visible).toBe(false);
    view.showTruth = true;
    view.update([mummy(0, 'patrol')], frame(0));
    expect(circle().visible).toBe(true);
    circle().updateWorldMatrix(true, false);
    const b = new Box3().setFromObject(circle());
    expect(b.max.x - b.min.x).toBeCloseTo(2 * 2 * BODY_CAPSULE.radius, 2);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(AT.x, 6);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(AT.z, 6);
    view.update([mummy(0, 'patrol', false)], frame(0));
    expect(circle().visible).toBe(false);
    view.update([], frame(0));
    expect(circle().visible).toBe(false);
  });
  it('hands the HUD each drawn mummy’s crown and eyes (map ticket 08: eyes at 1.95 m of 2.1)', () => {
    const view = createMummiesView();
    view.build([mummy(0, 'chase')]);
    expect(view.anchors(0)).toBeNull(); // not drawn yet
    view.update([mummy(0, 'chase')], frame(0, { x: 4.5, z: 9.25 }));
    const a = view.anchors(0);
    expect(a?.head.x).toBeCloseTo(4.5, 9);
    expect(a?.head.y).toBeCloseTo(2.1, 9);
    expect(a?.head.z).toBeCloseTo(9.25, 9);
    expect(a?.eyes).toEqual({ x: a?.head.x, y: expect.closeTo(1.95, 9) as number, z: a?.head.z });
    expect(view.anchors(1)).toBeNull();
    // Dead, gone (mummiesOff) or torn down: no anchors.
    view.update([mummy(0, 'chase', false)], frame(0));
    expect(view.anchors(0)).toBeNull();
    view.update([mummy(0, 'chase')], frame(0));
    view.update([], frame(0));
    expect(view.anchors(0)).toBeNull();
    view.update([mummy(0, 'chase')], frame(0));
    view.teardown();
    expect(view.anchors(0)).toBeNull();
  });
});
