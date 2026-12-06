/**
 * Floor spikes, greybox (M2 ticket 04; tickets 13–14 bring `hazards/spikes.glb` and the
 * real look). One box per spike tile, sized and coloured by the state the simulation
 * reports (`update(sim.spikes())`): what you see is what kills.
 *
 * - Off: a plate `offProud` high, `STEEL_DARK`. Telegraph: a `peek` of the full height,
 *   `EMBER`. Rise: full height, `FIRE_HOT`. Up (lethal): full height, `STEEL_LIGHT`.
 *   Retract: back to the peek, `STEEL`. The fire ramp marks the warning; steel the spike.
 * - One `InstancedMesh` with per-instance colour, its capacity fixed at the max
 *   `trapCount` over levels 0–4, so no level ever grows a buffer. Geometry and material
 *   are module-scoped and never disposed; a one-time warm prototype (`warm.ts`) holds the
 *   program from view creation, so the boot precompile sees it whatever level 0 holds.
 * - `truth` adds the dev-only ground-truth overlay (`G`): a `BLOOD` slab on every spike
 *   tile that is up, shown while `showTruth` is set.
 *
 * No lights.
 */
import { BoxGeometry, Group, InstancedMesh, Matrix4, MeshStandardMaterial } from 'three';
import type { Mesh, Color } from 'three';
import { LEVEL_CONFIGS } from '@core/generator';
import type { GridTile } from '@core/generator';
import { tileToWorld } from '@core/grid';
import type { SpikeState } from '@core/hazards';
import { SLICE_LEVELS } from '@core/run-seed';
import { look } from './look';
import { color } from './palette';
import { createTruthSlab } from './truth-slab';
import { warmOnce } from './warm';

/** The most spikes one level can hold: the max `trapCount` over the slice's levels. */
export const SPIKE_CAPACITY = Math.max(
  ...LEVEL_CONFIGS.slice(0, SLICE_LEVELS).map((c) => c.trapCount),
);

/** A unit box standing on the floor, scaled per instance. */
const BOX = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
/** White, so each instance's colour is its palette colour. */
const MATERIAL = new MeshStandardMaterial({ roughness: 0.6 });

const STATE_COLOR: Readonly<Record<SpikeState, Color>> = {
  off: color('STEEL_DARK'),
  telegraph: color('EMBER'),
  rise: color('FIRE_HOT'),
  up: color('STEEL_LIGHT'),
  retract: color('STEEL'),
};

export interface SpikeLayout {
  tile: GridTile;
}

export interface SpikeStateNow extends SpikeLayout {
  state: SpikeState;
}

export interface SpikesView {
  readonly group: Group;
  /** The dev overlay is on (no-op without the `truth` option). */
  showTruth: boolean;
  /** Build a level's spikes, replacing the last level's. */
  build(spikes: readonly SpikeLayout[]): void;
  /** Size and colour each spike by its state (same order as `build`). */
  update(spikes: readonly SpikeStateNow[]): void;
  /** Drop this level's spikes. Geometry and materials are shared: nothing is disposed. */
  teardown(): void;
}

export interface SpikesViewOptions {
  /** Add the dev ground-truth slabs (dev builds only). */
  truth?: boolean;
}

/** The box height for `state`, m. */
const heightOf = (state: SpikeState) => {
  const s = look.spike;
  switch (state) {
    case 'off':
      return s.offProud;
    case 'telegraph':
    case 'retract':
      return s.peek * s.floorHeight;
    case 'rise':
    case 'up':
      return s.floorHeight;
  }
};

const newBoxes = (capacity: number) => {
  const mesh = new InstancedMesh(BOX, MATERIAL, capacity);
  mesh.setColorAt(0, STATE_COLOR.off); // instance colour from the start: one program key
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

export function createSpikesView(opts: SpikesViewOptions = {}): SpikesView {
  const { truth = false } = opts;
  const group = new Group();
  group.name = 'spikes';

  const boxes = newBoxes(SPIKE_CAPACITY);
  boxes.name = 'spikes_floor';
  boxes.count = 0;
  // Instances spread over the map: cull nothing rather than refit bounds per level.
  boxes.frustumCulled = false;

  // Every spike program, whatever the first level holds (`warm.ts`).
  const prototype = new Group();
  prototype.name = 'spikes_prototype';
  prototype.add(newBoxes(1));
  if (truth) prototype.add(createTruthSlab('spike_truth_prototype'));
  // The slab is made hidden; shown here so it draws once and the prototype can retire.
  prototype.traverse((o) => (o.visible = true));
  warmOnce(prototype);
  group.add(boxes, prototype);

  let tiles: { x: number; z: number }[] = [];
  let slabs: Mesh[] = [];
  const m = new Matrix4();

  return {
    group,
    showTruth: false,
    build(spikes) {
      this.teardown();
      const n = Math.min(spikes.length, SPIKE_CAPACITY);
      if (spikes.length > SPIKE_CAPACITY) {
        console.warn(`[spikes] ${spikes.length} spikes; drawing the first ${SPIKE_CAPACITY}`);
      }
      tiles = spikes.slice(0, n).map((s) => tileToWorld(s.tile.col, s.tile.row));
      boxes.count = n;
      slabs = truth
        ? spikes.slice(0, n).map((s, i) => createTruthSlab(`spike_truth_${i}`, s.tile))
        : [];
      if (slabs.length > 0) group.add(...slabs);
    },
    update(spikes) {
      const size = look.spike.plateSize;
      for (let i = 0; i < tiles.length; i++) {
        const at = tiles[i];
        const state = spikes[i]?.state ?? 'off';
        if (!at) continue;
        m.makeScale(size, heightOf(state), size).setPosition(at.x, 0, at.z);
        boxes.setMatrixAt(i, m);
        boxes.setColorAt(i, STATE_COLOR[state]);
        const slab = slabs[i];
        if (slab) slab.visible = this.showTruth && state === 'up';
      }
      boxes.instanceMatrix.needsUpdate = true;
      if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
    },
    teardown() {
      for (const s of slabs) group.remove(s);
      slabs = [];
      tiles = [];
      boxes.count = 0;
    },
  };
}
