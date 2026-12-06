import { Box3, Vector3 } from 'three';
import type { Bone, Material, Mesh, Object3D, SkinnedMesh } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import palette from '@render/palette.json';
import { parseModel } from './support/glb';

/** The character contract (m2 ticket 16, map tickets 04 and 10) on the committed mummy GLB. */
const MUMMY_MODEL = 'characters/mummy';

let gltf: GLTF;
beforeAll(async () => {
  gltf = await parseModel(MUMMY_MODEL);
  gltf.scene.updateMatrixWorld(true);
});

const all = <T extends Object3D>(root: Object3D, pick: (o: Object3D) => boolean) => {
  const found: T[] = [];
  root.traverse((o) => {
    if (pick(o)) found.push(o as T);
  });
  return found;
};

const slotNames = () => {
  const names = new Set<string>();
  for (const m of all<Mesh>(gltf.scene, (o) => (o as Mesh).isMesh)) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats as Material[]) names.add(mat.name);
  }
  return names;
};

/** World-space bounds of the vertices in one material's slot. */
const slotBounds = (name: string) => {
  const box = new Box3();
  for (const m of all<Mesh>(gltf.scene, (o) => (o as Mesh).isMesh)) {
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const pos = m.geometry.getAttribute('position');
    const groups = m.geometry.groups.length
      ? m.geometry.groups
      : [{ start: 0, count: m.geometry.index?.count ?? pos.count, materialIndex: 0 }];
    const index = m.geometry.getIndex();
    for (const g of groups) {
      if ((mats[g.materialIndex ?? 0] as Material).name !== name) continue;
      for (let k = g.start; k < g.start + g.count; k++) {
        const i = index ? index.getX(k) : k;
        box.expandByPoint(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
      }
    }
  }
  return box;
};

describe('mummy GLB', () => {
  it('has one skeleton of the 17 snake_case bones, in the settled layout', () => {
    const skinned = all<SkinnedMesh>(gltf.scene, (o) => (o as SkinnedMesh).isSkinnedMesh);
    expect(skinned.length).toBeGreaterThan(0);
    const skeletons = new Set(skinned.map((m) => m.skeleton.bones.map((b) => b.name).join()));
    expect(skeletons.size).toBe(1);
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
      chest: 'spine',
      head: 'chest',
      arm_L: 'chest',
      forearm_L: 'arm_L',
      hand_L: 'forearm_L',
      arm_R: 'chest',
      forearm_R: 'arm_R',
      hand_R: 'forearm_R',
      leg_L: 'root',
      shin_L: 'leg_L',
      foot_L: 'shin_L',
      leg_R: 'root',
      shin_R: 'leg_R',
      foot_R: 'shin_R',
    });
  });

  it('skins rigidly: one bone per vertex', () => {
    for (const m of all<SkinnedMesh>(gltf.scene, (o) => (o as SkinnedMesh).isSkinnedMesh)) {
      const w = m.geometry.getAttribute('skinWeight');
      expect(w.itemSize).toBe(4);
      for (let i = 0; i < w.count; i++)
        expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 3);
      for (let i = 0; i < w.count; i++)
        expect(Math.max(w.getX(i), w.getY(i), w.getZ(i), w.getW(i))).toBeCloseTo(1, 3);
    }
  });

  it('has exactly the clips idle, walk, chase, alert and search, each from t = 0', () => {
    expect(gltf.animations.map((c) => c.name).sort()).toEqual([
      'alert',
      'chase',
      'idle',
      'search',
      'walk',
    ]);
    for (const clip of gltf.animations) {
      const first = Math.min(...clip.tracks.map((t) => t.times[0] ?? Infinity));
      expect(first, clip.name).toBeCloseTo(0, 6);
    }
  });

  it('authors alert to exactly 350 ms and search to the 1.2 s search beat', () => {
    const clip = (name: string) => gltf.animations.find((c) => c.name === name);
    expect(clip('alert')?.duration).toBeCloseTo(0.35, 4);
    expect(clip('search')?.duration).toBeCloseTo(1.2, 4);
  });

  it('names its slots after exactly the settled palette keys', () => {
    const names = slotNames();
    expect([...names].sort()).toEqual([
      'BONE',
      'CURSE',
      'CURSE_DARK',
      'INK',
      'LINEN',
      'LINEN_DARK',
    ]);
    for (const name of names) expect(Object.keys(palette.P)).toContain(name);
  });

  it('stands 2.0–2.2 m tall on its origin, within 0.8 m across the body', () => {
    const box = new Box3().setFromObject(gltf.scene, true);
    const size = box.getSize(new Vector3());
    expect(size.y).toBeGreaterThanOrEqual(2.0);
    expect(size.y).toBeLessThanOrEqual(2.2);
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(size.x).toBeLessThanOrEqual(0.8);
    expect(Math.abs((box.min.x + box.max.x) / 2)).toBeLessThan(0.05);
  });

  it('faces +z: the eyes are on the front, high up, and the claws reach 0.54 m ahead', () => {
    const eyes = slotBounds('CURSE');
    expect(eyes.isEmpty()).toBe(false);
    expect(eyes.min.z).toBeGreaterThan(0.1);
    expect(eyes.min.y).toBeGreaterThan(1.7);
    const claws = slotBounds('BONE');
    expect(claws.max.z).toBeGreaterThan(0.5);
    expect(claws.max.z).toBeLessThan(0.58);
  });
});
