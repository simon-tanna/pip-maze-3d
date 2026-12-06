import { describe, expect, it, vi } from 'vitest';
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  ShaderLib,
  Vector3,
} from 'three';
import type {
  InstancedMesh,
  Material,
  Mesh,
  Object3D,
  WebGLProgramParametersWithUniforms,
} from 'three';
import type { Gltf } from '@assets/models';
import type { Spike, SpikeState } from '@core/hazards';
import { tileToWorld } from '@core/grid';
import { look } from '@render/look';
import { color } from '@render/palette';
import { SPIKE_PLATE_TOP } from '@render/spike-kit';
import { spikeVisual } from '@render/spike-visual';
import { createSpikesView, FLOOR_CONE_CAPACITY, SPIKE_CAPACITY } from '@render/spikes';
import type { SpikesViewOptions } from '@render/spikes';

/** The kit at its contract's sizes: a 1.76 m plate (frame top 0.11), a 1.25 m cone. */
const fakeKit = (): Gltf => {
  const nodes = {
    floor_plate: {
      geometry: new BoxGeometry(1.76, 0.11, 1.76).translate(0, 0.055, 0),
      material: new MeshStandardMaterial({ name: 'STEEL_DARK', color: color('STEEL_DARK') }),
    },
    floor_cone: {
      geometry: new ConeGeometry(0.115, 1.25, 16).translate(0, 0.625, 0),
      material: new MeshStandardMaterial({ name: 'STEEL_LIGHT', color: color('STEEL_LIGHT') }),
    },
  };
  return {
    getNode: (name) => {
      const n = nodes[name as keyof typeof nodes];
      if (!n) throw new Error(`no ${name}`);
      return n;
    },
  };
};
const view = (opts: SpikesViewOptions = {}) => createSpikesView(fakeKit(), opts);

const SPIKES: Spike[] = [
  { kind: 'floorSpike', tile: { col: 3, row: 2 }, phase: 0 },
  { kind: 'floorSpike', tile: { col: 8, row: 5 }, phase: 900 },
];
type At = [SpikeState, number];
const nowOf = (spikes: readonly Spike[], states: (SpikeState | At)[]) =>
  spikes.map((s, i) => {
    const st = states[i] ?? 'off';
    const [state, intoMs] = typeof st === 'string' ? [st, 5000] : st;
    return { ...s, state, intoMs };
  });
const now = (...states: (SpikeState | At)[]) => nowOf(SPIKES, states);
const frame = (timeMs = 10_000) => ({ timeMs });

/** A floor spike, then wall spikes on each axis: walls north-south at (5,4), west-east at (9,7). */
const MIXED: Spike[] = [
  { kind: 'floorSpike', tile: { col: 3, row: 2 }, phase: 0 },
  { kind: 'wallSpike', tile: { col: 5, row: 4 }, phase: 0, axis: 'ns' },
  { kind: 'wallSpike', tile: { col: 9, row: 7 }, phase: 0, axis: 'ew' },
];

const plates = (root: Object3D) => root.getObjectByName('spikes_floor') as InstancedMesh;
const cones = (root: Object3D) => root.getObjectByName('spikes_floor_cones') as InstancedMesh;
const wall = (root: Object3D) => root.getObjectByName('spikes_wall') as InstancedMesh;

/** Instance `i`'s translation and scale. */
const instance = (mesh: InstancedMesh, i: number) => {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  const p = new Vector3();
  const s = new Vector3();
  m.decompose(p, new Quaternion(), s);
  return { p, s };
};

/** Instance `i`'s world-space box (a unit box standing on the floor). */
const box = (mesh: InstancedMesh, i: number) => {
  const { p, s } = instance(mesh, i);
  return { x: p.x, z: p.z, bottom: p.y, top: p.y + s.y, sx: s.x, sz: s.z };
};

/** The cone tip's world height for cone instance `i` (the kit cone is 1.25 m). */
const tip = (root: Object3D, i: number) => {
  const { p, s } = instance(cones(root), i);
  return p.y + s.y * 1.25;
};

