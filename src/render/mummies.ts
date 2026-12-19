/**
 * Mummies (M2 ticket 17): the skinned mummy (`characters/mummy.glb`, ticket 16) standing
 * where the simulation says it is (`sim.mummyPosition(index, alpha)`, mid-step included),
 * so what you see is what touches. It replaced ticket 11's greybox capsule and keeps its
 * per-level contract (`build`, `update`, `died`, `teardown`).
 *
 * - One character instance per slot (`MUMMY_CAPACITY`, the most mummies any level
 *   places), each with its own `AnimationMixer` over the shared clips. Slot `i` is the
 *   sim's mummy `i` (trap order, stable after deaths).
 * - Everything is a function of level time (`sim.levelAt(alpha)`), so it pauses, freezes in
 *   the hit-stop and replays with the sim. The mixer never free-runs: each frame sets every
 *   clip's time and weight and applies them (`mixer.update(0)`).
 * - **Gait.** `walk` (patrol, return) and `chase` take their clip time from step progress
 *   (`gaitTime`): each clip is two steps, each half ending on a planted stride, so the feet
 *   stay planted through the stand between steps with no crossfade to idle there. `alert`
 *   plays once over its 350 ms, `search` loops its 1.2 s, and `idle` covers longer stands
 *   (`clipFor`). A clip change crossfades over `look.mummy.fadeMs`.
 * - **Facing** is render-only: the shortest arc to the sim's facing over `turnMs`; on alert,
 *   to the hero over `alertTurnMs`.
 * - **Eyes.** `CURSE` is the only emissive, ramped per state (`eyeGlow`), then normalised by
 *   how many live mummies glow above the bloom line (`drawEyes`, M3).
 * - **Shading.** A `CURSE_DARK` fresnel rim on every material (below bloom), the preset's
 *   roughness, an `INK` blob shadow, and it casts shadows.
 * - **Crumble.** From the kill time (`died`): squash to `crumbleSquash`, sink `crumbleSink`
 *   and the eyes go out over `crumbleMs` (`crumbleAt`), then it hides. The dust is `fx`'s
 *   (`mummyDust`, wired in `main.ts`).
 * - **Sidestep** (M3 ticket 04): two live mummies that meet are drawn stepped apart
 *   (`mummy-sidestep.ts`, from the interpolated sim positions), the lower rank yielding.
 *   Only the drawn transform moves: the sim, the contact kill and the overlay keep the sim
 *   position, and the gait and the alert turn read it too.
 * - `anchors(i)`: the crown and eye world positions, read off the skeleton, for ticket 12's
 *   pops and edge markers. They follow the drawn (sidestepped) body.
 * - `truth` adds the dev ground-truth overlay (`G`): each live mummy's contact circle, the
 *   0.8 m within which a hero's centre dies (ADR 0005, `bodiesTouch`), in the truth slab's
 *   material, so it adds no program.
 * - Warm at creation: every slot draws once, collapsed to zero scale and never culled, so
 *   its programs, geometry and skeleton texture upload at boot whatever the first level
 *   holds; then a slot shows only while the level uses it. Nothing is disposed per level.
 *
 * No lights.
 */
import {
  AnimationClip,
  AnimationMixer,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  Vector3,
} from 'three';
import type {
  AnimationAction,
  Material,
  MeshStandardMaterial,
  Object3D,
  WebGLProgramParametersWithUniforms,
} from 'three';
import type { Character } from '@assets/models';
import { BODY_CAPSULE } from '@core/blade';
import { clamp01 } from '@core/ease';
import { LEVEL_CONFIGS } from '@core/generator';
import { TILE_SIZE, tileToWorld } from '@core/grid';
import type { GridPos, WorldXZ } from '@core/grid';
import { DIR_DELTA } from '@core/grid-input';
import { MUMMY_TIMING } from '@core/mummy-ai';
import type { MummyState } from '@core/mummy-ai';
import type { MummyNow } from '@game/sim';
import { blobTexture, facingYaw } from './hero';
import { look } from './look';
import { sidesteps } from './mummy-sidestep';
import type { Sidestep, SidestepMummy } from './mummy-sidestep';
import { color } from './palette';
import { TRUTH_MATERIAL } from './truth-slab';

