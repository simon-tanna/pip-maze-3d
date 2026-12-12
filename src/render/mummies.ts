/**
 * Mummies, greybox (M2 ticket 11): a 0.8 m × 2.1 m capsule per mummy, coloured by state,
 * standing where the simulation says it is (`sim.mummyPosition(index, alpha)`, mid-step
 * included), so what you see is what touches. Ticket 17 replaces the capsule with the
 * skinned model; the per-level contract (`build`, `update`, `died`, `teardown`) stays.
 *
 * - One `InstancedMesh` with per-instance colour, its capacity the most mummies any slice
 *   level places, so no level grows a buffer. Instance `i` is the sim's mummy `i` (trap
 *   order, stable after deaths).
 * - The colour reads the state at a glance: `LINEN` on patrol, `LINEN_DARK` on the way
 *   home, `BONE` searching, `CURSE_DARK` on alert, `CURSE` in the chase.
 * - A dead mummy crumbles from its kill time (`died`, level time): it squashes to
 *   `crumbleSquash` and sinks `crumbleSink` over `crumbleMs`, then hides. It runs on the
 *   level clock, so it pauses with the sim.
 * - `truth` adds the dev ground-truth overlay (`G`): each live mummy's contact circle, the
 *   0.8 m within which a hero's centre dies (ADR 0005, `bodiesTouch`), in the truth slab's
 *   material, so it adds no program.
 * - `anchors(index)` hands the HUD (ticket 12's pops and edge markers) the crown and the
 *   eyes of each live mummy as last drawn. The capsule's eyes sit `EYE_DROP` under the
 *   crown (map ticket 08: 1.95 m on the 2.1 m figure); ticket 17's model supplies its own.
 * - A one-time warm prototype (`warm.ts`) holds every program from view creation. The
 *   geometry and material are module-scoped and shared, never disposed.
 *
 * No lights.
 */
import {
  CapsuleGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  RingGeometry,
} from 'three';
import type { Color } from 'three';
import { BODY_CAPSULE } from '@core/blade';
import { LEVEL_CONFIGS } from '@core/generator';
import type { WorldXZ } from '@core/grid';
import type { MummyState } from '@core/mummy-ai';
import { SLICE_LEVELS } from '@core/run-seed';
import type { MummyNow } from '@game/sim';
import { look } from './look';
import { color } from './palette';
import { TRUTH_MATERIAL } from './truth-slab';
import { warmOnce } from './warm';

/** The most mummies a slice level places (`LEVEL_CONFIGS[0..4].mummies`). */
export const MUMMY_CAPACITY = Math.max(
  ...LEVEL_CONFIGS.slice(0, SLICE_LEVELS).map((c) => c.mummies),
);

/** The capsule as built: `BODY_CAPSULE`'s radius, the preset's height, its base on y = 0. */
const BUILT_HEIGHT = look.mummy.height;
const RADIUS = BODY_CAPSULE.radius;
const CAPSULE = new CapsuleGeometry(RADIUS, BUILT_HEIGHT - 2 * RADIUS, 6, 16).translate(
  0,
  BUILT_HEIGHT / 2,
  0,
);
/** White: the instance colour is the state's. */
const MATERIAL = new MeshStandardMaterial({ roughness: look.mummy.roughness });

/** The contact circle: a flat band whose outer edge is the 0.8 m contact distance. */
const CONTACT = 2 * BODY_CAPSULE.radius;
const RING = new RingGeometry(CONTACT - 0.05, CONTACT, 48)
  .rotateX(-Math.PI / 2)
  .translate(0, 0.03, 0);

/** The eyes' drop below the crown, m (map ticket 08: eyes at 1.95 m on a 2.1 m mummy). */
const EYE_DROP = 0.15;

const STATE_COLOUR: Readonly<Record<MummyState, Color>> = {
  patrol: color('LINEN'),
  return: color('LINEN_DARK'),
  search: color('BONE'),
  alert: color('CURSE_DARK'),
  chase: color('CURSE'),
};

