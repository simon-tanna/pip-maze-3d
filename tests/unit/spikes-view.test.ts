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
import { LEVEL_CONFIGS } from '@core/generator';
import type { Spike, SpikeState } from '@core/hazards';
import { tileToWorld } from '@core/grid';
import { look } from '@render/look';
import { color } from '@render/palette';
import { SPIKE_PLATE_TOP, WALL_SLOT_PROUD } from '@render/spike-kit';
import { spikeVisual } from '@render/spike-visual';
import {
  createSpikesView,
  FLOOR_CONE_CAPACITY,
  SPIKE_CAPACITY,
  WALL_CONE_CAPACITY,
} from '@render/spikes';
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
    // On the north face (z −1), 1 cm proud, 0.88 × 1.21 m from 0.07 m up.
    wall_frame: {
      geometry: new BoxGeometry(0.88, 1.21, 0.04).translate(0, 0.07 + 1.21 / 2, -1.01),
      material: new MeshStandardMaterial({ name: 'STEEL_DARK', color: color('STEEL_DARK') }),
    },
    // Base on the origin, pointing south (+z), 0.95 m long.
    wall_cone: {
      geometry: new ConeGeometry(0.08, 0.95, 16).translate(0, 0.475, 0).rotateX(Math.PI / 2),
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
const wallCones = (root: Object3D) => root.getObjectByName('spikes_wall_cones') as InstancedMesh;

/** A local point of instance `i`, in world space. */
const at = (mesh: InstancedMesh, i: number, local: Vector3) => {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  return local.clone().applyMatrix4(m);
};
/** Instance `i`'s local +z (the way a slot looks and a wall cone points), in world space. */
const facing = (mesh: InstancedMesh, i: number) =>
  at(mesh, i, new Vector3(0, 0, 1))
    .sub(at(mesh, i, new Vector3()))
    .normalize();
/** A wall cone's tip (the kit cone is 0.95 m along +z). */
const wallTip = (root: Object3D, i: number) => at(wallCones(root), i, new Vector3(0, 0, 0.95));
/** A slot frame's heat. */
const slotHeat = (root: Object3D, i: number) => {
  const a = wall(root).geometry.getAttribute('spikeHeat');
  return new Color(a.getX(i), a.getY(i), a.getZ(i));
};

/** Instance `i`'s translation and scale. */
const instance = (mesh: InstancedMesh, i: number) => {
  const m = new Matrix4();
  mesh.getMatrixAt(i, m);
  const p = new Vector3();
  const s = new Vector3();
  m.decompose(p, new Quaternion(), s);
  return { p, s };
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
  it('holds the max trapCount over every level config in plates, and their cones', () => {
    const counts = LEVEL_CONFIGS.map((c) => c.trapCount);
    expect(counts.every((n) => n <= SPIKE_CAPACITY)).toBe(true);
    expect(counts).toContain(SPIKE_CAPACITY);
    const v = view();
    expect(plates(v.group).instanceMatrix.count).toBe(SPIKE_CAPACITY);
    expect(cones(v.group).instanceMatrix.count).toBe(FLOOR_CONE_CAPACITY);
    // Room for the panel's largest grid (6 × 6), so tuning never grows a buffer.
    expect(FLOOR_CONE_CAPACITY).toBe(SPIKE_CAPACITY * 6 * 6);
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
    expect(programKeys(full.group).size).toBeGreaterThan(3); // plate, cones, slot frame, slabs
    expect([...programKeys(empty.group)]).toEqual(
      expect.arrayContaining([...programKeys(full.group)]),
    );
  });
});

