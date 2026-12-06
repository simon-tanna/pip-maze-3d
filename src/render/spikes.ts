/**
 * Floor and wall spikes, greybox (M2 tickets 04 and 07; tickets 13–14 bring
 * `hazards/spikes.glb` and the real look). Sized and coloured by the state the simulation
 * reports (`update(sim.spikes())`): what you see is what kills.
 *
 * - A floor spike is one box on its tile. Off: a plate `offProud` high, `STEEL_DARK`.
 *   Telegraph: a `peek` of the full height, `EMBER`. Rise: full height, `FIRE_HOT`. Up
 *   (lethal): full height, `STEEL_LIGHT`. Retract: back to the peek, `STEEL`. The fire ramp
 *   marks the warning; steel the spike.
 * - A wall spike is two boxes facing each other along its `axis`, each flush with its wall
 *   and spanning `wallLow`–`wallHigh`. They reach `wallReach` into the tile where a floor
 *   spike stands full height (the two meet past the centre), a `peek` of it where a floor
 *   spike peeks, `offProud` when off; the colours are the floor spike's.
 * - One `InstancedMesh` per kind with per-instance colour (one shared program), each
 *   capacity fixed by the max `trapCount` over levels 0–4, so no level ever grows a buffer. Geometry and material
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
import type { GridTile, WallSpikeAxis } from '@core/generator';
import { TILE_SIZE, tileToWorld } from '@core/grid';
import type { SpikeState } from '@core/hazards';
import { SLICE_LEVELS } from '@core/run-seed';
import { look } from './look';
import { color } from './palette';
import { createTruthSlab } from './truth-slab';
import { warmOnce } from './warm';

/** The most spikes of one kind a level can hold: the max `trapCount` over the slice's levels. */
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

export type SpikeLayout =
  | { kind: 'floorSpike'; tile: GridTile }
  | { kind: 'wallSpike'; tile: GridTile; axis: WallSpikeAxis };

export interface SpikeStateNow {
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

/** How far a spike stands out (floor: up from the plate; wall: in from the wall), m. */
const extentOf = (state: SpikeState, full: number) => {
  const s = look.spike;
  switch (state) {
    case 'off':
      return s.offProud;
    case 'telegraph':
    case 'retract':
      return s.peek * full;
    case 'rise':
    case 'up':
      return full;
  }
};

/** A wall spike's two boxes: the north (west) one, then the south (east) one. */
const SIDES = [-1, 1] as const;

/** Where a spike draws: its tile centre and, for a wall spike, the box pair's instance. */
type Placed =
  | { kind: 'floorSpike'; x: number; z: number; index: number }
  | { kind: 'wallSpike'; x: number; z: number; index: number; axis: WallSpikeAxis };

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
  // Two boxes per wall spike: instances 2i and 2i + 1 face each other.
  const walls = newBoxes(2 * SPIKE_CAPACITY);
  walls.name = 'spikes_wall';
  walls.count = 0;
  walls.frustumCulled = false;

  // Every spike program, whatever the first level holds (`warm.ts`).
  const prototype = new Group();
  prototype.name = 'spikes_prototype';
  prototype.add(newBoxes(1));
  if (truth) prototype.add(createTruthSlab('spike_truth_prototype'));
  // The slab is made hidden; shown here so it draws once and the prototype can retire.
  prototype.traverse((o) => (o.visible = true));
  warmOnce(prototype);
  group.add(boxes, walls, prototype);
  const meshes = [boxes, walls] as const;

  let placed: (Placed | null)[] = [];
  /** The dev truth slab per spike, in build order (null without `truth`). */
  let slabs: (Mesh | null)[] = [];
  const m = new Matrix4();

  return {
    group,
    showTruth: false,
    build(spikes) {
      this.teardown();
      let floors = 0;
      let pairs = 0;
      placed = spikes.map((sp) => {
        const at = tileToWorld(sp.tile.col, sp.tile.row);
        if (sp.kind === 'floorSpike') {
          return floors < SPIKE_CAPACITY ? { kind: sp.kind, ...at, index: floors++ } : null;
        }
        if (pairs >= SPIKE_CAPACITY) return null;
        return { kind: sp.kind, ...at, index: pairs++, axis: sp.axis };
      });
      if (placed.includes(null)) {
        console.warn(
          `[spikes] over ${SPIKE_CAPACITY} of a kind; drawing the first ${SPIKE_CAPACITY}`,
        );
      }
      boxes.count = floors;
      walls.count = 2 * pairs;
      slabs = spikes.map((sp, i) =>
        truth && placed[i] ? createTruthSlab(`spike_truth_${i}`, sp.tile) : null,
      );
      for (const slab of slabs) if (slab) group.add(slab);
    },
    update(spikes) {
      const s = look.spike;
      const edge = TILE_SIZE / 2;
      const band = s.wallHigh - s.wallLow;
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i];
        if (!p) continue;
        const state = spikes[i]?.state ?? 'off';
        if (p.kind === 'floorSpike') {
          const h = extentOf(state, s.floorHeight);
          m.makeScale(s.plateSize, h, s.plateSize).setPosition(p.x, 0, p.z);
          boxes.setMatrixAt(p.index, m);
          boxes.setColorAt(p.index, STATE_COLOR[state]);
        } else {
          const reach = extentOf(state, s.wallReach);
          const off = edge - reach / 2; // each box's centre, from the tile centre
          for (const side of SIDES) {
            const k = 2 * p.index + (side < 0 ? 0 : 1);
            if (p.axis === 'ns') {
              m.makeScale(s.plateSize, band, reach).setPosition(p.x, s.wallLow, p.z + side * off);
            } else {
              m.makeScale(reach, band, s.plateSize).setPosition(p.x + side * off, s.wallLow, p.z);
            }
            walls.setMatrixAt(k, m);
            walls.setColorAt(k, STATE_COLOR[state]);
          }
        }
        const slab = slabs[i];
        if (slab) slab.visible = this.showTruth && state === 'up';
      }
      for (const mesh of meshes) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    teardown() {
      for (const slab of slabs) if (slab) group.remove(slab);
      slabs = [];
      placed = [];
      boxes.count = 0;
      walls.count = 0;
    },
  };
}