/** The mummy's GLB under public/models (built by blender/scripts/build_mummy.py). */
export const MUMMY_MODEL = 'characters/mummy';

/** The most mummies a level places: the max `mummies` over every config (all `LEVEL_COUNT`). */
export const MUMMY_CAPACITY = Math.max(...LEVEL_CONFIGS.map((c) => c.mummies));

export type MummyClip = 'idle' | 'walk' | 'chase' | 'alert' | 'search';
export const MUMMY_CLIPS: readonly MummyClip[] = ['idle', 'walk', 'chase', 'alert', 'search'];

/** The planted stand between two steps (a state's period minus its step), ms. */
export const STAND_MS = {
  walk: MUMMY_TIMING.patrolTick - MUMMY_TIMING.patrolStep,
  chase: MUMMY_TIMING.chaseTick - MUMMY_TIMING.chaseStep,
} as const;

/** Above the floor and its contact strip (0.01 m), as Pip's. */
const BLOB_LIFT = 0.015;

/**
 * Which clip a mummy plays: its state's, except that a walking state standing longer than
 * its planted stand (a patrol bounce, the level start, home) idles. `standingMs` is how
 * long it has stood (0 mid-step).
 */
export function clipFor(state: MummyState, standingMs: number): MummyClip {
  switch (state) {
    case 'alert':
      return 'alert';
    case 'search':
      return 'search';
    case 'chase':
      return standingMs > STAND_MS.chase ? 'idle' : 'chase';
    case 'patrol':
    case 'return':
      return standingMs > STAND_MS.walk ? 'idle' : 'walk';
  }
}

/**
 * A two-step gait clip's time (s) at a step's progress. Each half of the clip is one step,
 * and the half is the parity of the tile the step leaves (every step flips it), so the
 * clip runs on across chained steps and the stand between them holds the planted pose the
 * last step ended on. Standing (`from` = `to`) is the next step's start.
 */
export function gaitTime(from: GridPos, to: GridPos, progress: number, durationS: number): number {
  const standing = from.col === to.col && from.row === to.row;
  const half = (from.col + from.row) & 1;
  const u = (half + (standing ? 0 : clamp01(progress))) / 2;
  return (u - Math.floor(u)) * durationS;
}

/**
 * The `CURSE` eye emissive `ms` into `state`: patrol and return under the bloom line;
 * alert ramping to its peak at `alertPeakAt` of the alert, then holding; chase held above
 * it; search fading from chase back to patrol over `searchFadeMs`.
 */
export function eyeGlow(state: MummyState, ms: number): number {
  const m = look.mummy;
  switch (state) {
    case 'patrol':
    case 'return':
      return m.patrolGlow;
    case 'alert': {
      const peakMs = m.alertPeakAt * MUMMY_TIMING.alert;
      const u = peakMs > 0 ? clamp01(ms / peakMs) : 1;
      return m.patrolGlow + (m.alertPeak - m.patrolGlow) * u;
    }
    case 'chase':
      return m.chaseGlow;
    case 'search': {
      const u = m.searchFadeMs > 0 ? clamp01(ms / m.searchFadeMs) : 1;
      return m.chaseGlow + (m.patrolGlow - m.chaseGlow) * u;
    }
  }
}

/** One slot's eye before the crowd: its state's glow, whether it lives, the crumble's share. */
interface EyeDraw {
  slot: Slot;
  glow: number;
  alive: boolean;
  left: number;
}

/**
 * Eyes normalised by count (M3 ticket 05): with `n` live mummies above `bloomLine`, each is
 * drawn at `bloomLine + (glow − bloomLine) / n^normPower`, so a crowd doesn't flood the
 * bloom. Eyes at or under the line and crumbling mummies are untouched; then the crumble.
 */
function drawEyes(draws: readonly EyeDraw[]): void {
  const { bloomLine, normPower } = look.mummy;
  const hot = (d: EyeDraw) => d.alive && d.glow > bloomLine;
  const n = draws.filter(hot).length;
  const k = n > 1 ? Math.pow(n, normPower) : 1;
  for (const d of draws) {
    const glow = (hot(d) ? bloomLine + (d.glow - bloomLine) / k : d.glow) * d.left;
    for (const eye of d.slot.eyes) {
      eye.emissive.copy(CURSE);
      eye.emissiveIntensity = glow;
    }
    d.slot.pose.eyeGlow = glow;
  }
}

