/**
 * The spike asset's contract (M2 ticket 13): one GLB, `hazards/spikes.glb`, built by
 * `blender/scripts/build_spikes.py`, with these node names. Each node is modelled in place
 * in a tile's local frame (node transforms are identity), so a view instances its geometry
 * directly. Sizes are the spike look preset's (`look/spike.ts`, map ticket 07), checked by
 * `tests/unit/spikes-glb.test.ts`.
 *
 * - `floor_plate`: a `STEEL_DARK` plate `plateSize` square and `SPIKE_PLATE_TOP` thick,
 *   centred, base on the floor, with a raised frame `frameWidth` wide standing
 *   `frameHeight` above the plate round its edge.
 * - `floor_cone`: one `STEEL_LIGHT` cone (metalness 0.35, roughness 0.35), base radius
 *   `floorConeRadius` centred on the origin at y 0, tip `floorHeight` up. The view draws
 *   a `floorGrid` × `floorGrid` grid of them, rising through the plate.
 * - `wall_frame` (ticket 14): a `STEEL_DARK` slot frame on the tile's **north** wall face
 *   (z = −`TILE_SIZE`/2, the face plane), looking south: a rim `WALL_FRAME_RIM` wide whose
 *   front stands `WALL_FRAME_PROUD` (1 cm) proud of the face, round a slot plate whose
 *   front stands `WALL_SLOT_PROUD` proud, both set `WALL_FRAME_DEPTH` into the wall. Its
 *   outer rectangle is `wallFrameRect(preset)`: well below `LIP_BOTTOM`, so the chamber
 *   kit's contract is unchanged. The view rotates it onto the other three faces.
 * - `wall_cone`: one `STEEL_LIGHT` cone (metalness 0.35, roughness 0.35), base radius
 *   `wallConeRadius` centred on the origin, pointing south (+z), tip `wallReach` out. The
 *   view draws `wallPerSide` of them out of each of a wall spike's two slots.
 */
import { TILE_SIZE } from '@core/grid';

export const SPIKE_MODEL = 'hazards/spikes';

export const SPIKE_NODES = ['floor_plate', 'floor_cone', 'wall_frame', 'wall_cone'] as const;

export type SpikeNode = (typeof SPIKE_NODES)[number];

/** The floor plate's thickness, m: the cones' tips are measured from its top. */
export const SPIKE_PLATE_TOP = 0.04;

/** The GLB's own sizes (the preset at build time): the view scales by look ÷ these. */
export const SPIKE_KIT_SIZES = {
  plateSize: 1.76,
  frameWidth: 0.07,
  frameHeight: 0.07,
  floorConeRadius: 0.115,
  floorHeight: 1.25,
  wallLow: 0.35,
  wallHigh: 1,
  wallConeRadius: 0.08,
  wallReach: 0.95,
  wallStagger: 0.16,
} as const;

/** The wall face a slot frame sits on: half a tile from its tile's centre, m. */
export const WALL_FACE = TILE_SIZE / 2;
/** The slot frame's rim stands this proud of the face, m (the spec's 1 cm). */
export const WALL_FRAME_PROUD = 0.01;
/** The slot plate inside the rim stands this proud; the cones' tips are measured from it. */
export const WALL_SLOT_PROUD = 0.004;
/** How far the frame is set into the wall behind the face, m. */
export const WALL_FRAME_DEPTH = 0.03;
/** The slot plate's margin round the cones, and the rim's width, m. Mirrored in build_spikes.py. */
export const WALL_FRAME_PAD = 0.12;
export const WALL_FRAME_RIM = 0.08;

export interface WallFrameRect {
  /** Half the frame's width along the face, m. */
  halfWidth: number;
  /** Bottom and top heights, m. */
  bottom: number;
  top: number;
}

type WallSizes = Pick<
  typeof SPIKE_KIT_SIZES,
  'wallLow' | 'wallHigh' | 'wallConeRadius' | 'wallStagger'
>;

/**
 * A slot frame's rectangle for wall cones sized `s`: the slot plate (`'inner'`) clears the
 * staggered cones by `WALL_FRAME_PAD`, and the rim (`'outer'`) adds `WALL_FRAME_RIM` round it.
 */
export function wallFrameRect(s: WallSizes, which: 'outer' | 'inner' = 'outer'): WallFrameRect {
  const m = WALL_FRAME_PAD + (which === 'outer' ? WALL_FRAME_RIM : 0);
  return {
    halfWidth: s.wallStagger + s.wallConeRadius + m,
    bottom: s.wallLow - s.wallConeRadius - m,
    top: s.wallHigh + s.wallConeRadius + m,
  };
}