describe('spikes view: wall spikes (ticket 14)', () => {
  const ALL_UP = nowOf(MIXED, ['up', 'up', 'up']);
  /** A point on the kit frame's face plane (local z −1), 0.5 m up. */
  const ON_FACE = new Vector3(0, 0.5, -1);

  it('holds SPIKE_CAPACITY wall spikes: two slot frames each, and their cones at the panel’s most per side', () => {
    const v = view();
    expect(wall(v.group).instanceMatrix.count).toBe(2 * SPIKE_CAPACITY);
    expect(WALL_CONE_CAPACITY).toBe(SPIKE_CAPACITY * 2 * 8);
    expect(wallCones(v.group).instanceMatrix.count).toBe(WALL_CONE_CAPACITY);
  });

  it('sets two slot frames on the flanking wall faces, looking at each other along the axis', () => {
    const v = view();
    v.build(MIXED);
    v.update(ALL_UP, frame());
    expect(plates(v.group).count).toBe(1);
    const mesh = wall(v.group);
    expect(mesh.count).toBe(4);
    // 'ns' at (5,4): centre (11, 9); faces z 8 (north) and z 10 (south).
    const ns = [0, 1].map((i) => ({ p: at(mesh, i, ON_FACE), d: facing(mesh, i) }));
    ns.sort((a, b) => a.p.z - b.p.z);
    expect(ns[0]?.p.z).toBeCloseTo(8, 6);
    expect(ns[1]?.p.z).toBeCloseTo(10, 6);
    for (const f of ns) {
      expect(f.p.x).toBeCloseTo(11, 6);
      expect(f.p.y).toBeCloseTo(0.5, 6);
    }
    expect(ns[0]?.d.z).toBeCloseTo(1, 6); // the north slot looks south
    expect(ns[1]?.d.z).toBeCloseTo(-1, 6);
    // 'ew' at (9,7): centre (19, 15); faces x 18 (west) and x 20 (east).
    const ew = [2, 3].map((i) => ({ p: at(mesh, i, ON_FACE), d: facing(mesh, i) }));
    ew.sort((a, b) => a.p.x - b.p.x);
    expect(ew[0]?.p.x).toBeCloseTo(18, 6);
    expect(ew[1]?.p.x).toBeCloseTo(20, 6);
    for (const f of ew) expect(f.p.z).toBeCloseTo(15, 6);
    expect(ew[0]?.d.x).toBeCloseTo(1, 6);
    expect(ew[1]?.d.x).toBeCloseTo(-1, 6);
  });

  it('drives 6 cones per side across 0.35–1.0 m, staggered 0.16 m, tip to tip along the axis', () => {
    const v = view();
    v.build(MIXED);
    v.update(ALL_UP, frame());
    expect(wallCones(v.group).count).toBe(24);
    const s = look.spike;
    // 'ns' at (5,4): cones 0–5 from the north wall, 6–11 from the south.
    const north = [0, 1, 2, 3, 4, 5].map((i) => wallTip(v.group, i));
    const south = [6, 7, 8, 9, 10, 11].map((i) => wallTip(v.group, i));
    const ys = north.map((p) => p.y).sort((a, b) => a - b);
    expect(ys[0]).toBeCloseTo(0.35, 6);
    expect(ys[5]).toBeCloseTo(1, 6);
    expect(new Set(ys.map((y) => y.toFixed(4))).size).toBe(6);
    expect(new Set(north.map((p) => (p.x - 11).toFixed(4)))).toEqual(
      new Set(['-0.1600', '0.1600']),
    );
    for (let k = 0; k < 6; k++) {
      const n = north[k];
      const so = south[k];
      // Up: each tip a full reach out of its slot plate, facing its partner at the same x and y.
      expect(n?.z).toBeCloseTo(8 + WALL_SLOT_PROUD + s.wallReach, 6);
      expect(so?.z).toBeCloseTo(10 - WALL_SLOT_PROUD - s.wallReach, 6);
      expect(so?.x).toBeCloseTo(n?.x ?? NaN, 6);
      expect(so?.y).toBeCloseTo(n?.y ?? NaN, 6);
      expect(facing(wallCones(v.group), k).z).toBeCloseTo(1, 6);
      expect(facing(wallCones(v.group), 6 + k).z).toBeCloseTo(-1, 6);
    }
    // 'ew' at (9,7): cones 12–17 from the west wall, pointing east, staggered in z.
    const west = [12, 13, 14, 15, 16, 17].map((i) => wallTip(v.group, i));
    for (const p of west) expect(p.x).toBeCloseTo(18 + WALL_SLOT_PROUD + s.wallReach, 6);
    expect(new Set(west.map((p) => (p.z - 15).toFixed(4)))).toEqual(new Set(['-0.1600', '0.1600']));
    expect(facing(wallCones(v.group), 12).x).toBeCloseTo(1, 6);
    expect(facing(wallCones(v.group), 18).x).toBeCloseTo(-1, 6);
  });

  it('reaches by the state’s extension, measured from the slot plate', () => {
    const v = view();
    v.build(MIXED);
    const s = look.spike;
    const cases: At[] = [
      ['off', 5000],
      ['telegraph', 60],
      ['rise', 50],
      ['up', 1000],
      ['retract', 75],
      ['off', 60],
    ];
    for (const [state, intoMs] of cases) {
      v.update(nowOf(MIXED, ['off', [state, intoMs], 'off']), frame());
      const ext = spikeVisual(state, intoMs, s.wallReach).extension;
      expect(wallTip(v.group, 0).z, `${state} ${intoMs}`).toBeCloseTo(8 + WALL_SLOT_PROUD + ext, 6);
      expect(wallTip(v.group, 6).z).toBeCloseTo(10 - WALL_SLOT_PROUD - ext, 6);
    }
    // Off: the tips just stand out of the slot (a cold glint).
    v.update(nowOf(MIXED, ['off', 'off', 'off']), frame());
    expect(wallTip(v.group, 0).z).toBeCloseTo(8 + WALL_SLOT_PROUD + 0.015, 6);
  });

  it('sizes the wall cones and slots from the look, so the panel tunes them live', () => {
    const saved = { ...look.spike };
    try {
      look.spike.wallPerSide = 4;
      look.spike.wallReach = 0.5;
      look.spike.wallConeRadius = 0.16;
      const v = view();
      v.build(MIXED);
      v.update(ALL_UP, frame());
      expect(wallCones(v.group).count).toBe(16);
      const { s } = instance(wallCones(v.group), 0);
      expect(s.z).toBeCloseTo(0.5 / 0.95, 6);
      expect(s.x).toBeCloseTo(2, 6);
      expect(wallTip(v.group, 0).z).toBeCloseTo(8 + WALL_SLOT_PROUD + 0.5, 6);
      // The slot grows round the fatter cones: 0.16 + 0.16 + 0.2 either side of centre.
      expect(instance(wall(v.group), 0).s.x).toBeCloseTo(0.52 / 0.44, 6);
    } finally {
      Object.assign(look.spike, saved);
    }
  });

  it('heats the slot rim EMBER → FIRE_HOT at slotHeat, under bloom; off is cold', () => {
    const v = view();
    v.build(MIXED);
    const s = look.spike;
    v.update(nowOf(MIXED, ['off', ['up', 0], 'off']), frame());
    const hot = color('FIRE_HOT').multiplyScalar(s.slotHeat);
    for (const i of [0, 1]) {
      expect(slotHeat(v.group, i).r).toBeCloseTo(hot.r, 6);
      expect(slotHeat(v.group, i).g).toBeCloseTo(hot.g, 6);
    }
    expect(slotHeat(v.group, 2).getHex()).toBe(0);
    expect(Math.max(hot.r, hot.g, hot.b)).toBeLessThan(2);
    v.update(nowOf(MIXED, ['off', ['telegraph', 250], 'off']), frame());
    const half = color('EMBER')
      .lerp(color('FIRE_HOT'), 0.5)
      .multiplyScalar(0.5 * s.slotHeat);
    expect(slotHeat(v.group, 0).r).toBeCloseTo(half.r, 6);
    // The rim only: the frame's material masks the heat to outside the slot plate.
    const mat = wall(v.group).material as MeshStandardMaterial;
    expect(mat.customProgramCacheKey()).toMatch(/spike-wall/);
    expect(mat.color.getHex()).toBe(color('STEEL_DARK').getHex());
    const shader = {
      vertexShader: ShaderLib.physical.vertexShader,
      fragmentShader: ShaderLib.physical.fragmentShader,
      uniforms: {},
    } as unknown as WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, undefined as never);
    expect(shader.fragmentShader).toMatch(/totalEmissiveRadiance \+= vSpikeHeat \*/);
  });

  it('rumbles the slots and cones along the face through the telegraph; none under reduced motion', () => {
    const v = view();
    v.build(MIXED);
    const drift = () => {
      const p = at(wall(v.group), 0, ON_FACE);
      const c = wallTip(v.group, 0);
      return { lateral: Math.abs(p.x - 11), z: p.z, coneLateral: c.x - p.x };
    };
    v.update(nowOf(MIXED, ['off', 'up', 'off']), frame(10_000));
    const still = drift().coneLateral;
    let most = 0;
    for (let t = 0; t < 100; t += 7) {
      v.update(nowOf(MIXED, ['off', ['telegraph', 400], 'off']), frame(10_000 + t));
      const d = drift();
      most = Math.max(most, d.lateral);
      expect(d.lateral).toBeLessThanOrEqual(look.spike.rumble + 1e-9);
      expect(Math.abs(d.z - 8)).toBeLessThan(1e-9); // never off its wall
      expect(d.coneLateral).toBeCloseTo(still, 5); // the cones move with their slot
    }
    expect(most).toBeGreaterThan(0.01);
    v.update(nowOf(MIXED, ['off', 'up', 'off']), frame(10_013));
    expect(drift().lateral).toBeCloseTo(0, 9);
    const calm = view({ reducedMotion: () => true });
    calm.build(MIXED);
    calm.update(nowOf(MIXED, ['off', ['telegraph', 400], 'off']), frame(10_013));
    expect(at(wall(calm.group), 0, ON_FACE).x).toBeCloseTo(11, 9);
  });

  it('drops dust from the slots once as each telegraph begins, dated to its start', () => {
    const dust = vi.fn();
    const wallDust = vi.fn();
    const v = view({ dust, wallDust });
    v.build(MIXED);
    v.update(nowOf(MIXED, ['off', 'off', 'off']), frame(1000));
    v.update(nowOf(MIXED, ['off', ['telegraph', 16], 'off']), frame(1016));
    expect(wallDust).toHaveBeenCalledTimes(1);
    expect(wallDust).toHaveBeenLastCalledWith(tileToWorld(5, 4), 'ns', 1000);
    expect(dust).not.toHaveBeenCalled();
    v.update(nowOf(MIXED, ['off', ['telegraph', 200], ['telegraph', 0]]), frame(1200));
    expect(wallDust).toHaveBeenCalledTimes(2);
    expect(wallDust).toHaveBeenLastCalledWith(tileToWorld(9, 7), 'ew', 1200);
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
    expect(wallCones(v.group).count).toBe(0);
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