/** The crumble's pose `sinceMs` after the kill. */
export interface Crumble {
  /** Height scale. */
  squash: number;
  /** Sink below the floor, m. */
  sink: number;
  /** What is left of the eye glow, 1 → 0. */
  eyes: number;
  /** False once the crumble is over (or before the kill). */
  visible: boolean;
}

export function crumbleAt(sinceMs: number): Crumble {
  const { crumbleMs, crumbleSquash, crumbleSink } = look.mummy;
  if (!(sinceMs < crumbleMs))
    return { squash: crumbleSquash, sink: crumbleSink, eyes: 0, visible: false };
  const k = clamp01(sinceMs / crumbleMs);
  return {
    squash: 1 - (1 - crumbleSquash) * k,
    sink: crumbleSink * k,
    eyes: 1 - k,
    visible: true,
  };
}

/** `b − a` wrapped to (−π, π]: the shortest signed turn. */
const shortest = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** A render-only turn: from `from` by `delta` (shortest arc) over `durationMs` from `startMs`. */
export interface Turn {
  from: number;
  delta: number;
  startMs: number;
  durationMs: number;
}

/** The yaw a turn has reached at `nowMs`. */
export function yawAt(turn: Turn, nowMs: number): number {
  const t = turn.durationMs > 0 ? clamp01((nowMs - turn.startMs) / turn.durationMs) : 1;
  return turn.from + turn.delta * t;
}

/** A new turn from wherever `turn` is at `nowMs` to `targetYaw`, the short way round. */
export function turnTo(turn: Turn, targetYaw: number, nowMs: number, durationMs: number): Turn {
  const from = yawAt(turn, nowMs);
  return { from, delta: shortest(from, targetYaw), startMs: nowMs, durationMs };
}

/** `rotation.y` that points a mummy at `from` (forward +z) towards `to`. */
export const yawToward = (from: WorldXZ, to: WorldXZ) => Math.atan2(to.x - from.x, to.z - from.z);

export interface MummyFrame {
  /** The level clock (`sim.levelAt(alpha)`): times everything. */
  levelMs: number;
  /** Mummy `index`'s world position this frame (`sim.mummyPosition(index, alpha)`). */
  position(index: number): WorldXZ;
  /** The hero's position this frame: the alert turns to face it. */
  hero?: WorldXZ;
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface MummyAnchors {
  head: Point3;
  eyes: Point3;
}

/** One slot's pose as drawn, for tests and the dev `__game` handle. */
export interface MummyPose {
  clip: MummyClip;
  /** Each clip's weight and time (s) as applied. */
  weights: Record<MummyClip, number>;
  times: Record<MummyClip, number>;
  /** The drawn body yaw, the sidestep's shoulder turn included. */
  yaw: number;
  eyeGlow: number;
  visible: boolean;
}

export interface MummiesView {
  readonly group: Group;
  /** The dev overlay is on (no-op without the `truth` option). */
  showTruth: boolean;
  /** A new level: forget the last one's kills, states and turns. */
  build(mummies: readonly MummyNow[]): void;
  /** Draw each mummy as the sim reports it (`sim.mummies()`, trap order). */
  update(mummies: readonly MummyNow[], frame: MummyFrame): void;
  /** Mummy `index` entered `state` at level time `atMs` (`mummyState`). */
  stateChanged(index: number, state: MummyState, atMs: number): void;
  /** Mummy `index` died at level time `atMs` (`mummyDied`): its crumble starts there. */
  died(index: number, atMs: number): void;
  /** Drop this level's mummies. Nothing is disposed. */
  teardown(): void;
  /**
   * Mummy `index`'s crown (top of the skull) and the midpoint of its eyes in world space,
   * read off the skeleton (ticket 12's pops and edge markers); null unless it was drawn
   * alive on the last update.
   */
  anchors(index: number): MummyAnchors | null;
  /** Slot `index`'s pose on the last update. */
  pose(index: number): MummyPose | null;
}

export interface MummiesViewOptions {
  /** Add the dev contact circles (dev builds only). */
  truth?: boolean;
}

/** The rim's uniforms, shared by one mummy's materials and driven from `look`. */
interface RimUniforms {
  rimColor: { value: ReturnType<typeof color> };
  rimStrength: { value: number };
  rimPower: { value: number };
}

/** A view-space fresnel rim added to a standard material's emissive (Pip's, minus the flash). */
function addRim(material: MeshStandardMaterial, rim: RimUniforms): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, rim);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;\nuniform float rimPower;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          'float rimFresnel = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );',
          'totalEmissiveRadiance += rimColor * rimStrength * pow( rimFresnel, rimPower );',
        ].join('\n'),
      );
  };
  material.customProgramCacheKey = () => 'mummy-rim';
}

