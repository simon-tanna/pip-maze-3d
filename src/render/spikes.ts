/**
 * Floor and wall spikes (M2). Drawn from what the simulation reports each frame
 * (`update(sim.spikes())`: state and `intoMs` on the core spike clock), so what you see is
 * what kills, and the look never leads or lags the rule.
 *
 * Both kinds come from the bpy kit (`hazards/spikes.glb`, `spike-kit.ts`) and run the four
 * states of map ticket 01 with the preset's numbers (`spikeVisual`): off, tips `offProud`
 * and cold; telegraph, a peek, the frame heating `EMBER` → `FIRE_HOT` as emissive under
 * bloom, a `rumble` at `rumbleHz` and dust (through `fx.ts`); rise, a back-out pop;
 * retract, back to the peek, a sink and a cool.
 *
 * - **Floor spike (ticket 13):** a `floorGrid` × `floorGrid` grid of `floor_cone`s rises
 *   through a `floor_plate`. Only the plate's frame heats (`frameHeat`): its material adds
 *   a per-instance heat (`spikeHeat`) where the plate geometry is frame (outside its inner
 *   square, or above the plate top). Dust kicks off the plate's rim (`dust`).
 * - **Wall spike (ticket 14):** a `wall_frame` slot on each wall face flanking the tile
 *   along its `axis`, looking at the other, with `wallPerSide` `wall_cone`s driving out of
 *   each across `wallLow`–`wallHigh`, alternate ones `wallStagger` either side of the slot's
 *   centre line. Partners share a height and a line, so their tips meet tip to tip, each
 *   `wallReach` out of its slot plate when up. Only the slot's rim heats (`slotHeat`), the
 *   same way as the floor frame. The slot is sized round the cones (`wallFrameRect`), so
 *   the panel tunes both live. The rumble runs along the face, never off it. Dust falls
 *   from the slots (`wallDust`).
 * - One `InstancedMesh` per node, each capacity fixed by the max `trapCount` over levels
 *   0–4 (the cones: times the panel's largest grid or count per side), so no level or
 *   panel edit ever grows a buffer. A one-time warm prototype (`warm.ts`) holds every
 *   program from view creation, so the boot precompile sees them whatever level 0 holds.
 *   The kit's geometry and materials are shared and never disposed.
 * - `truth` adds the dev-only ground-truth overlay (`G`): a `BLOOD` slab on every spike
 *   tile that is up, shown while `showTruth` is set.
 *
 * No lights, no decal.
 */
import {
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Mesh, MeshStandardMaterial } from 'three';
import type { Gltf } from '@assets/models';
import { LEVEL_CONFIGS } from '@core/generator';
import type { GridTile, WallSpikeAxis } from '@core/generator';
import { tileToWorld } from '@core/grid';
import type { WorldXZ } from '@core/grid';
import type { SpikeState } from '@core/hazards';
import { HAZARD_TIMING } from '@core/hazards';
import { SLICE_LEVELS } from '@core/run-seed';
import { look } from './look';
import { color } from './palette';
import {
  SPIKE_KIT_SIZES,
  SPIKE_PLATE_TOP,
  WALL_FACE,
  WALL_SLOT_PROUD,
  wallFrameRect,
} from './spike-kit';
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
/** The panel's most wall cones per side (`look/spike.ts` range for `wallPerSide`). */
const WALL_PER_SIDE_MAX = 8;
/** Wall cones: both sides of every wall spike at the panel's most per side. */
export const WALL_CONE_CAPACITY = SPIKE_CAPACITY * 2 * WALL_PER_SIDE_MAX;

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
  /** A wall spike centred at `at` began its telegraph at `atMs` (`fx.wallSpikeDust`). */
  wallDust?(at: WorldXZ, axis: WallSpikeAxis, atMs: number): void;
  /** No rumble under reduced motion. */
  reducedMotion?(): boolean;
}

/** A wall spike's two sides: the north (west) one, then the south (east) one. */
const SIDES = [-1, 1] as const;