export interface MummyFrame {
  /** The level clock (`sim.levelAt(alpha)`): times the crumble. */
  levelMs: number;
  /** Mummy `index`'s world position this frame (`sim.mummyPosition(index, alpha)`). */
  position(index: number): WorldXZ;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** A mummy's crown and eyes in world m, as drawn. */
export interface MummyAnchors {
  head: Vec3;
  eyes: Vec3;
}

export interface MummiesView {
  readonly group: Group;
  /** The dev overlay is on (no-op without the `truth` option). */
  showTruth: boolean;
  /** A new level: forget the last one's kills (counts come from `update`). */
  build(mummies: readonly MummyNow[]): void;
  /** Draw each mummy as the sim reports it (`sim.mummies()`, trap order). */
  update(mummies: readonly MummyNow[], frame: MummyFrame): void;
  /** Mummy `index` died at level time `atMs` (`mummyDied`): its crumble starts there. */
  died(index: number, atMs: number): void;
  /** Live mummy `index`'s crown and eyes as last drawn; null when it isn't drawn alive. */
  anchors(index: number): MummyAnchors | null;
  /** Drop this level's mummies. Geometry and material are shared: nothing is disposed. */
  teardown(): void;
}

export interface MummiesViewOptions {
  /** Add the dev contact circles (dev builds only). */
  truth?: boolean;
}

function newCapsules(capacity: number): InstancedMesh {
  const mesh = new InstancedMesh(CAPSULE, MATERIAL, capacity);
  // Allocate the instance colour now: it is part of the program.
  for (let i = 0; i < capacity; i++) mesh.setColorAt(i, STATE_COLOUR.patrol);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function newCircle(name: string): Mesh {
  const ring = new Mesh(RING, TRUTH_MATERIAL);
  ring.name = name;
  ring.visible = false;
  return ring;
}

export function createMummiesView(opts: MummiesViewOptions = {}): MummiesView {
  const { truth = false } = opts;
  const group = new Group();
  group.name = 'mummies_view';
  const capsules = newCapsules(MUMMY_CAPACITY);
  capsules.name = 'mummies';
  capsules.count = 0;
  // Mummies roam the map: cull nothing rather than refit bounds every frame.
  capsules.frustumCulled = false;
  const circles = truth
    ? Array.from({ length: MUMMY_CAPACITY }, (_, i) => newCircle(`mummy_contact_${i}`))
    : [];

  // Every mummy program, whatever the first level holds (`warm.ts`).
  const prototype = new Group();
  prototype.name = 'mummies_prototype';
  prototype.add(newCapsules(1));
  if (truth) prototype.add(newCircle('mummy_contact_prototype'));
  // The circle is made hidden; shown here so it draws once and the prototype can retire.
  prototype.traverse((o) => (o.visible = true));
  warmOnce(prototype);
  group.add(capsules, ...circles, prototype);

  /** Kill times (level ms) by mummy index, this level. */
  let diedAt = new Map<number, number>();
  const m = new Matrix4();
  const hidden = new Matrix4().makeScale(0, 0, 0);
  /** Each live mummy's anchors as last drawn, by index (reused objects). */
  const anchors = new Map<number, MummyAnchors>();
  const drawn = new Set<number>();
  const anchor = (index: number, x: number, z: number, height: number) => {
    let a = anchors.get(index);
    if (!a) {
      a = { head: { x: 0, y: 0, z: 0 }, eyes: { x: 0, y: 0, z: 0 } };
      anchors.set(index, a);
    }
    a.head.x = a.eyes.x = x;
    a.head.z = a.eyes.z = z;
    a.head.y = height;
    a.eyes.y = height - EYE_DROP;
    drawn.add(index);
  };

  return {
    group,
    showTruth: false,
    build() {
      this.teardown();
    },
    update(mummies, frame) {
      const { height, crumbleMs, crumbleSquash, crumbleSink } = look.mummy;
      const tall = height / BUILT_HEIGHT;
      MATERIAL.roughness = look.mummy.roughness;
      const n = Math.min(mummies.length, MUMMY_CAPACITY);
      drawn.clear();
      for (let i = 0; i < n; i++) {
        const now = mummies[i];
        if (!now) continue;
        const { x, z } = frame.position(now.index);
        const circle = circles[i];
        if (circle) {
          circle.visible = this.showTruth && now.alive;
          circle.position.set(x, 0, z);
        }
        capsules.setColorAt(i, STATE_COLOUR[now.state]);
        if (now.alive) {
          anchor(now.index, x, z, height);
          capsules.setMatrixAt(i, m.makeScale(1, tall, 1).setPosition(x, 0, z));
          continue;
        }
        const at = diedAt.get(now.index);
        const since = at === undefined ? Infinity : frame.levelMs - at;
        if (since >= crumbleMs) {
          capsules.setMatrixAt(i, hidden);
          continue;
        }
        const k = Math.max(0, since) / crumbleMs;
        const squash = 1 - (1 - crumbleSquash) * k;
        capsules.setMatrixAt(
          i,
          m.makeScale(1, tall * squash, 1).setPosition(x, -crumbleSink * k, z),
        );
      }
      for (let i = n; i < circles.length; i++) {
        const circle = circles[i];
        if (circle) circle.visible = false;
      }
      capsules.count = n;
      capsules.instanceMatrix.needsUpdate = true;
      if (capsules.instanceColor) capsules.instanceColor.needsUpdate = true;
    },
    anchors(index) {
      return drawn.has(index) ? (anchors.get(index) ?? null) : null;
    },
    died(index, atMs) {
      diedAt.set(index, atMs);
    },
    teardown() {
      capsules.count = 0;
      for (const circle of circles) circle.visible = false;
      diedAt = new Map();
      drawn.clear();
    },
  };
}