/** The contact circle: a flat band whose outer edge is the 0.8 m contact distance. */
const CONTACT = 2 * BODY_CAPSULE.radius;
const RING = new RingGeometry(CONTACT - 0.05, CONTACT, 48)
  .rotateX(-Math.PI / 2)
  .translate(0, 0.03, 0);

function newCircle(name: string): Mesh {
  const ring = new Mesh(RING, TRUTH_MATERIAL);
  ring.name = name;
  ring.visible = false;
  return ring;
}

const CURSE = color('CURSE');

/** One character slot and its per-level state. */
interface Slot {
  holder: Group;
  body: Object3D;
  blob: Mesh<PlaneGeometry, MeshBasicMaterial>;
  mixer: AnimationMixer;
  actions: Record<MummyClip, AnimationAction>;
  materials: MeshStandardMaterial[];
  eyes: MeshStandardMaterial[];
  rim: RimUniforms;
  headBone: Object3D;
  crownLocal: Vector3;
  eyeLocal: Vector3;
  warming: boolean;
  /** Drawn on the last update. */
  shown: boolean;
  /** Drawn alive on the last update (it has anchors). */
  anchored: boolean;
  // Per level:
  state: MummyState | null;
  enteredAt: number;
  /** Level time it stopped stepping (null mid-step). */
  standSince: number | null;
  clip: MummyClip;
  prev: { clip: MummyClip; time: number } | null;
  switchAt: number;
  turn: Turn | null;
  targetYaw: number;
  pose: MummyPose;
}

const zeroClips = (): Record<MummyClip, number> => ({
  idle: 0,
  walk: 0,
  chase: 0,
  alert: 0,
  search: 0,
});

