/**
 * Floor and wall spikes (M2). Drawn from what the simulation reports each frame
 * (`update(sim.spikes())`: state and `intoMs` on the core spike clock), so what you see is
 * what kills, and the look never leads or lags the rule.
 *
 * - **Floor spike (ticket 13):** the bpy plate and cones (`hazards/spikes.glb`, nodes
 *   `floor_plate` and `floor_cone`, `spike-kit.ts`). A `floorGrid` × `floorGrid` grid of
 *   `STEEL_LIGHT` cones rises through a `STEEL_DARK` plate in the four states of map
 *   ticket 01 with the preset's numbers (`spikeVisual`): off, tips `offProud` and cold;
 *   telegraph, a peek, the frame heating `EMBER` → `FIRE_HOT` as emissive under bloom
 *   (`frameHeat`), a `rumble` at `rumbleHz` and a puff of dust (`dust`, through `fx.ts`);
 *   rise, a back-out pop; retract, back to the peek, a sink and a cool. Only the frame
 *   heats: the plate's material adds a per-instance heat (`spikeHeat`) where the plate
 *   geometry is frame (outside its inner square, or above the plate top).
 * - **Wall spike (greybox, ticket 07; ticket 14 brings the real look):** two boxes facing
 *   each other along its `axis`, each flush with its wall and spanning `wallLow`–`wallHigh`.
 *   They reach `wallReach` into the tile where a floor spike stands full height, a `peek`
 *   of it where a floor spike peeks, `offProud` when off, coloured by state.
 * - One `InstancedMesh` per part, each capacity fixed by the max `trapCount` over levels
 *   0–4 (the cones: times the panel's largest grid), so no level or panel edit ever grows
 *   a buffer. A one-time warm prototype (`warm.ts`) holds every program from view creation,
 *   so the boot precompile sees them whatever level 0 holds. The kit's geometry and
 *   materials are shared and never disposed.
 * - `truth` adds the dev-only ground-truth overlay (`G`): a `BLOOD` slab on every spike
 *   tile that is up, shown while `showTruth` is set.
 *
 * No lights, no decal.
 */
import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
} from 'three';
import type { BufferGeometry, Material, Mesh } from 'three';
import type { Gltf } from '@assets/models';
import { LEVEL_CONFIGS } from '@core/generator';
import type { GridTile, WallSpikeAxis } from '@core/generator';
import { TILE_SIZE, tileToWorld } from '@core/grid';
import type { WorldXZ } from '@core/grid';
import type { SpikeState } from '@core/hazards';
import { HAZARD_TIMING } from '@core/hazards';
import { SLICE_LEVELS } from '@core/run-seed';
import { look } from './look';
import { color } from './palette';
import { SPIKE_KIT_SIZES, SPIKE_PLATE_TOP } from './spike-kit';
import { spikeVisual } from './spike-visual';
import { createTruthSlab } from './truth-slab';
import { warmOnce } from './warm';

/** The most spikes of one kind a level can hold: the max `trapCount` over the slice's levels. */
export const SPIKE_CAPACITY = Math.max(
  ...LEVEL_CONFIGS.slice(0, SLICE_LEVELS).map((c) => c.trapCount),
);

/** The panel's largest floor grid (`look/spike.ts` range for `floorGrid`). */
const FLOOR_GRID_MAX = 6;
/** Floor cones: every spike at the panel's largest grid. */
export const FLOOR_CONE_CAPACITY = SPIKE_CAPACITY * FLOOR_GRID_MAX * FLOOR_GRID_MAX;

/** A unit box standing on the floor, scaled per instance (the wall greybox). */
const BOX = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
/** White, so each instance's colour is its palette colour. */
const BOX_MATERIAL = new MeshStandardMaterial({ roughness: 0.6 });

const STATE_COLOR: Readonly<Record<SpikeState, Color>> = {
  off: color('STEEL_DARK'),
  telegraph: color('EMBER'),
  rise: color('FIRE_HOT'),
  up: color('STEEL_LIGHT'),
  retract: color('STEEL'),
};
const EMBER = color('EMBER');
const FIRE_HOT = color('FIRE_HOT');

export type SpikeLayout =
  | { kind: 'floorSpike'; tile: GridTile }
  | { kind: 'wallSpike'; tile: GridTile; axis: WallSpikeAxis };

export interface SpikeStateNow {
  state: SpikeState;
  /** Ms into `state` on the core spike clock (`spikeClock`). */
  intoMs: number;
}

export interface SpikeFrame {
  /** Sim time, ms (`sim.timeAt(alpha)`): drives the rumble and dates the dust. */
  timeMs: number;
}