/** A plate's frame heat, as the emissive colour its instance carries. */
const heat = (root: Object3D, i: number) => {
  const a = plates(root).geometry.getAttribute('spikeHeat');
  return new Color(a.getX(i), a.getY(i), a.getZ(i));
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

describe('spikes view: the floor spike (ticket 13)', () => {
  it('holds the max trapCount over levels 0–4 (17) plates, and their cones', () => {
    expect(SPIKE_CAPACITY).toBe(17);
    const v = view();
    expect(plates(v.group).instanceMatrix.count).toBe(17);
    expect(cones(v.group).instanceMatrix.count).toBe(FLOOR_CONE_CAPACITY);
    // Room for the panel's largest grid, so tuning never grows a buffer.
    expect(FLOOR_CONE_CAPACITY).toBe(17 * 6 * 6);
  });

  it('stands a plate on each spike’s tile and a 4 × 4 grid of cones inside its frame', () => {
    const v = view();
    v.build(SPIKES);
    v.update(now('up', 'up'), frame());
    expect(plates(v.group).count).toBe(2);
    expect(cones(v.group).count).toBe(32);
    const s = look.spike;
    const inner = s.plateSize / 2 - s.frameWidth;
    SPIKES.forEach((sp, k) => {
      const w = tileToWorld(sp.tile.col, sp.tile.row);
      const plate = instance(plates(v.group), k).p;
      expect(plate.x).toBeCloseTo(w.x, 6);
      expect(plate.z).toBeCloseTo(w.z, 6);
      expect(plate.y).toBeCloseTo(0, 6);
      const xs = new Set<string>();
      const zs = new Set<string>();
      for (let c = 0; c < 16; c++) {
        const { p } = instance(cones(v.group), k * 16 + c);
        expect(Math.abs(p.x - w.x)).toBeLessThan(inner);
        expect(Math.abs(p.z - w.z)).toBeLessThan(inner);
        xs.add(p.x.toFixed(4));
        zs.add(p.z.toFixed(4));
      }
      expect([xs.size, zs.size]).toEqual([4, 4]);
    });
  });

  it('raises every cone’s tip to the plate top plus the state’s extension', () => {
    const v = view();
    v.build(SPIKES);
    const cases: At[] = [
      ['off', 5000],
      ['telegraph', 60],
      ['telegraph', 300],
      ['rise', 50],
      ['up', 1000],
      ['retract', 75],
      ['off', 60],
    ];
    for (const [state, intoMs] of cases) {
      v.update(now([state, intoMs], 'off'), frame());
      const want = SPIKE_PLATE_TOP + spikeVisual(state, intoMs, look.spike.floorHeight).extension;
      for (let c = 0; c < 16; c++)
        expect(tip(v.group, c), `${state} ${intoMs}`).toBeCloseTo(want, 6);
    }
    v.update(now('up', 'off'), frame());
    expect(tip(v.group, 0)).toBeCloseTo(SPIKE_PLATE_TOP + 1.25, 6);
    expect(tip(v.group, 16)).toBeCloseTo(SPIKE_PLATE_TOP + 0.015, 6);
  });

  it('sizes the cones from the look, so the panel tunes them live', () => {
    const saved = { ...look.spike };
    try {
      look.spike.floorHeight = 0.9;
      look.spike.floorConeRadius = 0.23;
      look.spike.floorGrid = 3;
      const v = view();
      v.build(SPIKES);
      v.update(now('up', 'up'), frame());
      expect(cones(v.group).count).toBe(18);
      const { s } = instance(cones(v.group), 0);
      expect(s.y).toBeCloseTo(0.9 / 1.25, 6);
      expect(s.x).toBeCloseTo(2, 6);
      expect(tip(v.group, 0)).toBeCloseTo(SPIKE_PLATE_TOP + 0.9, 6);
    } finally {
      Object.assign(look.spike, saved);
    }
  });

  it('heats the frame EMBER → FIRE_HOT under bloom; off is cold next to an up tile', () => {
    const v = view();
    v.build(SPIKES);
    const s = look.spike;
    v.update(now('off', ['up', 0]), frame());
    expect(heat(v.group, 0).getHex()).toBe(0);
    const hot = color('FIRE_HOT').multiplyScalar(s.frameHeat);
    expect(heat(v.group, 1).r).toBeCloseTo(hot.r, 6);
    expect(heat(v.group, 1).g).toBeCloseTo(hot.g, 6);
    expect(heat(v.group, 1).b).toBeCloseTo(hot.b, 6);
    v.update(now(['telegraph', 250], ['up', 1000]), frame());
    const half = color('EMBER')
      .lerp(color('FIRE_HOT'), 0.5)
      .multiplyScalar(0.5 * s.frameHeat);
    expect(heat(v.group, 0).r).toBeCloseTo(half.r, 6);
    expect(heat(v.group, 0).g).toBeCloseTo(half.g, 6);
    // Holding 0.3 while up.
    const held = color('EMBER')
      .lerp(color('FIRE_HOT'), 0.3)
      .multiplyScalar(0.3 * s.frameHeat);
    expect(heat(v.group, 1).r).toBeCloseTo(held.r, 6);
    // Under the bloom threshold of 2 at full heat.
    expect(Math.max(hot.r, hot.g, hot.b)).toBeLessThan(2);
  });

  it('heats only the frame: the plate material adds the instance heat where the frame is', () => {
    const v = view();
    const mat = plates(v.group).material as MeshStandardMaterial;
    expect(mat.customProgramCacheKey()).toMatch(/spike/);
    const shader = {
      vertexShader: ShaderLib.physical.vertexShader,
      fragmentShader: ShaderLib.physical.fragmentShader,
      uniforms: {},
    } as unknown as WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, undefined as never);
    expect(shader.vertexShader).toMatch(/attribute vec3 spikeHeat;/);
    expect(shader.vertexShader).toMatch(/vSpikeHeat = spikeHeat;/);
    expect(shader.fragmentShader).toMatch(/totalEmissiveRadiance \+= vSpikeHeat \*/);
    // The plate's own colour is its node's: STEEL_DARK.
    expect(mat.color.getHex()).toBe(color('STEEL_DARK').getHex());
  });

  it('rumbles the plate and cones through the telegraph, still otherwise', () => {
    const v = view();
    v.build(SPIKES);
    const w = tileToWorld(3, 2);
    const offset = () => {
      const { p } = instance(plates(v.group), 0);
      return Math.hypot(p.x - w.x, p.z - w.z);
    };
    let most = 0;
    for (let t = 0; t < 100; t += 7) {
      v.update(now(['telegraph', 400], 'off'), frame(10_000 + t));
      most = Math.max(most, offset());
      expect(offset()).toBeLessThanOrEqual(look.spike.rumble * Math.SQRT2 + 1e-9);
    }
    expect(most).toBeGreaterThan(0.01);
    v.update(now('up', 'off'), frame(10_013));
    expect(offset()).toBe(0);
    const calm = view({ reducedMotion: () => true });
    calm.build(SPIKES);
    calm.update(now(['telegraph', 400], 'off'), frame(10_013));
    const { p } = instance(plates(calm.group), 0);
    expect(p.x).toBeCloseTo(w.x, 9);
  });

  it('kicks up dust once as each telegraph begins, dated to its start', () => {
    const dust = vi.fn();
    const v = view({ dust });
    v.build(SPIKES);
    v.update(now('off', 'off'), frame(1000));
    expect(dust).not.toHaveBeenCalled();
    v.update(now(['telegraph', 16], 'off'), frame(1016));
    expect(dust).toHaveBeenCalledTimes(1);
    expect(dust).toHaveBeenLastCalledWith(tileToWorld(3, 2), 1000);
    v.update(now(['telegraph', 200], 'off'), frame(1200));
    expect(dust).toHaveBeenCalledTimes(1);
    v.update(now('up', 'off'), frame(1700));
    v.update(now('off', ['telegraph', 0]), frame(5000));
    expect(dust).toHaveBeenCalledTimes(2);
    expect(dust).toHaveBeenLastCalledWith(tileToWorld(8, 5), 5000);
  });

  it('warms at creation: a zero-scale, never-culled prototype', () => {
    const v = view();
    const proto = v.group.getObjectByName('spikes_prototype');
    expect(proto?.scale.x).toBe(0);
    let culled = true;
    proto?.traverse((o) => {
      if ((o as Mesh).isMesh) culled = o.frustumCulled;
    });
    expect(culled).toBe(false);
  });

  it('an empty view holds every program key a full one draws', () => {
    const full = view({ truth: true });
    full.build(MIXED);
    full.update(nowOf(MIXED, ['up', 'telegraph', 'up']), frame());
    const empty = view({ truth: true });
    empty.build([]);
    expect(programKeys(full.group).size).toBeGreaterThan(2); // plate, cones, wall boxes, slabs
    expect([...programKeys(empty.group)]).toEqual(
      expect.arrayContaining([...programKeys(full.group)]),
    );
  });
});