function newSlot(character: Character, i: number, blobMap: MeshBasicMaterial['alphaMap']): Slot {
  const body = character.root;
  body.name = 'mummy_body';
  const holder = new Group();
  holder.name = `mummy_${i}`;
  const rim: RimUniforms = {
    rimColor: { value: color('CURSE_DARK') },
    rimStrength: { value: look.mummy.rimStrength },
    rimPower: { value: look.mummy.rimPower },
  };
  const materials: MeshStandardMaterial[] = [];
  const eyes: MeshStandardMaterial[] = [];
  const eyeBounds: Vector3[] = [];
  let top = -Infinity;
  body.updateWorldMatrix(true, true);
  body.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.frustumCulled = false; // a skinned bound would be computed once, in one pose
    // Clone: the parse is cached and shared; the rim and eye glow belong to this slot.
    const own = (mesh.material as Material).clone() as MeshStandardMaterial;
    addRim(own, rim);
    mesh.material = own;
    materials.push(own);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox?.clone().applyMatrix4(mesh.matrixWorld);
    if (box) top = Math.max(top, box.max.y);
    if (own.name === 'CURSE') {
      eyes.push(own);
      if (box) eyeBounds.push(box.getCenter(new Vector3()));
    }
  });
  if (eyes.length === 0) throw new Error(`${MUMMY_MODEL}.glb has no CURSE eyes`);
  const headBone = body.getObjectByName('head');
  if (!headBone) throw new Error(`${MUMMY_MODEL}.glb has no "head" bone`);
  // In the rest pose (the instance at the origin): the eyes' centre, and the crown above
  // the head bone, carried in the head bone's frame so they follow every clip.
  const eyeRest = eyeBounds
    .reduce((a, b) => a.add(b), new Vector3())
    .divideScalar(Math.max(1, eyeBounds.length));
  const headRest = headBone.getWorldPosition(new Vector3());
  const eyeLocal = headBone.worldToLocal(eyeRest.clone());
  const crownLocal = headBone.worldToLocal(new Vector3(headRest.x, top, headRest.z));

  const blob = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      color: color('INK'),
      alphaMap: blobMap,
      transparent: true,
      depthWrite: false,
      opacity: look.mummy.blobOpacity,
    }),
  );
  blob.name = 'mummy_blob';
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = BLOB_LIFT;
  blob.frustumCulled = false;
  holder.add(blob, body);

  const mixer = new AnimationMixer(body);
  const action = (name: MummyClip): AnimationAction => {
    const clip = AnimationClip.findByName(character.clips as AnimationClip[], name);
    if (!clip) throw new Error(`${MUMMY_MODEL}.glb has no "${name}" clip`);
    const a = mixer.clipAction(clip);
    a.play();
    a.setEffectiveWeight(0);
    return a;
  };
  const actions = {
    idle: action('idle'),
    walk: action('walk'),
    chase: action('chase'),
    alert: action('alert'),
    search: action('search'),
  };
  actions.idle.setEffectiveWeight(1);
  mixer.update(0);

  const slot: Slot = {
    holder,
    body,
    blob,
    mixer,
    actions,
    materials,
    eyes,
    rim,
    headBone,
    crownLocal,
    eyeLocal,
    warming: true,
    shown: false,
    anchored: false,
    state: null,
    enteredAt: 0,
    standSince: -Infinity,
    clip: 'idle',
    prev: null,
    switchAt: -Infinity,
    turn: null,
    targetYaw: 0,
    pose: {
      clip: 'idle',
      weights: { ...zeroClips(), idle: 1 },
      times: zeroClips(),
      yaw: 0,
      eyeGlow: 0,
      visible: false,
    },
  };

  // Warm: drawn once at zero scale (every program, the geometry and the skeleton texture
  // upload while the iris is shut), then shown only when a level uses the slot.
  holder.scale.setScalar(0);
  const pending = new Set<Mesh>();
  holder.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    pending.add(mesh);
    mesh.onAfterRender = () => {
      if (!pending.delete(mesh) || pending.size > 0) return;
      slot.warming = false;
      holder.traverse((m) => delete (m as Partial<Mesh>).onAfterRender); // back to the prototype's no-op
      holder.visible = slot.shown;
    };
  });
  return slot;
}

/** Forget a slot's level. */
function resetSlot(s: Slot): void {
  s.state = null;
  s.enteredAt = 0;
  s.standSince = -Infinity; // it has stood since before the level: idle until its first step
  s.clip = 'idle';
  s.prev = null;
  s.switchAt = -Infinity;
  s.turn = null;
  s.shown = false;
  s.anchored = false;
  s.holder.visible = s.warming;
  if (s.warming) s.holder.scale.setScalar(0);
}

/** Progress along the step at the drawn position (the sim's own `progress` is per tick). */
function stepProgress(now: MummyNow, at: WorldXZ): number {
  if (now.from.col === now.to.col && now.from.row === now.to.row) return 1;
  const a = tileToWorld(now.from.col, now.from.row);
  return clamp01(Math.hypot(at.x - a.x, at.z - a.z) / TILE_SIZE);
}

const NO_SIDESTEP: Sidestep = { x: 0, z: 0, yaw: 0 };

/**
 * A mummy as the sidestep sees it: its drawn sim position, and its direction of travel (the
 * step's; its facing when standing). Live means alive: a crumbling mummy takes no part.
 */
const sidestepInput =
  (frame: MummyFrame) =>
  (now: MummyNow): SidestepMummy => {
    const { x, z } = frame.position(now.index);
    let dx = now.to.col - now.from.col;
    let dz = now.to.row - now.from.row;
    if (dx === 0 && dz === 0) ({ dCol: dx, dRow: dz } = DIR_DELTA[now.facing]);
    const len = Math.hypot(dx, dz);
    return { x, z, state: now.state, dirX: dx / len, dirZ: dz / len, live: now.alive };
  };