/** Where a spike draws: its tile centre, its instance index among its kind, its rumble phase. */
type Placed =
  | { kind: 'floorSpike'; x: number; z: number; index: number; wobble: number }
  | { kind: 'wallSpike'; x: number; z: number; index: number; wobble: number; axis: WallSpikeAxis };

const glsl = (n: number) => n.toFixed(5);
const EPS = 1e-3;

/** The floor plate's frame, in the kit plate's own frame: outside this square, or above the plate. */
const FRAME_INNER = SPIKE_KIT_SIZES.plateSize / 2 - SPIKE_KIT_SIZES.frameWidth;
const FLOOR_FRAME_MASK = `max(
  step(${glsl(FRAME_INNER - EPS)}, max(abs(vSpikeLocal.x), abs(vSpikeLocal.z))),
  step(${glsl(SPIKE_PLATE_TOP + EPS)}, vSpikeLocal.y))`;
/** The kit slot's rim: outside its slot plate's rectangle (the kit frame is on the x–y face). */
const KIT_SLOT = wallFrameRect(SPIKE_KIT_SIZES);
const KIT_SLOT_INNER = wallFrameRect(SPIKE_KIT_SIZES, 'inner');
const WALL_RIM_MASK = `max(
  step(${glsl(KIT_SLOT_INNER.halfWidth - EPS)}, abs(vSpikeLocal.x)),
  max(step(vSpikeLocal.y, ${glsl(KIT_SLOT_INNER.bottom + EPS)}),
      step(${glsl(KIT_SLOT_INNER.top - EPS)}, vSpikeLocal.y)))`;

