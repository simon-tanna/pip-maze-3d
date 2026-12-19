import { Box3, Quaternion, Vector3 } from 'three';
import type { AnimationClip, Bone, Material, Mesh, Object3D, SkinnedMesh } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { HERO_MODEL } from '@render/hero';
import palette from '@render/palette.json';
import { parseModel } from './support/glb';

/** The character contract (3d-slice ticket 06, m1 ticket 10) on the committed Pip GLB. */
let gltf: GLTF;
beforeAll(async () => {
  gltf = await parseModel(HERO_MODEL);
});

const all = <T extends Object3D>(root: Object3D, pick: (o: Object3D) => boolean) => {
  const found: T[] = [];
  root.traverse((o) => {
    if (pick(o)) found.push(o as T);
  });
  return found;
};

describe('Pip GLB', () => {
  it('has one skeleton of 12–16 snake_case bones with _L/_R sides', () => {
    const skinned = all<SkinnedMesh>(gltf.scene, (o) => (o as SkinnedMesh).isSkinnedMesh);
    expect(skinned.length).toBeGreaterThan(0);
    const skeletons = new Set(skinned.map((m) => m.skeleton.bones.map((b) => b.name).join()));
    expect(skeletons.size).toBe(1);
    const bones = all<Bone>(gltf.scene, (o) => (o as Bone).isBone).map((b) => b.name);
    expect(bones.length).toBeGreaterThanOrEqual(12);
    expect(bones.length).toBeLessThanOrEqual(16);
    for (const name of bones) expect(name).toMatch(/^[a-z]+(_[a-z]+)*(_[LR])?$/);
    expect(bones.filter((b) => b.endsWith('_L')).length).toBe(
      bones.filter((b) => b.endsWith('_R')).length,
    );
  });

  it('skins with at most 4 influences per vertex (three reads JOINTS_0 only)', () => {
    for (const m of all<SkinnedMesh>(gltf.scene, (o) => (o as SkinnedMesh).isSkinnedMesh)) {
      expect(m.geometry.getAttribute('skinIndex').itemSize).toBe(4);
    }
  });

  it('has exactly the clips idle, walk and win, each starting at t = 0', () => {
    expect(gltf.animations.map((c) => c.name).sort()).toEqual(['idle', 'walk', 'win']);
    for (const clip of gltf.animations) {
      const first = Math.min(...clip.tracks.map((t) => t.times[0] ?? Infinity));
      expect(first, clip.name).toBeCloseTo(0, 6);
    }
  });

  // M3 ticket 14: both arms up in a V and a hop, looping in about 900 ms. Frame 0 is the
  // arms-up pose with the feet down, because reduced motion holds that frame.
  describe('win clip', () => {
    const FPS = 24; // lib/character.py's FPS, Pip's clips' frame rate
    const win = (): AnimationClip => {
      const clip = gltf.animations.find((c) => c.name === 'win');
      if (!clip) throw new Error('no win clip');
      return clip;
    };
    const track = (bone: string, prop: 'position' | 'quaternion') => {
      const t = win().tracks.find((k) => k.name === `${bone}.${prop}`);
      if (!t) throw new Error(`win has no ${bone}.${prop} track`);
      return t;
    };
    const restBone = (name: string): Bone => {
      const b = gltf.scene.getObjectByName(name);
      if (!b) throw new Error(`no bone ${name}`);
      return b as Bone;
    };
    const quatAt = (bone: string, i: number) => {
      const v = track(bone, 'quaternion').values;
      return new Quaternion(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3]);
    };

    it('loops in about 900 ms, a whole number of frames', () => {
      const frames = win().duration * FPS;
      expect(frames).toBeCloseTo(Math.round(frames), 4);
      expect(win().duration).toBeGreaterThan(0.85);
      expect(win().duration).toBeLessThan(0.95);
    });

    it('holds both arms up at frame 0, about 1.9 rad from the A-pose', () => {
      for (const arm of ['arm_L', 'arm_R']) {
        const angle = quatAt(arm, 0).angleTo(restBone(arm).quaternion);
        expect(angle, arm).toBeGreaterThan(1.7);
        expect(angle, arm).toBeLessThan(2.1);
        // Up, not down: the hand ends above the shoulder.
        const down = new Vector3(0, -1, 0).applyQuaternion(quatAt(arm, 0));
        expect(down.y, arm).toBeGreaterThan(0);
      }
    });

    it('has the feet down at frame 0 and hops about 0.12 m', () => {
      const pos = track('root', 'position').values;
      const restY = restBone('root').position.y;
      expect(pos[1]).toBeCloseTo(restY, 4);
      const peak = Math.max(...Array.from(pos).filter((_, i) => i % 3 === 1)) - restY;
      expect(peak).toBeGreaterThan(0.09);
      expect(peak).toBeLessThan(0.15);
    });
  });

  it('names every material slot after a HERO_* palette key', () => {
    const names = new Set<string>();
    for (const m of all<Mesh>(gltf.scene, (o) => (o as Mesh).isMesh)) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats as Material[]) names.add(mat.name);
    }
    expect(names.size).toBeGreaterThan(0);
    for (const name of names) {
      expect(name).toMatch(/^HERO_/);
      expect(Object.keys(palette.P)).toContain(name);
    }
  });

  // Frozen by ticket 11 for ticket 15: renaming a bone or a slot breaks this on purpose.
  it('keeps the frozen bone layout (parent of each bone)', () => {
    const parents = Object.fromEntries(
      all<Bone>(gltf.scene, (o) => (o as Bone).isBone).map((b) => [
        b.name,
        (b.parent as Bone | null)?.isBone ? b.parent?.name : null,
      ]),
    );
    expect(parents).toEqual({
      root: null,
      hips: 'root',
      spine: 'hips',
      head: 'spine',
      hat: 'head',
      arm_L: 'spine',
      hand_L: 'arm_L',
      arm_R: 'spine',
      hand_R: 'arm_R',
      leg_L: 'root',
      foot_L: 'leg_L',
      leg_R: 'root',
      foot_R: 'leg_R',
    });
  });

  it('keeps the frozen material slot names', () => {
    const names = new Set<string>();
    for (const m of all<Mesh>(gltf.scene, (o) => (o as Mesh).isMesh)) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats as Material[]) names.add(mat.name);
    }
    expect([...names].sort()).toEqual([
      'HERO_BOOT',
      'HERO_COAT',
      'HERO_COAT_DARK',
      'HERO_EYE',
      'HERO_GLOVE',
      'HERO_HAIR',
      'HERO_HAT',
      'HERO_HAT_BAND',
      'HERO_LEATHER',
      'HERO_PUPIL',
      'HERO_SCAR',
      'HERO_SKIN',
    ]);
  });

  it('stands about 1.5 m tall on its origin, inside a 1.2 m footprint, facing +z', () => {
    gltf.scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(gltf.scene, true);
    const size = box.getSize(new Vector3());
    expect(size.y).toBeGreaterThan(1.4);
    expect(size.y).toBeLessThan(1.6);
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(size.x).toBeLessThanOrEqual(1.2);
    expect(size.z).toBeLessThanOrEqual(1.2);
    expect(Math.abs((box.min.x + box.max.x) / 2)).toBeLessThan(0.05);
    // The face is on the front: the scar sits on +z (south, toward the camera).
    const scar = all<Mesh>(gltf.scene, (o) => (o as Mesh).isMesh).find(
      (m) => (m.material as Material).name === 'HERO_SCAR',
    );
    expect(scar).toBeDefined();
    scar?.geometry.computeBoundingBox();
    expect(scar?.geometry.boundingBox?.min.z).toBeGreaterThan(0.1);
  });
});
