import type { AnimationClip, BufferGeometry, Material, Mesh, Object3D, SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();

function parse(name: string): Promise<GLTF> {
  let pending = cache.get(name);
  if (!pending) {
    pending = loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
    cache.set(name, pending);
  }
  return pending;
}

/**
 * Load a Blender-exported model from public/models/<name>.glb (e.g. "hazards/flame").
 * Each call returns a fresh clone; the parsed glTF is cached per name. Shadow flags are
 * left as exported: each view sets its own.
 * Skinned models go through `loadCharacter` instead.
 */
export async function loadModel(name: string): Promise<Object3D> {
  return (await parse(name)).scene.clone(true);
}

/** A rigged character instance: its own skeleton, and the clips every instance shares. */
export interface Character {
  /**
   * A `SkeletonUtils.clone` whose skinned meshes all bind to one `Skeleton` over its own
   * bones (each mesh keeps its own `bindMatrix`).
   */
  root: Object3D;
  /** Shared and immutable; give each instance its own `AnimationMixer(root)`. */
  clips: readonly AnimationClip[];
}

/**
 * Rebind every skinned mesh under `root` to the first one's `Skeleton`. GLTFLoader gives
 * each skinned mesh its own `Skeleton`, and so does `SkeletonUtils.clone`, so a character
 * of n meshes would upload n identical bone textures a frame. The meshes share one skin,
 * so one skeleton draws them all the same. Throws if a mesh's bones or bone inverses
 * differ from the first's, which sharing would silently break.
 */
function shareSkeleton(root: Object3D, name: string): void {
  const meshes: SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh);
  });
  const [first, ...rest] = meshes;
  if (!first) return;
  const shared = first.skeleton;
  for (const mesh of rest) {
    const own = mesh.skeleton;
    const same =
      own.bones.length === shared.bones.length &&
      own.bones.every((bone, i) => bone === shared.bones[i]) &&
      own.boneInverses.every((m, i) => shared.boneInverses[i]?.equals(m) === true);
    if (!same) {
      throw new Error(`${name}: skinned mesh "${mesh.name}" has a different skin`);
    }
    // Not `bind()`: that would recompute bindMatrixInverse; the mesh keeps its own.
    mesh.skeleton = shared;
  }
}

/**
 * One character instance from a parsed glTF (`loadCharacter` without the fetch). `name`
 * labels the errors.
 */
export function instantiateCharacter(gltf: GLTF, name = 'character'): Character {
  const root = cloneSkinned(gltf.scene);
  shareSkeleton(root, `${name}.glb`);
  return { root, clips: gltf.animations };
}

/**
 * Load a rigged character from public/models/<name>.glb (e.g. "characters/pip"). The parse
 * is cached per name; each call returns a fresh instance. `Object3D.clone` would leave a
 * clone's skinned meshes bound to the cached original's bones, so this uses
 * `SkeletonUtils.clone`, then binds every skinned mesh to one shared `Skeleton`. Shadow
 * flags are left as exported: the view sets its own.
 */
export async function loadCharacter(name: string): Promise<Character> {
  return instantiateCharacter(await parse(name), name);
}

/** One node's mesh data, shared (not cloned): build InstancedMeshes from it. */
export interface GltfNode {
  geometry: BufferGeometry;
  material: Material;
}

export interface Gltf {
  /** The named node's geometry and material. Throws if the node is missing or not one mesh. */
  getNode(name: string): GltfNode;
}

/**
 * A parsed glTF as a kit of named nodes (`loadGltf` without the fetch). `name` labels the
 * errors. Every caller shares the scene's geometries and materials.
 */
export function gltfKit(gltf: GLTF, name: string): Gltf {
  const root = gltf.scene;
  return {
    getNode(node) {
      const found = root.getObjectByName(node);
      if (!found) throw new Error(`${name}.glb has no node "${node}"`);
      const meshes: Mesh[] = [];
      found.traverse((o) => {
        if ((o as Mesh).isMesh) meshes.push(o as Mesh);
      });
      const [mesh] = meshes;
      if (!mesh || meshes.length > 1 || Array.isArray(mesh.material)) {
        throw new Error(`${name}.glb node "${node}" must be exactly one single-material mesh`);
      }
      return { geometry: mesh.geometry, material: mesh.material as Material };
    },
  };
}

/**
 * Load public/models/<name>.glb as a kit of named nodes, for instancing. The parse is
 * cached per name, and every caller shares the same geometries and materials, so don't
 * dispose them per level.
 */
export async function loadGltf(name: string): Promise<Gltf> {
  return gltfKit(await parse(name), name);
}
