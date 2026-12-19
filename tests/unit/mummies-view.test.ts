import { beforeAll, describe, expect, it } from 'vitest';
import { Box3 } from 'three';
import type { Camera, Material, Mesh, MeshStandardMaterial, Object3D, Scene } from 'three';
import type { WebGLRenderer, BufferGeometry, Group } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { instantiateCharacter } from '@assets/models';
import { BODY_CAPSULE } from '@core/blade';
import { LEVEL_CONFIGS } from '@core/generator';
import type { Dir } from '@core/grid-input';
import { tileToWorld } from '@core/grid';
import type { GridPos, WorldXZ } from '@core/grid';
import { MUMMY_TIMING } from '@core/mummy-ai';
import type { MummyState } from '@core/mummy-ai';
import type { MummyNow } from '@game/sim';
import { facingYaw } from '@render/hero';
import { look } from '@render/look';
import {
  clipFor,
  createMummiesView,
  crumbleAt,
  eyeGlow,
  gaitTime,
  MUMMY_CAPACITY,
  MUMMY_MODEL,
  STAND_MS,
  turnTo,
  yawAt,
  yawToward,
} from '@render/mummies';
import type { MummiesViewOptions, MummyFrame } from '@render/mummies';
import { parseModel } from './support/glb';

let gltf: GLTF;
beforeAll(async () => {
  gltf = await parseModel(MUMMY_MODEL, { skipTextures: true });
});
const view = (opts: MummiesViewOptions = {}) =>
  createMummiesView(
    Array.from({ length: MUMMY_CAPACITY }, () => instantiateCharacter(gltf)),
    opts,
  );

const T = (c: number, r: number): GridPos => ({ col: c, row: r });
const mummy = (state: MummyState, over: Partial<MummyNow> = {}): MummyNow => ({
  index: 0,
  state,
  from: T(5, 1),
  to: T(5, 1),
  progress: 1,
  facing: 'east',
  alive: true,
  ...over,
});
const AT: WorldXZ = tileToWorld(5, 1);
const frame = (levelMs: number, at: WorldXZ = AT, hero?: WorldXZ): MummyFrame => ({
  levelMs,
  position: () => at,
  ...(hero ? { hero } : {}),
});
/** A step from `from` to `to` at `progress`, drawn where the sim would put it. */
const stepping = (state: MummyState, from: GridPos, to: GridPos, progress: number) => {
  const a = tileToWorld(from.col, from.row);
  const b = tileToWorld(to.col, to.row);
  const at = { x: a.x + (b.x - a.x) * progress, z: a.z + (b.z - a.z) * progress };
  const facing: Dir =
    to.col > from.col ? 'east' : to.col < from.col ? 'west' : to.row > from.row ? 'south' : 'north';
  return { now: mummy(state, { from, to, progress, facing }), at };
};