describe('spikes view: wall spikes (greybox, ticket 07)', () => {
  it('draws a wall spike as two boxes facing each other along its axis, not as a floor plate', () => {
    const v = view();
    v.build(MIXED);
    v.update(nowOf(MIXED, ['up', 'up', 'up']), frame());
    expect(plates(v.group).count).toBe(1);
    const mesh = wall(v.group);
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

  it('a wall spike reaches by state, in a colour per state', () => {
    const v = view();
    v.build(MIXED);
    const colours = new Set<string>();
    const reach = (state: SpikeState) => {
      v.update(nowOf(MIXED, ['off', state, 'off']), frame());
      const c = new Color();
      wall(v.group).getColorAt(0, c);
      colours.add(c.getHexString());
      return box(wall(v.group), 0).sz;
    };
    const s = look.spike;
    expect(reach('up')).toBeCloseTo(s.wallReach, 6);
    expect(reach('rise')).toBeCloseTo(s.wallReach, 6);
    expect(reach('telegraph')).toBeCloseTo(s.peek * s.wallReach, 6);
    expect(reach('retract')).toBeCloseTo(s.peek * s.wallReach, 6);
    expect(reach('off')).toBeCloseTo(s.offProud, 6);
    expect(colours.size).toBe(5);
  });

  it('holds the capacity: 17 pairs of wall boxes', () => {
    expect(wall(view().group).instanceMatrix.count).toBe(34);
  });
});

describe('spikes view: levels', () => {
  it('teardown empties the level; the kit’s geometry and materials are never disposed', () => {
    const kit = fakeKit();
    const v = createSpikesView(kit);
    const cone = kit.getNode('floor_cone');
    const dispose = vi.spyOn(cone.geometry, 'dispose');
    v.build(SPIKES);
    expect(cones(v.group).geometry).toBe(cone.geometry);
    expect(cones(v.group).material).toBe(cone.material);
    v.build(MIXED);
    v.teardown();
    expect(plates(v.group).count).toBe(0);
    expect(cones(v.group).count).toBe(0);
    expect(wall(v.group).count).toBe(0);
    expect(dispose).not.toHaveBeenCalled();
  });

  it('the truth overlay shows a spike tile only while it is up, and only when shown', () => {
    const v = view({ truth: true });
    v.build(SPIKES);
    const slab = (i: number) => v.group.getObjectByName(`spike_truth_${i}`);
    v.update(now('up', 'telegraph'), frame());
    expect(slab(0)?.visible).toBe(false);
    v.showTruth = true;
    v.update(now('up', 'telegraph'), frame());
    expect(slab(0)?.visible).toBe(true);
    expect(slab(1)?.visible).toBe(false);
    v.update(now('retract', 'up'), frame());
    expect(slab(0)?.visible).toBe(false);
    expect(slab(1)?.visible).toBe(true);
    v.teardown();
    expect(slab(0)).toBeUndefined();
  });
});