export interface SpikesView {
  readonly group: Group;
  /** The dev overlay is on (no-op without the `truth` option). */
  showTruth: boolean;
  /** Build a level's spikes, replacing the last level's. */
  build(spikes: readonly SpikeLayout[]): void;
  /** Draw each spike's current state (same order as `build`). */
  update(spikes: readonly SpikeStateNow[], frame: SpikeFrame): void;
  /** Drop this level's spikes. Geometry and materials are shared: nothing is disposed. */
  teardown(): void;
}

export interface SpikesViewOptions {
  /** Add the dev ground-truth slabs (dev builds only). */
  truth?: boolean;
  /** A floor spike centred at `at` began its telegraph at `atMs` (`fx.floorSpikeDust`). */
  dust?(at: WorldXZ, atMs: number): void;
  /** No rumble under reduced motion. */
  reducedMotion?(): boolean;
}

/** How far a wall greybox box stands out from its wall, m. */
const wallExtent = (state: SpikeState, full: number) => {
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

/** Where a spike draws: its tile centre and its instance index among its kind. */
type Placed =
  | { kind: 'floorSpike'; x: number; z: number; index: number; wobble: number }
  | { kind: 'wallSpike'; x: number; z: number; index: number; axis: WallSpikeAxis };

/** The geometry's frame, in the kit plate's own frame: outside this square, or above the plate. */
const FRAME_INNER = SPIKE_KIT_SIZES.plateSize / 2 - SPIKE_KIT_SIZES.frameWidth;
const glsl = (n: number) => n.toFixed(5);

/** The plate's material: its node's, plus a per-instance heat added where it is frame. */
function heatedPlate(base: Material): MeshStandardMaterial {
  const mat = (base as MeshStandardMaterial).clone();
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 spikeHeat;\nvarying vec3 vSpikeHeat;\nvarying vec3 vSpikeLocal;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSpikeHeat = spikeHeat;\nvSpikeLocal = position;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vSpikeHeat;\nvarying vec3 vSpikeLocal;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float spikeFrame = max(
          step(${glsl(FRAME_INNER - 1e-3)}, max(abs(vSpikeLocal.x), abs(vSpikeLocal.z))),
          step(${glsl(SPIKE_PLATE_TOP + 1e-3)}, vSpikeLocal.y));
        totalEmissiveRadiance += vSpikeHeat * spikeFrame;`,
      );
  };
  mat.customProgramCacheKey = () => 'spike-plate-heat';
  return mat;
}

export function createSpikesView(kit: Gltf, opts: SpikesViewOptions = {}): SpikesView {
  const { truth = false, dust, reducedMotion = () => false } = opts;
  const group = new Group();
  group.name = 'spikes';
  const plateNode = kit.getNode('floor_plate');
  const coneNode = kit.getNode('floor_cone');
  const plateMaterial = heatedPlate(plateNode.material);

  /** Plates: the kit's geometry with a per-instance heat attribute (so a view's own copy). */
  const newPlates = (capacity: number) => {
    const geometry: BufferGeometry = plateNode.geometry.clone();
    const heat = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    heat.setUsage(DynamicDrawUsage);
    geometry.setAttribute('spikeHeat', heat);
    const mesh = new InstancedMesh(geometry, plateMaterial, capacity);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const newCones = (capacity: number) => {
    const mesh = new InstancedMesh(coneNode.geometry, coneNode.material, capacity);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const newBoxes = (capacity: number) => {
    const mesh = new InstancedMesh(BOX, BOX_MATERIAL, capacity);
    mesh.setColorAt(0, STATE_COLOR.off); // instance colour from the start: one program key
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Instances spread over the map: cull nothing rather than refit bounds per level.
  const plates = newPlates(SPIKE_CAPACITY);
  plates.name = 'spikes_floor';
  const cones = newCones(FLOOR_CONE_CAPACITY);
  cones.name = 'spikes_floor_cones';
  // Two boxes per wall spike: instances 2i and 2i + 1 face each other.
  const walls = newBoxes(2 * SPIKE_CAPACITY);
  walls.name = 'spikes_wall';
  const meshes = [plates, cones, walls] as const;
  for (const mesh of meshes) {
    mesh.count = 0;
    mesh.frustumCulled = false;
  }
  const heatAttr = plates.geometry.getAttribute('spikeHeat') as InstancedBufferAttribute;

  // Every spike program, whatever the first level holds (`warm.ts`).
  const prototype = new Group();
  prototype.name = 'spikes_prototype';
  prototype.add(newPlates(1), newCones(1), newBoxes(1));
  if (truth) prototype.add(createTruthSlab('spike_truth_prototype'));
  // The slab is made hidden; shown here so it draws once and the prototype can retire.
  prototype.traverse((o) => (o.visible = true));
  warmOnce(prototype);
  group.add(plates, cones, walls, prototype);

  let placed: (Placed | null)[] = [];
  /** The state each spike was last drawn in (null: not drawn yet this level). */
  let last: (SpikeState | null)[] = [];
  /** The dev truth slab per spike, in build order (null without `truth`). */
  let slabs: (Mesh | null)[] = [];
  const m = new Matrix4();
  const heat = new Color();

  const drawFloor = (p: Extract<Placed, { kind: 'floorSpike' }>, now: SpikeStateNow, t: number) => {
    const s = look.spike;
    const k = SPIKE_KIT_SIZES;
    const v = spikeVisual(now.state, now.intoMs, s.floorHeight);
    // The rumble: through the telegraph, growing with it.
    const amp =
      now.state === 'telegraph' && !reducedMotion()
        ? s.rumble * Math.min(1, now.intoMs / HAZARD_TIMING.telegraph)
        : 0;
    const w = (t / 1000) * Math.PI * 2 * s.rumbleHz + p.wobble;
    const x = p.x + amp * Math.sin(w);
    const z = p.z + amp * Math.sin(w * 1.37 + 1.1);

    const across = s.plateSize / k.plateSize;
    plates.setMatrixAt(p.index, m.makeScale(across, 1, across).setPosition(x, 0, z));
    heat
      .copy(EMBER)
      .lerp(FIRE_HOT, v.heat)
      .multiplyScalar(v.heat * s.frameHeat);
    heatAttr.setXYZ(p.index, heat.r, heat.g, heat.b);

    const n = Math.min(FLOOR_GRID_MAX, Math.max(1, Math.round(s.floorGrid)));
    const inner = s.plateSize - 2 * s.frameWidth;
    const step = inner / n;
    const r = s.floorConeRadius / k.floorConeRadius;
    const tall = s.floorHeight / k.floorHeight;
    const y = SPIKE_PLATE_TOP + v.extension - s.floorHeight;
    const first = p.index * n * n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        m.makeScale(r, tall, r).setPosition(
          x - inner / 2 + step * (i + 0.5),
          y,
          z - inner / 2 + step * (j + 0.5),
        );
        cones.setMatrixAt(first + i * n + j, m);
      }
    }
    return n * n;
  };

  const drawWall = (p: Extract<Placed, { kind: 'wallSpike' }>, state: SpikeState) => {
    const s = look.spike;
    const edge = TILE_SIZE / 2;
    const band = s.wallHigh - s.wallLow;
    const reach = wallExtent(state, s.wallReach);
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
  };

  return {
    group,
    showTruth: false,
    build(spikes) {
      this.teardown();
      let floors = 0;
      let pairs = 0;
      placed = spikes.map((sp, i) => {
        const at = tileToWorld(sp.tile.col, sp.tile.row);
        if (sp.kind === 'floorSpike') {
          if (floors >= SPIKE_CAPACITY) return null;
          return { kind: sp.kind, ...at, index: floors++, wobble: i * 1.7 };
        }
        if (pairs >= SPIKE_CAPACITY) return null;
        return { kind: sp.kind, ...at, index: pairs++, axis: sp.axis };
      });
      if (placed.includes(null)) {
        console.warn(
          `[spikes] over ${SPIKE_CAPACITY} of a kind; drawing the first ${SPIKE_CAPACITY}`,
        );
      }
      last = spikes.map(() => null);
      plates.count = floors;
      walls.count = 2 * pairs;
      slabs = spikes.map((sp, i) =>
        truth && placed[i] ? createTruthSlab(`spike_truth_${i}`, sp.tile) : null,
      );
      for (const slab of slabs) if (slab) group.add(slab);
    },
    update(spikes, frame) {
      let coneCount = 0;
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i];
        const now = spikes[i];
        if (!p || !now) continue;
        if (p.kind === 'floorSpike') {
          const per = drawFloor(p, now, frame.timeMs);
          coneCount = Math.max(coneCount, (p.index + 1) * per);
          // Dust as the telegraph begins, dated to its start.
          if (now.state === 'telegraph' && last[i] !== 'telegraph') {
            dust?.({ x: p.x, z: p.z }, frame.timeMs - now.intoMs);
          }
        } else {
          drawWall(p, now.state);
        }
        last[i] = now.state;
        const slab = slabs[i];
        if (slab) slab.visible = this.showTruth && now.state === 'up';
      }
      cones.count = coneCount;
      heatAttr.needsUpdate = true;
      for (const mesh of meshes) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    teardown() {
      for (const slab of slabs) if (slab) group.remove(slab);
      slabs = [];
      placed = [];
      last = [];
      for (const mesh of meshes) mesh.count = 0;
    },
  };
}
