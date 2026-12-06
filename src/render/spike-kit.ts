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
 *
 * Ticket 14 adds `wall_frame` and `wall_cone`.
 */
export const SPIKE_MODEL = 'hazards/spikes';

export const SPIKE_NODES = ['floor_plate', 'floor_cone'] as const;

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
} as const;