/** A node's material, plus a per-instance heat (`spikeHeat`) added where `mask` is 1. */
function heated(base: Material, key: string, mask: string): MeshStandardMaterial {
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
        float spikeFrame = ${mask};
        totalEmissiveRadiance += vSpikeHeat * spikeFrame;`,
      );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const Y_AXIS = new Vector3(0, 1, 0);

export function createSpikesView(kit: Gltf, opts: SpikesViewOptions = {}): SpikesView {
  const { truth = false, dust, wallDust, reducedMotion = () => false } = opts;
  const group = new Group();
  group.name = 'spikes';
  const plateNode = kit.getNode('floor_plate');
  const coneNode = kit.getNode('floor_cone');
  const slotNode = kit.getNode('wall_frame');
  const wallConeNode = kit.getNode('wall_cone');
  const plateMaterial = heated(plateNode.material, 'spike-plate-heat', FLOOR_FRAME_MASK);
  const slotMaterial = heated(slotNode.material, 'spike-wall-heat', WALL_RIM_MASK);

  /** A heated node: the kit's geometry plus a per-instance heat attribute (a view's own copy). */
  const newHeated = (geometry: BufferGeometry, material: Material, capacity: number) => {
    const g = geometry.clone();
    const heat = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    heat.setUsage(DynamicDrawUsage);
    g.setAttribute('spikeHeat', heat);
    const mesh = new InstancedMesh(g, material, capacity);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const newPlates = (capacity: number) => newHeated(plateNode.geometry, plateMaterial, capacity);
  const newSlots = (capacity: number) => newHeated(slotNode.geometry, slotMaterial, capacity);
  const newCones = (node: { geometry: BufferGeometry; material: Material }, capacity: number) => {
    const mesh = new InstancedMesh(node.geometry, node.material, capacity);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Instances spread over the map: cull nothing rather than refit bounds per level.
  const plates = newPlates(SPIKE_CAPACITY);
  plates.name = 'spikes_floor';
  const cones = newCones(coneNode, FLOOR_CONE_CAPACITY);
  cones.name = 'spikes_floor_cones';
  // Two slots per wall spike: instances 2i and 2i + 1 face each other.
  const slots = newSlots(2 * SPIKE_CAPACITY);
  slots.name = 'spikes_wall';
  const wallCones = newCones(wallConeNode, WALL_CONE_CAPACITY);
  wallCones.name = 'spikes_wall_cones';
  const meshes = [plates, cones, slots, wallCones] as const;
  for (const mesh of meshes) {
    mesh.count = 0;
    mesh.frustumCulled = false;
  }
  const plateHeat = plates.geometry.getAttribute('spikeHeat') as InstancedBufferAttribute;
  const slotHeat = slots.geometry.getAttribute('spikeHeat') as InstancedBufferAttribute;

  // Every spike program, whatever the first level holds (`warm.ts`).
  const prototype = new Group();
  prototype.name = 'spikes_prototype';
  prototype.add(newPlates(1), newCones(coneNode, 1), newSlots(1), newCones(wallConeNode, 1));
  if (truth) prototype.add(createTruthSlab('spike_truth_prototype'));
  // The slab is made hidden; shown here so it draws once and the prototype can retire.
  prototype.traverse((o) => (o.visible = true));
  warmOnce(prototype);
  group.add(plates, cones, slots, wallCones, prototype);

  let placed: (Placed | null)[] = [];
  /** The state each spike was last drawn in (null: not drawn yet this level). */
  let last: (SpikeState | null)[] = [];
  /** The dev truth slab per spike, in build order (null without `truth`). */
  let slabs: (Mesh | null)[] = [];
  const m = new Matrix4();
  const heat = new Color();
  const q = new Quaternion();
  const pos = new Vector3();
  const scale = new Vector3();

  /** The telegraph rumble at `t`: two offsets, growing through the telegraph (none otherwise). */
  const rumble = (now: SpikeStateNow, t: number, wobble: number) => {
    const s = look.spike;
    const amp =
      now.state === 'telegraph' && !reducedMotion()
        ? s.rumble * Math.min(1, now.intoMs / HAZARD_TIMING.telegraph)
        : 0;
    const w = (t / 1000) * Math.PI * 2 * s.rumbleHz + wobble;
    return { a: amp * Math.sin(w), b: amp * Math.sin(w * 1.37 + 1.1) };
  };

  /** The frame's emissive at heat `h` (0–1) and full strength `strength`, into `heat`. */
  const heatColour = (h: number, strength: number) =>
    heat
      .copy(EMBER)
      .lerp(FIRE_HOT, h)
      .multiplyScalar(h * strength);

  const drawFloor = (p: Extract<Placed, { kind: 'floorSpike' }>, now: SpikeStateNow, t: number) => {
    const s = look.spike;
    const k = SPIKE_KIT_SIZES;
    const v = spikeVisual(now.state, now.intoMs, s.floorHeight);
    const r = rumble(now, t, p.wobble);
    const x = p.x + r.a;
    const z = p.z + r.b;

    const across = s.plateSize / k.plateSize;
    plates.setMatrixAt(p.index, m.makeScale(across, 1, across).setPosition(x, 0, z));
    heatColour(v.heat, s.frameHeat);
    plateHeat.setXYZ(p.index, heat.r, heat.g, heat.b);

    const n = Math.min(FLOOR_GRID_MAX, Math.max(1, Math.round(s.floorGrid)));
    const inner = s.plateSize - 2 * s.frameWidth;
    const step = inner / n;
    const radius = s.floorConeRadius / k.floorConeRadius;
    const tall = s.floorHeight / k.floorHeight;
    const y = SPIKE_PLATE_TOP + v.extension - s.floorHeight;
    const first = p.index * n * n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        m.makeScale(radius, tall, radius).setPosition(
          x - inner / 2 + step * (i + 0.5),
          y,
          z - inner / 2 + step * (j + 0.5),
        );
        cones.setMatrixAt(first + i * n + j, m);
      }
    }
    return n * n;
  };

  const drawWall = (p: Extract<Placed, { kind: 'wallSpike' }>, now: SpikeStateNow, t: number) => {
    const s = look.spike;
    const k = SPIKE_KIT_SIZES;
    const v = spikeVisual(now.state, now.intoMs, s.wallReach);
    // Along the face (lateral) and up it: never off the wall.
    const r = rumble(now, t, p.wobble);
    const lateralY = r.b * 0.5;
    // 'ns': walls north and south, the face runs along x; 'ew': walls west and east, along z.
    const [lx, lz] = p.axis === 'ns' ? [1, 0] : [0, 1];

    const rect = wallFrameRect(s);
    const sx = rect.halfWidth / KIT_SLOT.halfWidth;
    const sy = (rect.top - rect.bottom) / (KIT_SLOT.top - KIT_SLOT.bottom);
    const slotY = rect.bottom - KIT_SLOT.bottom * sy + lateralY;
    heatColour(v.heat, s.slotHeat);

    const n = Math.min(WALL_PER_SIDE_MAX, Math.max(1, Math.round(s.wallPerSide)));
    const coneScale = s.wallConeRadius / k.wallConeRadius;
    const reach = s.wallReach / k.wallReach;
    // A cone's base, from the tile centre: its tip stands `extension` out of the slot plate.
    const base = WALL_FACE - WALL_SLOT_PROUD - v.extension + s.wallReach;

    SIDES.forEach((side, sideIndex) => {
      // The unit vector from the tile centre to this side's wall.
      const dx = p.axis === 'ns' ? 0 : side;
      const dz = p.axis === 'ns' ? side : 0;
      q.setFromAxisAngle(Y_AXIS, Math.atan2(-dx, -dz)); // local +z → into the corridor
      const slot = 2 * p.index + sideIndex;
      pos.set(p.x + lx * r.a, slotY, p.z + lz * r.a);
      slots.setMatrixAt(slot, m.compose(pos, q, scale.set(sx, sy, 1)));
      slotHeat.setXYZ(slot, heat.r, heat.g, heat.b);

      scale.set(coneScale, coneScale, reach);
      const first = (2 * p.index + sideIndex) * n;
      for (let i = 0; i < n; i++) {
        const along = (n === 1 ? 0 : s.wallStagger * (i % 2 === 0 ? -1 : 1)) + r.a;
        const y =
          (n === 1
            ? (s.wallLow + s.wallHigh) / 2
            : s.wallLow + ((s.wallHigh - s.wallLow) * i) / (n - 1)) + lateralY;
        pos.set(p.x + dx * base + lx * along, y, p.z + dz * base + lz * along);
        wallCones.setMatrixAt(first + i, m.compose(pos, q, scale));
      }
    });
    return 2 * n;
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
        const wobble = i * 1.7;
        if (sp.kind === 'floorSpike') {
          if (floors >= SPIKE_CAPACITY) return null;
          return { kind: sp.kind, ...at, index: floors++, wobble };
        }
        if (pairs >= SPIKE_CAPACITY) return null;
        return { kind: sp.kind, ...at, index: pairs++, wobble, axis: sp.axis };
      });
      if (placed.includes(null)) {
        console.warn(
          `[spikes] over ${SPIKE_CAPACITY} of a kind; drawing the first ${SPIKE_CAPACITY}`,
        );
      }
      last = spikes.map(() => null);
      plates.count = floors;
      slots.count = 2 * pairs;
      slabs = spikes.map((sp, i) =>
        truth && placed[i] ? createTruthSlab(`spike_truth_${i}`, sp.tile) : null,
      );
      for (const slab of slabs) if (slab) group.add(slab);
    },
    update(spikes, frame) {
      let coneCount = 0;
      let wallConeCount = 0;
      for (let i = 0; i < placed.length; i++) {
        const p = placed[i];
        const now = spikes[i];
        if (!p || !now) continue;
        // Dust as the telegraph begins, dated to its start.
        const telegraphBegins = now.state === 'telegraph' && last[i] !== 'telegraph';
        const startMs = frame.timeMs - now.intoMs;
        if (p.kind === 'floorSpike') {
          const per = drawFloor(p, now, frame.timeMs);
          coneCount = Math.max(coneCount, (p.index + 1) * per);
          if (telegraphBegins) dust?.({ x: p.x, z: p.z }, startMs);
        } else {
          const per = drawWall(p, now, frame.timeMs);
          wallConeCount = Math.max(wallConeCount, (p.index + 1) * per);
          if (telegraphBegins) wallDust?.({ x: p.x, z: p.z }, p.axis, startMs);
        }
        last[i] = now.state;
        const slab = slabs[i];
        if (slab) slab.visible = this.showTruth && now.state === 'up';
      }
      cones.count = coneCount;
      wallCones.count = wallConeCount;
      plateHeat.needsUpdate = true;
      slotHeat.needsUpdate = true;
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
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