export function createMummiesView(
  characters: readonly Character[],
  opts: MummiesViewOptions = {},
): MummiesView {
  const { truth = false } = opts;
  if (characters.length < MUMMY_CAPACITY) {
    throw new Error(`the mummies view needs ${MUMMY_CAPACITY} characters`);
  }
  const group = new Group();
  group.name = 'mummies_view';
  const bodies = new Group();
  bodies.name = 'mummies';
  const blobAlpha = blobTexture(look.mummy.blobFalloff);
  const slots = characters.slice(0, MUMMY_CAPACITY).map((c, i) => newSlot(c, i, blobAlpha.texture));
  bodies.add(...slots.map((s) => s.holder));
  const circles = truth
    ? Array.from({ length: MUMMY_CAPACITY }, (_, i) => newCircle(`mummy_contact_${i}`))
    : [];
  // The circle's program is the truth slab's, warmed by the flames view; draw one anyway.
  const warmCircle = truth ? newCircle('mummy_contact_prototype') : null;
  if (warmCircle) {
    warmCircle.visible = true;
    warmCircle.scale.setScalar(0);
    warmCircle.frustumCulled = false;
    warmCircle.onAfterRender = () => (warmCircle.visible = false);
  }
  group.add(bodies, ...circles, ...(warmCircle ? [warmCircle] : []));

  /** Kill times (level ms) by mummy index, this level. */
  let diedAt = new Map<number, number>();
  /** State entry times from `mummyState`, by index, this level. */
  let entered = new Map<number, { state: MummyState; atMs: number }>();
  const scratch = new Vector3();

  const hideSlot = (s: Slot) => {
    s.shown = false;
    s.anchored = false;
    s.pose.visible = false;
    s.holder.visible = s.warming;
    if (s.warming) s.holder.scale.setScalar(0);
  };

  const clipTime = (s: Slot, clip: MummyClip, now: MummyNow, at: WorldXZ, t: number): number => {
    const duration = s.actions[clip].getClip().duration;
    switch (clip) {
      case 'walk':
      case 'chase':
        return gaitTime(now.from, now.to, stepProgress(now, at), duration);
      case 'alert':
        return Math.min(Math.max(0, t - s.enteredAt) / 1000, duration);
      case 'search': {
        const u = Math.max(0, t - s.enteredAt) / 1000 / duration;
        return (u - Math.floor(u)) * duration;
      }
      case 'idle': {
        const u = Math.max(0, t) / 1000 / duration;
        return (u - Math.floor(u)) * duration;
      }
    }
  };

  /** Draws slot `s` but its eyes, which wait for the crowd (`drawEyes`). */
  const drawSlot = (s: Slot, now: MummyNow, frame: MummyFrame, side: Sidestep): EyeDraw => {
    const m = look.mummy;
    const t = frame.levelMs;
    const at = frame.position(now.index);

    // State entry: the sim's event time when it has one, else this frame.
    if (now.state !== s.state) {
      const e = entered.get(now.index);
      s.enteredAt = e && e.state === now.state ? e.atMs : t;
      const wasNull = s.state === null;
      s.state = now.state;
      if (now.state === 'alert' && frame.hero && !wasNull) {
        s.targetYaw = yawToward(at, frame.hero);
        if (s.turn) s.turn = turnTo(s.turn, s.targetYaw, s.enteredAt, m.alertTurnMs);
      }
    }

    // Facing: the sim's, except through the alert (turned to the hero above).
    if (s.turn === null) {
      s.targetYaw = facingYaw(now.facing);
      s.turn = { from: s.targetYaw, delta: 0, startMs: t, durationMs: 0 };
    } else if (now.alive && now.state !== 'alert') {
      const want = facingYaw(now.facing);
      if (Math.abs(shortest(want, s.targetYaw)) > 1e-9) {
        s.targetYaw = want;
        s.turn = turnTo(s.turn, want, t, m.turnMs);
      }
    }
    const yaw = yawAt(s.turn, t);

    // Clip: what the state plays, crossfading on a change.
    const moving = now.from.col !== now.to.col || now.from.row !== now.to.row;
    if (moving) s.standSince = null;
    else if (s.standSince === null) s.standSince = t;
    const standing = s.standSince === null ? 0 : t - s.standSince;
    const clip = now.alive ? clipFor(now.state, standing) : s.clip;
    if (clip !== s.clip) {
      s.prev = { clip: s.clip, time: s.actions[s.clip].time };
      s.switchAt = t;
      s.clip = clip;
    }
    const fade = m.fadeMs > 0 ? clamp01((t - s.switchAt) / m.fadeMs) : 1;
    const weights = zeroClips();
    const times = zeroClips();
    weights[clip] = fade;
    times[clip] = clipTime(s, clip, now, at, t);
    if (s.prev && fade < 1) {
      weights[s.prev.clip] += 1 - fade;
      if (s.prev.clip !== clip) times[s.prev.clip] = s.prev.time;
    }
    for (const name of MUMMY_CLIPS) {
      const a = s.actions[name];
      a.time = times[name];
      a.setEffectiveWeight(weights[name]);
    }
    s.mixer.update(0);

    // Eyes, the crumble and the rest of the look.
    let glow = eyeGlow(now.state, t - s.enteredAt);
    let crumble: Crumble = { squash: 1, sink: 0, eyes: 1, visible: true };
    if (!now.alive) {
      const killedAt = diedAt.get(now.index);
      if (killedAt === undefined) {
        crumble = crumbleAt(Infinity);
      } else {
        crumble = crumbleAt(t - killedAt);
        glow = eyeGlow(now.state, killedAt - s.enteredAt);
      }
    }
    for (const mat of s.materials) mat.roughness = m.roughness;
    s.rim.rimStrength.value = m.rimStrength;
    s.rim.rimPower.value = m.rimPower;
    s.blob.scale.setScalar(2 * m.blobRadius * crumble.squash);
    s.blob.material.opacity = m.blobOpacity * crumble.eyes;

    s.holder.position.set(at.x + side.x, 0, at.z + side.z);
    s.holder.scale.setScalar(1);
    s.body.rotation.y = yaw + side.yaw;
    s.body.position.y = -crumble.sink;
    s.body.scale.set(1, crumble.squash, 1);
    s.shown = crumble.visible;
    s.anchored = crumble.visible && now.alive;
    s.holder.visible = crumble.visible || s.warming;
    if (!crumble.visible && s.warming) s.holder.scale.setScalar(0);
    s.pose = {
      clip,
      weights,
      times,
      yaw: yaw + side.yaw,
      eyeGlow: 0 /* drawEyes */,
      visible: crumble.visible,
    };
    return { slot: s, glow, alive: now.alive, left: crumble.eyes };
  };

  const worldPoint = (s: Slot, local: Vector3): Point3 => {
    const p = s.headBone.localToWorld(scratch.copy(local));
    return { x: p.x, y: p.y, z: p.z };
  };

  return {
    group,
    showTruth: false,
    build() {
      this.teardown();
    },
    update(mummies, frame) {
      blobAlpha.paint(look.mummy.blobFalloff);
      const n = Math.min(mummies.length, MUMMY_CAPACITY);
      const eyes: EyeDraw[] = [];
      const sides = sidesteps(mummies.slice(0, n).map(sidestepInput(frame)), look.mummy);
      for (let i = 0; i < MUMMY_CAPACITY; i++) {
        const s = slots[i];
        const now = i < n ? mummies[i] : undefined;
        const circle = circles[i];
        if (!s) continue;
        if (!now) {
          hideSlot(s);
          if (circle) circle.visible = false;
          continue;
        }
        eyes.push(drawSlot(s, now, frame, sides[i] ?? NO_SIDESTEP));
        if (circle) {
          const { x, z } = frame.position(now.index);
          circle.visible = this.showTruth && now.alive;
          circle.position.set(x, 0, z);
        }
      }
      drawEyes(eyes);
    },
    stateChanged(index, state, atMs) {
      entered.set(index, { state, atMs });
    },
    died(index, atMs) {
      diedAt.set(index, atMs);
    },
    teardown() {
      for (const s of slots) resetSlot(s);
      for (const circle of circles) circle.visible = false;
      diedAt = new Map();
      entered = new Map();
    },
    anchors(index) {
      const s = slots[index];
      if (!s?.anchored) return null;
      s.headBone.updateWorldMatrix(true, false);
      return { head: worldPoint(s, s.crownLocal), eyes: worldPoint(s, s.eyeLocal) };
    },
    pose(index) {
      const s = slots[index];
      if (!s) return null;
      return {
        ...s.pose,
        weights: { ...s.pose.weights },
        times: { ...s.pose.times },
      };
    },
  };
}
