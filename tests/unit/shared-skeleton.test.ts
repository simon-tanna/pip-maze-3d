import { AnimationMixer } from 'three';
import type { Object3D, SkinnedMesh } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { instantiateCharacter } from '@assets/models';
import { HERO_MODEL } from '@render/hero';
import { MUMMY_MODEL } from '@render/mummies';
import { parseModel } from './support/glb';

const skinnedIn = (root: Object3D) => {
  const found: SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) found.push(o as SkinnedMesh);
  });
  return found;
};

/** Every mesh's bone matrices after `skeleton.update()`, as plain arrays. */
const boneMatricesOf = (root: Object3D) => {
  root.updateMatrixWorld(true);
  return skinnedIn(root).map((mesh) => {
    mesh.skeleton.update();
    const { boneMatrices } = mesh.skeleton;
    if (!boneMatrices) throw new Error(`${mesh.name} has no bone matrices`);
    return Array.from(boneMatrices);
  });
};

/** Steps a fresh mixer on `root` through `seconds` of the named clip. */
const pose = (root: Object3D, gltf: GLTF, clip: string, seconds: number) => {
  const found = gltf.animations.find((c) => c.name === clip);
  if (!found) throw new Error(`no clip ${clip}`);
  const mixer = new AnimationMixer(root);
  mixer.clipAction(found).play();
  mixer.update(seconds);
};

describe.each([
  ['Pip', HERO_MODEL],
  ['the mummy', MUMMY_MODEL],
])('%s, one skeleton per instance', (_label, model) => {
  let gltf: GLTF;
  beforeAll(async () => {
    gltf = await parseModel(model, { skipTextures: true });
  });

  it('binds every skinned mesh of an instance to one Skeleton', () => {
    const meshes = skinnedIn(instantiateCharacter(gltf).root);
    expect(meshes.length).toBeGreaterThan(1);
    expect(new Set(meshes.map((m) => m.skeleton)).size).toBe(1);
  });

  it('keeps each mesh’s own bone inverses and bind matrix', () => {
    const unshared = skinnedIn(cloneSkinned(gltf.scene));
    const shared = skinnedIn(instantiateCharacter(gltf).root);
    expect(shared.map((m) => m.name)).toEqual(unshared.map((m) => m.name));
    shared.forEach((mesh, i) => {
      const original = unshared[i];
      if (!original) throw new Error(`no unshared mesh ${i}`);
      expect(mesh.skeleton.boneInverses.map((m) => m.toArray())).toEqual(
        original.skeleton.boneInverses.map((m) => m.toArray()),
      );
      expect(mesh.bindMatrix.toArray()).toEqual(original.bindMatrix.toArray());
      expect(mesh.bindMatrixInverse.toArray()).toEqual(original.bindMatrixInverse.toArray());
    });
  });

  it('gives the unshared clone’s bone matrices, in the bind pose and after a mixer step', () => {
    const unshared = cloneSkinned(gltf.scene);
    const shared = instantiateCharacter(gltf).root;
    expect(boneMatricesOf(shared)).toEqual(boneMatricesOf(unshared));

    pose(unshared, gltf, 'walk', 0.37);
    pose(shared, gltf, 'walk', 0.37);
    const after = boneMatricesOf(shared);
    expect(after).toEqual(boneMatricesOf(unshared));
    expect(after).not.toEqual(boneMatricesOf(instantiateCharacter(gltf).root));
  });

  it('keeps two instances independent', () => {
    const a = instantiateCharacter(gltf).root;
    const b = instantiateCharacter(gltf).root;
    expect(skinnedIn(a)[0]?.skeleton).not.toBe(skinnedIn(b)[0]?.skeleton);
    expect(skinnedIn(a)[0]?.skeleton).toBeDefined();
    const before = boneMatricesOf(b);
    pose(a, gltf, 'walk', 0.37);
    boneMatricesOf(a);
    expect(boneMatricesOf(b)).toEqual(before);
    expect(boneMatricesOf(a)).not.toEqual(before);
  });
});
