/**
 * RESEARCH ONLY (branch `research/m4-three-heroes-cost`, never merged): the stand-ins for
 * John and Ellen, two more `characters/pip` instances dressed per `?heroMat=` feature, so
 * the bench can ask whether a different material set changes the programs count.
 *
 * - `recolor` (John): every slot's Base Color from another palette key (a uniform change).
 * - `slot` (Ellen): the hat band glows: emissive at `SLOT_EMISSIVE` on a skinned slot.
 * - `lamp` (Ellen): a rigid, unskinned emissive headlamp on the `head` bone, with the rim.
 * - `nmap` (John): UVs and a tangent-space normal map on every slot (the mummy's fidelity
 *   pass), on a cloned geometry.
 */
import { DataTexture, Mesh, MeshStandardMaterial, SphereGeometry, BufferAttribute } from 'three';
import type { Object3D, SkinnedMesh } from 'three';
import { addRim } from './hero';
import type { RimUniforms } from './hero';
import { color } from './palette';

export type StandInFeature = 'recolor' | 'slot' | 'lamp' | 'nmap';

/** Above the bloom threshold (only emissive at ≥ 2 blooms). */
const SLOT_EMISSIVE = 3;

const RECOLOR: Record<string, string> = {
  HERO_COAT: 'MOSS',
  HERO_COAT_DARK: 'MOSS_DARK',
  HERO_HAT: 'BARK',
  HERO_HAT_BAND: 'STEEL_DARK',
  HERO_LEATHER: 'EMBER_DARK',
  HERO_BOOT: 'SHADOW',
  HERO_GLOVE: 'BARK',
  HERO_HAIR: 'INK',
};

function meshesOf(root: Object3D): Mesh[] {
  const out: Mesh[] = [];
  root.traverse((o) => {
    // The character's skinned slots only (not the view's blob).
    if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as Mesh);
  });
  return out;
}

/** A 4×4 flat tangent-space normal map. */
function flatNormalMap(): DataTexture {
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) data.set([128, 128, 255, 255], i * 4);
  const t = new DataTexture(data, 4, 4);
  t.needsUpdate = true;
  return t;
}

/**
 * Dress a hero view's character (`root`, after `createHeroView` cloned its materials) for
 * the `features` that apply to `who`. `rim` is the view's own rim uniforms (the lamp's).
 */
export function dressStandIn(
  root: Object3D,
  who: 'john' | 'ellen',
  features: ReadonlySet<StandInFeature>,
  rim: RimUniforms | null,
): void {
  const meshes = meshesOf(root);
  if (who === 'john' && features.has('recolor')) {
    for (const m of meshes) {
      const mat = m.material as MeshStandardMaterial;
      const key = RECOLOR[mat.name];
      if (key) mat.color.copy(color(key as Parameters<typeof color>[0]));
    }
  }
  if (who === 'john' && features.has('nmap')) {
    const map = flatNormalMap();
    for (const m of meshes) {
      const geo = m.geometry.clone();
      const n = geo.getAttribute('position').count;
      geo.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2));
      m.geometry = geo;
      const mat = m.material as MeshStandardMaterial;
      mat.normalMap = map;
      mat.needsUpdate = true;
    }
  }
  if (who === 'ellen' && features.has('slot')) {
    for (const m of meshes) {
      const mat = m.material as MeshStandardMaterial;
      if (mat.name !== 'HERO_HAT_BAND') continue;
      mat.emissive.copy(color('CREAM'));
      mat.emissiveIntensity = SLOT_EMISSIVE;
    }
  }
  if (who === 'ellen' && features.has('lamp')) {
    const head = root.getObjectByName('head');
    if (!head) throw new Error('stand-in: no head bone');
    const mat = new MeshStandardMaterial({
      name: 'HEADLAMP',
      color: color('CREAM'),
      emissive: color('CREAM'),
      emissiveIntensity: SLOT_EMISSIVE,
    });
    if (rim) addRim(mat, rim);
    const lamp = new Mesh(new SphereGeometry(0.06, 12, 8), mat);
    lamp.name = 'headlamp';
    lamp.castShadow = true;
    lamp.position.set(0, 0.12, 0.12);
    head.add(lamp);
  }
}
