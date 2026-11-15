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
