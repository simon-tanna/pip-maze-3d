import {
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { MeshStandardMaterial } from 'three';
import { CURTAIN_VARIANTS, SPAN_VARIANTS } from '@core/decor';
import type { CurtainPlacement, SpanPlacement } from '@core/decor';
import { MAP_COLS, MAP_ROWS } from '@core/generator';
import { TILE_SIZE, tileToWorld } from '@core/grid';
import type { WorldXZ } from '@core/grid';
import type { Gltf } from '@assets/models';
import { WALL_HEIGHT } from './chamber-kit';
import { look } from './look';
import { FADE_ATTRIBUTE, addVineShader } from './vine-material';
import type { VineUniforms } from './vine-material';

/**
 * The vines view (ticket 19): liana spans across corridors and curtains on south faces.
 * Purely visual.
 *
 * Contract of `public/models/vines.glb` (`blender/scripts/build_vines.py`, checked by
 * `tests/unit/vines-glb.test.ts`): one single-material mesh per variant and part, named by
 * `spanNode` and `curtainNode`. Bark is `BARK`, leaves `MOSS_LIGHT`, drips and inner
 * tendrils `MOSS`.
 *
 * A span's origin is the corridor centre at cap height, with the gap from x = −1 to +1
 * along local x. Inside the gap nothing hangs below `SPAN_MIN_Y`; on the caps (|x| ≥ 1)
 * everything rests on the cap top; it reaches `SPAN_ANCHOR_REACH` along x and
 * `SPAN_HALF_DEPTH` either side in z. A curtain hangs from a south face's cap edge (ticket
 * 18's vine frame): its origin is the top of that edge, it hangs at most `CURTAIN_LENGTH`
 * down, at most `CURTAIN_WIDTH` wide, between z = 0 and `CURTAIN_REACH`, and in front of
 * the cap lip beside it.
 */
export const VINES_MODEL = 'vines';

export type SpanPart = 'bark' | 'leaf' | 'drip';
export type CurtainPart = 'leaf' | 'drip';
export const SPAN_PARTS: readonly SpanPart[] = ['bark', 'leaf', 'drip'];
export const CURTAIN_PARTS: readonly CurtainPart[] = ['leaf', 'drip'];
export const spanNode = (variant: number, part: SpanPart) => `vine_span_${variant}_${part}`;
export const curtainNode = (variant: number, part: CurtainPart) =>
  `vine_curtain_${variant}_${part}`;

/** Mirrors build_vines.py. Span frame: origin at the corridor centre at cap height, gap along local x. */
export const SPAN_GAP_HALF = 1;
export const SPAN_ANCHOR_REACH = 1.3;
export const SPAN_MIN_Y = -0.6; // 1.6 m above the floor (WALL_HEIGHT 2.2)
export const SPAN_HALF_DEPTH = 0.35;
/** Curtain frame: ticket 18's vine frame: origin at the top of the south face's edge, hanging in -y. */
export const CURTAIN_LENGTH = 1.8;
export const CURTAIN_WIDTH = 1.1;
export const CURTAIN_REACH = 0.16;

const CAPACITY = MAP_COLS * MAP_ROWS;

export interface VinesView {
  readonly group: Group;
  /** Lay out a plan. Reuses every mesh; recomputes each bounding sphere; snaps the fades. */
  build(spans: readonly SpanPlacement[], curtains: readonly CurtainPlacement[]): void;
  /** Per frame: sway time, fades toward Pip, live look values (re-lays matrices when a layout key changes). */
  update(frame: { timeMs: number; hero: WorldXZ }): void;
  motion(): { swayAmp: number };
  /** Each span's fade, in plan order. */
  fades(): readonly number[];
}

type DecorLook = typeof look.decor;
/** Every key `spanMatrix` and `curtainMatrix` read; add new ones here. */
const LAYOUT_KEYS: readonly (keyof DecorLook)[] = [
  'curtainLength',
  'curtainJitter',
  'spanScaleJitter',
];

const Y = new Vector3(0, 1, 0);
const q = new Quaternion();
const pos = new Vector3();
const scale = new Vector3();

/** World matrix for one span (reads `look.decor`; the view re-lays on a change). */
export function spanMatrix(s: SpanPlacement, out: Matrix4): Matrix4 {
  const { x, z } = tileToWorld(s.col, s.row);
  pos.set(x, WALL_HEIGHT, z);
  // 'ns' turns local +x (the gap) onto world z; a mirror is a half turn (spans are symmetric in z).
  q.setFromAxisAngle(Y, (s.axis === 'ns' ? Math.PI / 2 : 0) + (s.mirror ? Math.PI : 0));
  const k = 1 - look.decor.spanScaleJitter * s.jitter;
  scale.set(1, k, k); // the gap's width stays cap to cap
  return out.compose(pos, q, scale);
}

/** World matrix for one curtain (reads `look.decor`; the view re-lays on a change). */
export function curtainMatrix(c: CurtainPlacement, out: Matrix4): Matrix4 {
  const D = look.decor;
  const { x, z } = tileToWorld(c.col, c.row);
  const along = (c.shift - 0.5) * 2 * Math.max(0, (TILE_SIZE - CURTAIN_WIDTH) / 2);
  pos.set(x + along, WALL_HEIGHT, z - TILE_SIZE / 2);
  // `mirror` is ignored: a half turn would hang the curtain behind the south face, and the
  // single-sided materials can't take a per-instance winding flip (a negative scale).
  q.identity();
  const length = Math.min(D.curtainLength * (1 - D.curtainJitter * c.jitter), WALL_HEIGHT);
  scale.set(1, length / CURTAIN_LENGTH, 1);
  return out.compose(pos, q, scale);
}

/** One variant's part meshes, sharing one fade attribute and one slot order. */
interface Variant {
  meshes: InstancedMesh[];
  fade: InstancedBufferAttribute;
  count: number;
}

interface Placed<P> {
  p: P;
  variant: Variant;
  slot: number;
}

/**
 * Instances the spans and curtains from per-view clones of the kit's geometries and
 * materials, all patched with this view's one `VineUniforms`, so the kit is never mutated
 * and two views share nothing. Every patched material shares one program ('vine'). Spans and
 * curtains cast no shadows, so the shadow depth material stays unpatched.
 */
export function createVinesView(kit: Gltf, opts: { reducedMotion: () => boolean }): VinesView {
  const group = new Group();
  group.name = 'vines';
  const uniforms: VineUniforms = {
    swayTime: { value: 0 },
    swayAmp: { value: 0 },
    swayHz: { value: look.decor.swayHz },
    swayDepth: { value: look.decor.swayDepth },
  };
  const variant = (names: string[]): Variant => {
    const fade = new InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
    const meshes = names.map((name) => {
      const node = kit.getNode(name);
      const geometry = node.geometry.clone();
      geometry.setAttribute(FADE_ATTRIBUTE, fade);
      const material = node.material.clone() as MeshStandardMaterial;
      addVineShader(material, uniforms);
      const mesh = new InstancedMesh(geometry, material, CAPACITY);
      mesh.name = name;
      mesh.count = 0;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    });
    return { meshes, fade, count: 0 };
  };
  const ids = (n: number) => Array.from({ length: n }, (_, i) => i);
  const spanVariants = ids(SPAN_VARIANTS).map((v) =>
    variant(SPAN_PARTS.map((p) => spanNode(v, p))),
  );
  const curtainVariants = ids(CURTAIN_VARIANTS).map((v) =>
    variant(CURTAIN_PARTS.map((p) => curtainNode(v, p))),
  );
  // The patched shader discards at fade 0, so curtains (which never fade) sit at 1.
  for (const c of curtainVariants) c.fade.array.fill(1);

  const m = new Matrix4();
  /** The current plan, each placement with its variant and slot (every part shares the slot). */
  let spans: Placed<SpanPlacement>[] = [];
  let curtains: Placed<CurtainPlacement>[] = [];
  /** Each span's fade, in plan order (mirrored into its variant's attribute). */
  let fades: number[] = [];
  let snap = true;
  let lastMs = 0;
  let lastHero: WorldXZ | null = null;
  /** The look values of the last layout. */
  const laidOut = { ...look.decor };

  const place = <P extends { variant: number }>(plan: readonly P[], variants: Variant[]) =>
    plan.map((p) => {
      const variant = variants[p.variant];
      if (!variant) throw new Error(`no vine variant ${p.variant}`);
      if (variant.count >= CAPACITY) throw new Error(`vines: plan exceeds ${CAPACITY}`);
      return { p, variant, slot: variant.count++ };
    });
  const setFade = ({ variant, slot }: Placed<SpanPlacement>, f: number) => {
    variant.fade.array[slot] = f;
    variant.fade.needsUpdate = true;
  };
  const layOut = () => {
    Object.assign(laidOut, look.decor);
    for (const { p, variant, slot } of spans) {
      spanMatrix(p, m);
      for (const mesh of variant.meshes) mesh.setMatrixAt(slot, m);
    }
    for (const { p, variant, slot } of curtains) {
      curtainMatrix(p, m);
      for (const mesh of variant.meshes) mesh.setMatrixAt(slot, m);
    }
    for (const v of [...spanVariants, ...curtainVariants]) {
      for (const mesh of v.meshes) {
        mesh.count = v.count;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    }
  };
  const layoutChanged = () => LAYOUT_KEYS.some((k) => look.decor[k] !== laidOut[k]);

  return {
    group,
    build(nextSpans, nextCurtains) {
      for (const v of [...spanVariants, ...curtainVariants]) v.count = 0;
      spans = place(nextSpans, spanVariants);
      curtains = place(nextCurtains, curtainVariants);
      fades = spans.map(() => 1);
      for (const placed of spans) setFade(placed, 1); // the first update snaps each to its target
      snap = true;
      layOut();
    },
    update({ timeMs, hero }) {
      const D = look.decor;
      if (layoutChanged()) layOut();
      const jumped =
        lastHero !== null && Math.hypot(hero.x - lastHero.x, hero.z - lastHero.z) > TILE_SIZE;
      // Sim time standing still or going back moves nothing; a snap jumps to the target.
      const step =
        snap || jumped || D.spanFadeMs <= 0
          ? Infinity
          : Math.max(0, timeMs - lastMs) / D.spanFadeMs;
      lastMs = timeMs;
      lastHero = { x: hero.x, z: hero.z };
      snap = false;
      fades = spans.map((placed, i) => {
        const { x, z } = tileToWorld(placed.p.col, placed.p.row);
        const target = Math.hypot(hero.x - x, hero.z - z) <= D.spanFadeRadius ? 0 : 1;
        const from = fades[i] ?? 1;
        const next = from < target ? Math.min(target, from + step) : Math.max(target, from - step);
        if (next !== from) setFade(placed, next);
        return next;
      });
      uniforms.swayTime.value = timeMs / 1000;
      uniforms.swayAmp.value = opts.reducedMotion() ? 0 : D.swayAmp;
      uniforms.swayHz.value = D.swayHz;
      uniforms.swayDepth.value = D.swayDepth;
    },
    motion: () => ({ swayAmp: uniforms.swayAmp.value }),
    fades: () => fades,
  };
}