const slot = (root: Object3D) => root.getObjectByName('mummy_0') as Group;
const body = (root: Object3D) => slot(root).getObjectByName('mummy_body') as Object3D;
/** Slot 0's eye material (every slot has its own). */
const eyeMaterial = (root: Object3D) => {
  let eye: MeshStandardMaterial | null = null;
  slot(root).traverse((o) => {
    const m = (o as Mesh).material as MeshStandardMaterial | undefined;
    if ((o as Mesh).isMesh && m?.name === 'CURSE') eye = m;
  });
  if (!eye) throw new Error('no eye material');
  return eye as MeshStandardMaterial;
};
/** Finish the boot warm, as the first rendered frame does. */
const warmed = (root: Object3D) => {
  const meshes: Mesh[] = [];
  root.traverse((o) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  for (const m of meshes) {
    m.onAfterRender(
      null as unknown as WebGLRenderer,
      null as unknown as Scene,
      null as unknown as Camera,
      m.geometry as BufferGeometry,
      m.material as Material,
      null as unknown as Group,
    );
  }
};
/** Angle a minus b, wrapped to (−π, π]. */
const diff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

describe('mummy gait: clip time from step progress', () => {
  const D = 0.8; // walk: two 400 ms steps

  it('each step is half the clip, the half chosen by the parity of the tile it leaves', () => {
    expect(gaitTime(T(4, 1), T(5, 1), 0, D)).toBeCloseTo(D / 2, 9); // (4+1) odd: second half
    expect(gaitTime(T(4, 1), T(5, 1), 0.5, D)).toBeCloseTo(0.75 * D, 9);
    expect(gaitTime(T(5, 1), T(6, 1), 0, D)).toBeCloseTo(0, 9);
    expect(gaitTime(T(5, 1), T(6, 1), 0.25, D)).toBeCloseTo(D / 8, 9);
  });

  it('runs on across chained steps, and the stand holds the pose the step ended on', () => {
    // End of the step 4→5, the stand on 5, and the start of 5→6 are one pose.
    const end = gaitTime(T(4, 1), T(5, 1), 1, D);
    const stand = gaitTime(T(5, 1), T(5, 1), 1, D);
    const next = gaitTime(T(5, 1), T(6, 1), 0, D);
    expect(end % D).toBeCloseTo(0, 9);
    expect(stand).toBeCloseTo(0, 9);
    expect(next).toBeCloseTo(0, 9);
    // And the other parity: the stand at the end of 5→6 is the clip's midpoint.
    expect(gaitTime(T(5, 1), T(6, 1), 1, D)).toBeCloseTo(D / 2, 9);
    expect(gaitTime(T(6, 1), T(6, 1), 1, D)).toBeCloseTo(D / 2, 9);
  });

  it('walk and chase stay planted through their stands; longer stands idle', () => {
    expect(STAND_MS).toEqual({ walk: 200, chase: 150 });
    for (const s of ['patrol', 'return'] as const) {
      expect(clipFor(s, 0)).toBe('walk');
      expect(clipFor(s, 200)).toBe('walk');
      expect(clipFor(s, 201)).toBe('idle');
    }
    expect(clipFor('chase', 150)).toBe('chase');
    expect(clipFor('chase', 151)).toBe('idle');
    expect(clipFor('alert', 1e6)).toBe('alert');
    expect(clipFor('search', 0)).toBe('search');
  });

  it('the view drives the clip from the drawn position mid-step (not the tick’s progress)', () => {
    const v = view();
    v.build([]);
    // Patrolling 4 → 5, a third of the way, but the sim's progress is a tick stale.
    const s = stepping('patrol', T(4, 1), T(5, 1), 1 / 3);
    v.update([{ ...s.now, progress: 0.3 }], frame(1000, s.at));
    const walk = v.pose(0)?.times.walk ?? NaN;
    const duration = 2 * (MUMMY_TIMING.patrolStep / 1000);
    expect(walk).toBeCloseTo(gaitTime(T(4, 1), T(5, 1), 1 / 3, duration), 6);
  });

  it('a stand between patrol steps keeps walk at full weight (no crossfade to idle)', () => {
    const v = view();
    v.build([]);
    let t = 600;
    // Step 4 → 5 over 400 ms (the first patrol tick of a level idles until the step).
    for (let p = 0; p <= 1; p += 0.25, t += 100) {
      const s = stepping('patrol', T(4, 1), T(5, 1), p);
      v.update([s.now], frame(t, s.at));
    }
    t += look.mummy.fadeMs; // the idle → walk crossfade is long over
    v.update([mummy('patrol', { from: T(5, 1), to: T(5, 1) })], frame(t));
    for (const dt of [0, 100, STAND_MS.walk - 1]) {
      v.update([mummy('patrol')], frame(t + dt));
      expect(v.pose(0)?.clip).toBe('walk');
      expect(v.pose(0)?.weights.walk).toBe(1);
      expect(v.pose(0)?.weights.idle).toBe(0);
    }
  });

  it('alert plays once over its 350 ms; search loops its 1.2 s', () => {
    const v = view();
    v.build([]);
    v.update([mummy('patrol')], frame(0));
    v.stateChanged(0, 'alert', 1000);
    v.update([mummy('alert')], frame(1000 + 175));
    expect(v.pose(0)?.times.alert).toBeCloseTo(0.175, 6);
    v.update([mummy('alert')], frame(1000 + 500));
    expect(v.pose(0)?.times.alert).toBeCloseTo(MUMMY_TIMING.alert / 1000, 6);
    expect(v.pose(0)?.weights.alert).toBe(1);
    v.stateChanged(0, 'search', 2000);
    v.update([mummy('search')], frame(2000 + 1200 + 300));
    expect(v.pose(0)?.clip).toBe('search');
    expect(v.pose(0)?.times.search).toBeCloseTo(0.3, 6);
  });

  it('a clip change crossfades over fadeMs', () => {
    const v = view();
    v.build([]);
    v.update([mummy('patrol')], frame(0));
    v.update([mummy('alert')], frame(1000));
    const half = v.pose(0);
    expect(half?.clip).toBe('alert');
    v.update([mummy('alert')], frame(1000 + look.mummy.fadeMs / 2));
    expect(v.pose(0)?.weights.alert).toBeCloseTo(0.5, 6);
    expect(v.pose(0)?.weights.idle).toBeCloseTo(0.5, 6);
    v.update([mummy('alert')], frame(1000 + look.mummy.fadeMs));
    expect(v.pose(0)?.weights.alert).toBe(1);
  });
});

describe('mummy facing (render-only)', () => {
  it('turnTo takes the shortest arc (north → west turns a quarter, not three)', () => {
    const start = { from: facingYaw('north'), delta: 0, startMs: 0, durationMs: 0 };
    const turn = turnTo(start, facingYaw('west'), 100, 150);
    expect(Math.abs(turn.delta)).toBeCloseTo(Math.PI / 2, 9);
    expect(diff(yawAt(turn, 100 + 75), facingYaw('north'))).toBeCloseTo(
      Math.sign(turn.delta) * (Math.PI / 4),
      9,
    );
    expect(diff(yawAt(turn, 400), facingYaw('west'))).toBeCloseTo(0, 9);
  });

  it('the view turns to a new sim facing over turnMs (150) of level time', () => {
    const v = view();
    v.build([]);
    const T150 = look.mummy.turnMs;
    expect(T150).toBe(150);
    v.update([mummy('patrol', { facing: 'east' })], frame(0));
    expect(diff(body(v.group).rotation.y, facingYaw('east'))).toBeCloseTo(0, 9);
    v.update([mummy('patrol', { facing: 'south' })], frame(1000));
    v.update([mummy('patrol', { facing: 'south' })], frame(1000 + T150 / 2));
    expect(diff(body(v.group).rotation.y, facingYaw('east'))).toBeCloseTo(-Math.PI / 4, 9);
    v.update([mummy('patrol', { facing: 'south' })], frame(1000 + T150));
    expect(diff(body(v.group).rotation.y, facingYaw('south'))).toBeCloseTo(0, 9);
  });

  it('on alert it turns to face the hero over alertTurnMs (200), whatever the sim facing', () => {
    const v = view();
    v.build([]);
    const ms = look.mummy.alertTurnMs;
    expect(ms).toBe(200);
    v.update([mummy('patrol', { facing: 'east' })], frame(0));
    // The hero is north-west of the mummy: the turn heads there, not to the step facing.
    const hero = { x: AT.x - 4, z: AT.z - 4 };
    const target = yawToward(AT, hero);
    v.stateChanged(0, 'alert', 1000);
    v.update([mummy('alert', { facing: 'east' })], frame(1000, AT, hero));
    expect(diff(body(v.group).rotation.y, facingYaw('east'))).toBeCloseTo(0, 9);
    v.update([mummy('alert', { facing: 'east' })], frame(1000 + ms / 2, AT, hero));
    const mid = diff(body(v.group).rotation.y, facingYaw('east'));
    expect(mid).toBeCloseTo(diff(target, facingYaw('east')) / 2, 9);
    // The hero moving mid-alert doesn't re-aim it.
    v.update([mummy('alert', { facing: 'east' })], frame(1000 + ms, AT, { x: 0, z: 0 }));
    expect(diff(body(v.group).rotation.y, target)).toBeCloseTo(0, 9);
    // The chase's first step turns to its own facing over turnMs.
    v.update([mummy('chase', { facing: 'north' })], frame(1400, AT, hero));
    v.update([mummy('chase', { facing: 'north' })], frame(1400 + look.mummy.turnMs, AT, hero));
    expect(diff(body(v.group).rotation.y, facingYaw('north'))).toBeCloseTo(0, 9);
  });
});

describe('mummy eyes: CURSE emissive per state over time', () => {
  const m = look.mummy;

  it('patrol and return glow just under the bloom line; chase holds above the alert peak', () => {
    expect(eyeGlow('patrol', 0)).toBe(1.85);
    expect(eyeGlow('return', 5000)).toBe(1.85);
    expect(eyeGlow('chase', 0)).toBe(5.35);
    expect(eyeGlow('chase', 9000)).toBe(5.35);
  });

  it('alert ramps from patrol to 4.3 at 44% of its 350 ms, then holds', () => {
    const peakMs = 0.44 * MUMMY_TIMING.alert;
    expect(eyeGlow('alert', 0)).toBeCloseTo(m.patrolGlow, 9);
    expect(eyeGlow('alert', peakMs / 2)).toBeCloseTo((m.patrolGlow + 4.3) / 2, 9);
    expect(eyeGlow('alert', peakMs)).toBeCloseTo(4.3, 9);
    expect(eyeGlow('alert', MUMMY_TIMING.alert)).toBeCloseTo(4.3, 9);
  });

  it('search fades from chase back to patrol over 1.2 s', () => {
    expect(eyeGlow('search', 0)).toBeCloseTo(m.chaseGlow, 9);
    expect(eyeGlow('search', 600)).toBeCloseTo((m.chaseGlow + m.patrolGlow) / 2, 9);
    expect(eyeGlow('search', 1200)).toBeCloseTo(m.patrolGlow, 9);
    expect(eyeGlow('search', 5000)).toBeCloseTo(m.patrolGlow, 9);
  });

  it('the view lights only the CURSE eyes, from the state’s entry time', () => {
    const v = view();
    v.build([]);
    v.update([mummy('patrol')], frame(0));
    v.stateChanged(0, 'alert', 1000);
    v.update([mummy('alert')], frame(1000 + 0.44 * MUMMY_TIMING.alert));
    const eye = eyeMaterial(v.group);
    expect(eye.emissiveIntensity).toBeCloseTo(4.3, 6);
    expect(eye.emissive.getHex()).not.toBe(0);
    v.group.traverse((o) => {
      const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
      if (!(o as Mesh).isMesh || !mat || mat.name === 'CURSE' || !mat.emissive) return;
      expect(mat.emissive.getHex()).toBe(0);
    });
  });
});

describe('mummy eyes: normalised by count (several above the bloom line)', () => {
  /** Slot `i`'s drawn eye: the pose's glow, checked against its CURSE material. */
  const drawn = (v: ReturnType<typeof view>, i: number) => {
    let eye: MeshStandardMaterial | null = null;
    // By position: the model's own meshes are named `mummy`, `mummy_1`, … too.
    v.group.getObjectByName('mummies')?.children[i]?.traverse((o) => {
      const mat = (o as Mesh).material as MeshStandardMaterial | undefined;
      if ((o as Mesh).isMesh && mat?.name === 'CURSE') eye = mat;
    });
    const glow = v.pose(i)?.eyeGlow ?? NaN;
    expect((eye as MeshStandardMaterial | null)?.emissiveIntensity).toBeCloseTo(glow, 9);
    return glow;
  };
  const crowd = (...states: MummyState[]) => states.map((state, index) => mummy(state, { index }));

  it('holds the bloom line (2) and the count power (0.5)', () => {
    expect(look.mummy.bloomLine).toBe(2);
    expect(look.mummy.normPower).toBe(0.5);
  });

  it('one mummy above the line is M2’s exact glow', () => {
    const v = view();
    v.build([]);
    v.update(crowd('chase'), frame(0));
    expect(drawn(v, 0)).toBe(5.35);
    v.update(crowd('chase', 'patrol', 'return'), frame(10));
    expect([0, 1, 2].map((i) => drawn(v, i))).toEqual([5.35, 1.85, 1.85]);
  });

  it('two chasers: 2 + 3.35 / √2 each; four: 2 + 3.35 / 2 each', () => {
    const v = view();
    v.build([]);
    v.update(crowd('chase', 'chase'), frame(0));
    expect(drawn(v, 0)).toBeCloseTo(4.3688077, 6);
    expect(drawn(v, 1)).toBeCloseTo(4.3688077, 6);
    v.build([]);
    v.update(crowd('chase', 'chase', 'chase', 'chase'), frame(0));
    for (const i of [0, 1, 2, 3]) expect(drawn(v, i)).toBeCloseTo(3.675, 9);
  });

  it('patrol eyes (under the line) neither count nor change', () => {
    const v = view();
    v.build([]);
    v.update(crowd('patrol', 'chase', 'patrol', 'chase', 'return'), frame(0));
    expect([0, 1, 2, 3, 4].map((i) => drawn(v, i))).toEqual([
      1.85,
      expect.closeTo(4.3688077, 6),
      1.85,
      expect.closeTo(4.3688077, 6),
      1.85,
    ]);
  });

  it('a crumbling mummy neither counts nor is normalised', () => {
    const v = view();
    warmed(v.group);
    v.build([]);
    v.update(crowd('chase', 'chase'), frame(900));
    v.died(1, 1000);
    const now = [mummy('chase', { index: 0 }), mummy('chase', { index: 1, alive: false })];
    v.update(now, frame(1150));
    expect(drawn(v, 0)).toBe(5.35);
    expect(drawn(v, 1)).toBeCloseTo(5.35 / 2, 6);
  });
});

describe('mummy crumble', () => {
  const m = look.mummy;

  it('squashes to 40%, sinks 0.25 m and puts the eyes out over 300 ms, then hides', () => {
    expect([m.crumbleMs, m.crumbleSquash, m.crumbleSink]).toEqual([300, 0.4, 0.25]);
    expect(crumbleAt(0)).toEqual({ squash: 1, sink: 0, eyes: 1, visible: true });
    const half = crumbleAt(150);
    expect(half.squash).toBeCloseTo(0.7, 9);
    expect(half.sink).toBeCloseTo(0.125, 9);
    expect(half.eyes).toBeCloseTo(0.5, 9);
    expect(crumbleAt(299.999).visible).toBe(true);
    expect(crumbleAt(300).visible).toBe(false);
  });

  it('the view runs it from the kill time on the level clock, so it pauses and replays', () => {
    const v = view();
    warmed(v.group);
    v.build([]);
    v.update([mummy('chase')], frame(900));
    v.died(0, 1000);
    const dead = [mummy('chase', { alive: false })];
    v.update(dead, frame(1000));
    expect(body(v.group).scale.y).toBe(1);
    expect(eyeMaterial(v.group).emissiveIntensity).toBeCloseTo(m.chaseGlow, 6);
    v.update(dead, frame(1150));
    const y = body(v.group).scale.y;
    expect(y).toBeCloseTo(0.7, 6);
    expect(body(v.group).position.y).toBeCloseTo(-0.125, 6);
    expect(eyeMaterial(v.group).emissiveIntensity).toBeCloseTo(m.chaseGlow / 2, 6);
    v.update(dead, frame(1150)); // a paused sim (hit-stop, dev pause) holds the frame
    expect(body(v.group).scale.y).toBe(y);
    v.update(dead, frame(1075)); // replayed: an earlier time draws the earlier pose
    expect(body(v.group).scale.y).toBeCloseTo(0.85, 6);
    v.update(dead, frame(1300));
    expect(slot(v.group).visible).toBe(false);
    expect(v.pose(0)?.visible).toBe(false);
  });

  it('a mummy reported dead with no kill time is hidden; a new level forgets kills', () => {
    const v = view();
    warmed(v.group);
    v.build([]);
    v.update([mummy('patrol', { alive: false })], frame(0));
    expect(slot(v.group).visible).toBe(false);
    v.died(0, 0);
    v.build([]);
    v.update([mummy('patrol')], frame(5000));
    expect(slot(v.group).visible).toBe(true);
    expect(body(v.group).scale.y).toBe(1);
  });
});

describe('mummies view: the model in the level', () => {
  it('holds the most mummies any level places, one character and one slot each', () => {
    const counts = LEVEL_CONFIGS.map((c) => c.mummies);
    expect(counts.every((n) => n <= MUMMY_CAPACITY)).toBe(true);
    expect(counts).toContain(MUMMY_CAPACITY);
    const slots = view().group.getObjectByName('mummies')?.children ?? [];
    expect(slots.map((s) => s.name)).toEqual(
      Array.from({ length: MUMMY_CAPACITY }, (_, i) => `mummy_${i}`),
    );
    const short = Array.from({ length: MUMMY_CAPACITY - 1 }, () => instantiateCharacter(gltf));
    expect(() => createMummiesView(short)).toThrow();
  });

  it('stands the 2.1 m model on the floor at the mummy’s position, inside the body capsule', () => {
    const v = view();
    v.build([]);
    v.update([mummy('patrol', { facing: 'south' })], frame(0));
    expect(slot(v.group).position.x).toBe(AT.x);
    expect(slot(v.group).position.z).toBe(AT.z);
    v.group.updateMatrixWorld(true);
    const b = new Box3().setFromObject(body(v.group), true);
    expect(b.min.y).toBeGreaterThan(-0.05);
    expect(b.max.y).toBeGreaterThan(2.0);
    expect(b.max.y).toBeLessThan(2.2);
    expect(b.max.x - b.min.x).toBeLessThan(2 * BODY_CAPSULE.radius);
  });

  it('casts shadows, with a CURSE_DARK rim (its own program key) at the preset roughness', () => {
    const v = view();
    v.build([]);
    v.update([mummy('patrol')], frame(0));
    let meshes = 0;
    body(v.group).traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      meshes++;
      expect(mesh.castShadow).toBe(true);
      const mat = mesh.material as MeshStandardMaterial;
      expect(mat.customProgramCacheKey()).toBe('mummy-rim');
      expect(mat.roughness).toBe(look.mummy.roughness);
    });
    expect(meshes).toBeGreaterThan(0);
    expect(slot(v.group).getObjectByName('mummy_blob')).toBeDefined();
  });

  it('two views own their materials (the parse is shared)', () => {
    const a = view();
    const b = view();
    expect(eyeMaterial(a.group)).not.toBe(eyeMaterial(b.group));
  });

  it('warms at creation: every mesh drawn once at zero scale, never culled', () => {
    const v = view({ truth: true });
    expect(slot(v.group).scale.x).toBe(0);
    expect(slot(v.group).visible).toBe(true);
    let meshes = 0;
    slot(v.group).traverse((o) => {
      if (!(o as Mesh).isMesh) return;
      meshes++;
      expect(o.frustumCulled).toBe(false);
      expect(o.visible).toBe(true);
    });
    expect(meshes).toBeGreaterThan(1);
    // Once drawn, an unused slot hides; a used one shows at full scale.
    v.build([]);
    v.update([], frame(0));
    warmed(v.group);
    expect(slot(v.group).visible).toBe(false);
    v.update([mummy('patrol')], frame(0));
    expect(slot(v.group).visible).toBe(true);
    expect(slot(v.group).scale.x).toBe(1);
  });

  it('draws nothing while the sim reports no mummies (mummiesOff)', () => {
    const v = view();
    warmed(v.group);
    v.build([]);
    v.update([mummy('patrol')], frame(0));
    v.update([], frame(0));
    expect(slot(v.group).visible).toBe(false);
    expect(v.anchors(0)).toBeNull();
  });

  it('reads the head and eyes off the skeleton, following the body', () => {
    const v = view();
    v.build([]);
    expect(v.anchors(0)).toBeNull(); // not drawn yet
    v.update([mummy('patrol', { facing: 'south' })], frame(0));
    const a = v.anchors(0);
    if (!a) throw new Error('no anchors');
    const { eyes, head } = a;
    expect(eyes.x).toBeCloseTo(AT.x, 1);
    expect(eyes.z).toBeGreaterThan(AT.z); // facing south (+z): the face is ahead
    expect(eyes.y).toBeGreaterThan(1.7);
    expect(head.y).toBeGreaterThan(eyes.y);
    expect(head.y).toBeLessThan(2.3);
    // Facing north, the face is on the other side.
    v.update([mummy('patrol', { facing: 'north' })], frame(10_000));
    v.update([mummy('patrol', { facing: 'north' })], frame(10_000 + look.mummy.turnMs));
    expect(v.anchors(0)?.eyes.z ?? NaN).toBeLessThan(AT.z);
    const moved = { x: AT.x + 2, z: AT.z };
    v.update([mummy('patrol', { facing: 'north' })], frame(10_500, moved));
    expect(v.anchors(0)?.head.x ?? NaN).toBeCloseTo(moved.x, 1);
    // Dead (crumbling, still drawn): no anchors, so no pop or marker.
    v.died(0, 10_500);
    v.update([mummy('patrol', { alive: false })], frame(10_600, moved));
    expect(v.anchors(0)).toBeNull();
    // Out of range, gone (mummiesOff) or torn down: none either.
    expect(v.anchors(1)).toBeNull();
    v.update([mummy('patrol')], frame(20_000));
    expect(v.anchors(0)).not.toBeNull();
    v.update([], frame(20_000));
    expect(v.anchors(0)).toBeNull();
    v.update([mummy('patrol')], frame(20_000));
    v.teardown();
    expect(v.anchors(0)).toBeNull();
  });

  it('the G overlay rings each live mummy with its contact circle (r 0.8 m), only when shown', () => {
    const v = view({ truth: true });
    v.build([]);
    const circle = () => v.group.getObjectByName('mummy_contact_0') as Mesh;
    v.update([mummy('patrol')], frame(0));
    expect(circle().visible).toBe(false);
    v.showTruth = true;
    v.update([mummy('patrol')], frame(0));
    expect(circle().visible).toBe(true);
    circle().updateWorldMatrix(true, false);
    const b = new Box3().setFromObject(circle());
    expect(b.max.x - b.min.x).toBeCloseTo(2 * 2 * BODY_CAPSULE.radius, 2);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(AT.x, 6);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(AT.z, 6);
    v.update([mummy('patrol', { alive: false })], frame(0));
    expect(circle().visible).toBe(false);
    v.update([], frame(0));
    expect(circle().visible).toBe(false);
  });

  it('two mummies that meet are drawn apart; the chaser near its line, the anchors on the body', () => {
    const v = view({ truth: true });
    v.build([]);
    v.showTruth = true;
    // A chaser and a returner walking north, 0.5 m apart: inside the 0.8 m contact.
    const sim: WorldXZ[] = [AT, { x: AT.x + 0.5, z: AT.z }];
    const both = [
      mummy('chase', { index: 0, facing: 'north' }),
      mummy('return', { index: 1, facing: 'north' }),
    ];
    v.update(both, { levelMs: 0, position: (i) => sim[i] ?? AT });
    // By slot (the GLB's own primitives are named `mummy_1`… too, so not by name).
    const holder = (i: number) =>
      (v.group.getObjectByName('mummies') as Group).children[i] as Group;
    const drawn = [0, 1].map((i) => {
      const { position } = holder(i);
      return { x: position.x, z: position.z };
    });
    const [c, r] = drawn as [WorldXZ, WorldXZ];
    const [simC, simR] = sim as [WorldXZ, WorldXZ];
    expect(Math.hypot(r.x - c.x, r.z - c.z)).toBeGreaterThan(
      Math.hypot(simR.x - simC.x, simR.z - simC.z) + 0.5,
    );
    expect(Math.hypot(c.x - simC.x, c.z - simC.z)).toBeLessThanOrEqual(0.3);
    // The returner yields east (away from the chaser), the whole 0.6 m.
    expect(r.x - simR.x).toBeCloseTo(0.6, 6);
    // Pops and markers ride the drawn body: facing north, the crown is over its centre.
    for (const [i, at] of drawn.entries()) {
      const a = v.anchors(i);
      if (!a) throw new Error(`no anchors for ${i}`);
      expect(a.head.x).toBeCloseTo(at.x, 1);
      expect(Math.abs(a.head.z - at.z)).toBeLessThan(0.3);
      expect(Math.abs(a.eyes.x - at.x)).toBeLessThan(0.15);
    }
    // The overlay keeps the sim position: what kills.
    const ring = v.group.getObjectByName('mummy_contact_1') as Mesh;
    expect(ring.position.x).toBeCloseTo(simR.x, 9);
    expect(ring.position.z).toBeCloseTo(simR.z, 9);
    // Apart again, both are back on their lines.
    const far: WorldXZ[] = [AT, { x: AT.x + 4, z: AT.z }];
    v.update(both, { levelMs: 1000, position: (i) => far[i] ?? AT });
    const holder1 = holder(1);
    expect(holder1.position.x).toBeCloseTo(AT.x + 4, 9);
    // A crumbling mummy makes nobody step aside.
    v.died(0, 2000);
    v.update([{ ...both[0], alive: false } as MummyNow, both[1] as MummyNow], {
      levelMs: 2000,
      position: (i) => sim[i] ?? AT,
    });
    expect(holder1.position.x).toBeCloseTo(simR.x, 9);
  });

  it('a full level adds no program key the empty view lacks', () => {
    const keys = (root: Object3D) => {
      const out = new Set<string>();
      root.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh || !o.visible) return;
        const mat = mesh.material as Material;
        out.add(
          [
            mat.type,
            mat.customProgramCacheKey(),
            (o as Mesh & { isSkinnedMesh?: boolean }).isSkinnedMesh,
          ].join('|'),
        );
      });
      return out;
    };
    const empty = view({ truth: true });
    empty.build([]);
    const before = keys(empty.group);
    const full = view({ truth: true });
    warmed(full.group);
    full.build([]);
    full.showTruth = true;
    full.update([mummy('chase')], frame(0));
    expect([...before]).toEqual(expect.arrayContaining([...keys(full.group)]));
  });
});
