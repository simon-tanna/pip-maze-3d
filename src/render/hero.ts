/**
 * The hero view: Pip (`characters/pip.glb`, ticket 10), a skinned character with the clips
 * `idle`, `walk` and `win`.
 *
 * - It draws the simulation's interpolated position and turns to each new facing by the
 *   shortest arc over `look.hero.turnMs` of render time. The turn is render-only: the
 *   simulation's facing changes instantly at step start.
 * - The mixer runs on simulation time: each frame advances it to the `timeMs` it is given
 *   (`sim.timeAt(alpha)`), so it pauses, replays and freezes with the simulation. It holds
 *   the death pose while `fallen` (kill → respawn at `DEATH_TIMING.gone`); on the respawn
 *   it cuts straight to idle, so the start tile never shows the death pose.
 * - `walk` plays while `moving`, one full cycle per two tiles (one footfall per tile). The
 *   simulation keeps `moving` true across chained steps, so the walk never blends to idle
 *   between them; starting and stopping crossfade over `look.hero.fadeMs`. The clips own
 *   the bob and squash: code adds no procedural squash.
 * - A soft `INK` blob shadow sits under the feet, and every Pip material carries a `CREAM`
 *   fresnel rim (emissive, below the bloom threshold).
 * - Death (ticket 15, v2 `hero.die` / `respawn` / `setInvulnerable`), timed from the sim's
 *   `heroDiedAt()` and `DEATH_TIMING`, never by the view: a `CREAM` emissive hit flash,
 *   a knockback opposite the facing, a collapse that ends exactly at `gone`, then the
 *   respawn pop from `gone`. Through grace the hero's meshes (never a node with a light
 *   under it) toggle every `flickerMs`; under reduced motion the rim holds at `graceRim`
 *   instead. The pose is a function of sim time alone, so it freezes, pauses and replays.
 * - Death by mummy (M2 ticket 19, map ticket 09): the view reads the sim's `DeathCause`. A
 *   mummy kill flashes `CURSE` at `look.hero.curseFlash` instead of `CREAM`, and knocks Pip
 *   along `hero − from` (away from the mummy), falling back to opposite-facing when the
 *   centres are within `KNOCKBACK_FALLBACK_M`. The colour is a uniform: no new program.
 * - The Win (M3 ticket 15): while `winning` (the `win` and `closing` states) Pip turns to
 *   face south, toward the push-in's camera (render only; the sim's facing is unchanged),
 *   and crossfades from `idle` to `win` over `look.shell.winCrossfadeMs`. Under reduced
 *   motion it snaps to `win` and holds frame 0. On the next level it cuts straight to idle.
 */
import {
  AnimationClip,
  AnimationMixer,
  DataTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from 'three';
import type {
  AnimationAction,
  Material,
  WebGLProgramParametersWithUniforms,
  MeshStandardMaterial,
} from 'three';
import type { Character } from '@assets/models';
import type { Dir } from '@core/grid-input';
import type { WorldXZ } from '@core/grid';
import { STEP_MS } from '@core/step';
import { clamp01, ease } from '@core/ease';
import { DIR_DELTA } from '@core/grid-input';
import { DEATH_TIMING } from '@game/sim';
import type { DeathCause, Sim } from '@game/sim';
import { look } from './look';
import { color } from './palette';

/** Pip's GLB under public/models (built by blender/scripts/build_pip.py). */
export const HERO_MODEL = 'characters/pip';

/** One full walk cycle (two footfalls) spans two tiles. */
export const WALK_CYCLE_S = (2 * STEP_MS) / 1000;

/** Above the floor and its contact strip (0.01 m), so the blob never z-fights them. */
const BLOB_LIFT = 0.015;

/** `rotation.y` that points the hero's forward (+z) along `dir`. */
export function facingYaw(dir: Dir): number {
  switch (dir) {
    case 'south':
      return 0;
    case 'east':
      return Math.PI / 2;
    case 'north':
      return Math.PI;
    case 'west':
      return -Math.PI / 2;
  }
}

/** `b − a` wrapped to (−π, π]: the shortest signed turn. */
const shortest = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** What the view draws this frame, read from the simulation at `alpha`. */
export interface HeroFrame {
  position: WorldXZ;
  facing: Dir;
  /** Simulation time at this frame's `alpha` (`sim.timeAt(alpha)`), ms. */
  timeMs: number;
  /** A step is under way (stays true across chained steps). */
  moving: boolean;
  /** From a kill until the respawn (`DEATH_TIMING.gone`): the clips freeze. */
  fallen: boolean;
  /** Sim time of this level's latest kill (`sim.heroDiedAt()`), ms; null or absent: none. */
  diedAtMs?: number | null;
  /** What killed the hero (`sim.heroDeathCause()`); null or absent: none, or M1's defaults. */
  cause?: DeathCause | null;
  /** The Win (`win` and `closing`): face south (render only) and play `win`. Absent: false. */
  winning?: boolean;
}

/** The hero frame at `alpha`, read from the simulation (`main.ts` draws exactly this). */
export function heroFrame(sim: Sim, alpha: number): HeroFrame {
  return {
    position: sim.heroPosition(alpha),
    facing: sim.heroFacing(), // held through the death window, like the position
    timeMs: sim.timeAt(alpha),
    moving: sim.heroMoving(),
    fallen: sim.heroFallen(),
    diedAtMs: sim.heroDiedAt(),
    cause: sim.heroDeathCause(),
  };
}

/** The death sequence's pose (ticket 15), for tests and the dev `__game` handle. */
export interface HeroFx {
  /** Hit-flash emissive strength (0 outside the flash). */
  flash: number;
  /** The hit flash's colour: `CURSE` for a mummy kill, else `CREAM` (also at rest). */
  flashColor: FlashColor;
  /** Knockback distance from the death spot, m. */
  knockback: number;
  /** Pip's scale: x is also z (the collapse narrows, the pop grows). */
  scale: { x: number; y: number };
  /** The hero's meshes are drawn (false while gone, and on the grace flicker's off beats). */
  visible: boolean;
  /** The rim strength drawn (boosted through grace under reduced motion). */
  rim: number;
}

export type FlashColor = 'CREAM' | 'CURSE';

/**
 * The hit flash's reduced-motion gate, shared by the `CREAM` and `CURSE` flashes (map ticket
 * 09: the `CURSE` flash gets no rule of its own). M1 ticket 15 left it open whether reduced
 * motion drops the flash; until that sign-off it plays, as M1 shipped.
 */
export const HIT_FLASH: { readonly underReducedMotion: boolean } = { underReducedMotion: true };

/** Centres closer than this (m): a mummy kill's knockback falls back to opposite-facing. */
export const KNOCKBACK_FALLBACK_M = 0.05;

/**
 * The hero's knockback offset, `m` metres from the death spot `hero`. A mummy kill pushes
 * along `hero − from` (away from the mummy); every other cause, and a mummy whose centre is
 * within `KNOCKBACK_FALLBACK_M` of the hero's, pushes opposite `facing`.
 */
export function knockback(
  hero: WorldXZ,
  facing: Dir,
  cause: DeathCause | null | undefined,
  m: number,
): WorldXZ {
  const from = cause?.kind === 'mummy' ? cause.from : undefined;
  if (from) {
    const dx = hero.x - from.x;
    const dz = hero.z - from.z;
    const d = Math.hypot(dx, dz);
    if (d >= KNOCKBACK_FALLBACK_M) return { x: (dx / d) * m, z: (dz / d) * m };
  }
  const { dCol, dRow } = DIR_DELTA[facing];
  return { x: -dCol * m, z: -dRow * m };
}

/** The death-sequence pose at `t` ms after the kill (null: no kill this level). */
function deathPose(
  t: number | null,
  fallen: boolean,
  reduced: boolean,
  cause: DeathCause | null,
  out: HeroFx,
): HeroFx {
  const h = look.hero;
  out.flash = 0;
  out.flashColor = 'CREAM';
  out.knockback = 0;
  out.scale.x = 1;
  out.scale.y = 1;
  out.visible = true;
  out.rim = h.rimStrength;
  if (t === null || t < 0) return out;
  if (t < h.hitFlashMs && (!reduced || HIT_FLASH.underReducedMotion)) {
    const cursed = cause?.kind === 'mummy';
    out.flashColor = cursed ? 'CURSE' : 'CREAM';
    out.flash = cursed ? h.curseFlash : h.hitFlash;
  }
  const { gone, graceMs } = DEATH_TIMING;
  if (fallen) {
    out.knockback =
      h.knockbackM * ease.cubicOut(h.knockbackMs > 0 ? clamp01(t / h.knockbackMs) : 1);
    const u = ease.cubicIn(clamp01((t - (gone - h.collapseMs)) / h.collapseMs));
    out.scale.x = 1 - u;
    out.scale.y = 1 + (h.collapseStretch - 1) * u;
    out.visible = out.scale.x > 0;
    return out;
  }
  const since = t - gone; // respawned: the pop and grace run from `gone`
  if (since < 0) return out;
  if (since < h.popMs) {
    const s = h.popFrom + (1 - h.popFrom) * ease.backOut(since / h.popMs);
    out.scale.x = s;
    out.scale.y = s;
  }
  if (since < graceMs) {
    if (reduced) out.rim = h.graceRim;
    else out.visible = Math.floor(since / h.flickerMs) % 2 === 0;
  }
  return out;
}

export type HeroClip = 'idle' | 'walk' | 'win';

/** The animator's state, for tests and the dev `__game` handle. */
export interface HeroAnim {
  clip: HeroClip;
  idleWeight: number;
  walkWeight: number;
  winWeight: number;
  /** Where the `win` clip is, s (held at 0 under reduced motion). */
  winTime: number;
  /** Position in the walk cycle, 0–1 (0.5 is the second footfall). */
  walkPhase: number;
}

export interface HeroView {
  readonly object: Group;
  update(frame: HeroFrame): void;
  anim(): HeroAnim;
  /** The death sequence's pose on the last update. */
  fx(): HeroFx;
}

export interface HeroViewOptions {
  /** `prefers-reduced-motion`: grace holds a steady rim instead of flickering. */
  reducedMotion?(): boolean;
}

/** The fresnel rim's uniforms, shared by every Pip material and driven from `look`. */
export interface RimUniforms {
  rimColor: { value: ReturnType<typeof color> };
  rimStrength: { value: number };
  rimPower: { value: number };
  /** The death hit flash's strength: emissive over the whole body, not just the rim. */
  hitFlash: { value: number };
  /** The death hit flash's colour (`CREAM`, or `CURSE` for a mummy kill): a uniform, no new program. */
  flashColor: { value: ReturnType<typeof color> };
}

/**
 * Add a view-space fresnel rim to a standard material's emissive. The uniforms object is
 * shared, so one write per frame drives every patched material.
 */
export function addRim(material: MeshStandardMaterial, rim: RimUniforms): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, rim);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;\nuniform float rimPower;\nuniform float hitFlash;\nuniform vec3 flashColor;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          'float rimFresnel = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );',
          'totalEmissiveRadiance += rimColor * ( rimStrength * pow( rimFresnel, rimPower ) ) + flashColor * hitFlash;',
        ].join('\n'),
      );
  };
  material.customProgramCacheKey = () => 'hero-rim';
}

/**
 * A soft radial falloff, `(1 − r)^falloff` (alpha in the green channel, which `alphaMap`
 * reads), linearly filtered and mipmapped so the gradient never stair-steps. `paint`
 * rewrites it in place when the falloff changes (`look.hero.blobFalloff`; the mummy's too).
 */
export function blobTexture(falloff: number, size = 64) {
  const data = new Uint8Array(size * size * 4);
  const texture = new DataTexture(data, size, size);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true; // 64² is a power of two
  const c = (size - 1) / 2;
  let painted: number | null = null;
  const paint = (falloff: number) => {
    if (falloff === painted) return;
    painted = falloff;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const r = Math.hypot(x - c, y - c) / c;
        const a = Math.round(255 * Math.max(0, 1 - r) ** falloff);
        data.set([a, a, a, 255], (y * size + x) * 4);
      }
    }
    texture.needsUpdate = true;
  };
  paint(falloff);
  return { texture, paint };
}

export function createHeroView(character: Character, opts: HeroViewOptions = {}): HeroView {
  const reducedMotion = opts.reducedMotion ?? (() => false);
  const object = new Group();
  object.name = 'hero';

  const pip = character.root;
  pip.name = 'pip';
  const rim: RimUniforms = {
    rimColor: { value: color('CREAM') },
    rimStrength: { value: look.hero.rimStrength },
    rimPower: { value: look.hero.rimPower },
    hitFlash: { value: 0 },
    flashColor: { value: color('CREAM') },
  };
  const flashColors: Record<FlashColor, ReturnType<typeof color>> = {
    CREAM: color('CREAM'),
    CURSE: color('CURSE'),
  };
  const materials: MeshStandardMaterial[] = [];
  /** What the grace flicker toggles: meshes only, never a node that could hold a light. */
  const meshes: Mesh[] = [];
  pip.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    meshes.push(mesh);
    mesh.castShadow = true;
    // Clone: the parse is cached and shared; the rim patch belongs to this view.
    const own = (mesh.material as Material).clone() as MeshStandardMaterial;
    addRim(own, rim);
    mesh.material = own;
    materials.push(own);
  });

  const blobAlpha = blobTexture(look.hero.blobFalloff);
  const blob = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({
      color: color('INK'),
      alphaMap: blobAlpha.texture,
      transparent: true,
      depthWrite: false,
      opacity: look.hero.blobOpacity,
    }),
  );
  blob.name = 'blob';
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = BLOB_LIFT;
  object.add(blob, pip);
  meshes.push(blob);
  const fx: HeroFx = {
    flash: 0,
    flashColor: 'CREAM',
    knockback: 0,
    scale: { x: 1, y: 1 },
    visible: true,
    rim: 0,
  };

  const mixer = new AnimationMixer(pip);
  const action = (name: HeroClip): AnimationAction => {
    const clip = AnimationClip.findByName(character.clips as AnimationClip[], name);
    if (!clip) throw new Error(`${HERO_MODEL}.glb has no "${name}" clip`);
    return mixer.clipAction(clip);
  };
  const idle = action('idle');
  const walk = action('walk');
  const win = action('win');
  walk.setDuration(WALK_CYCLE_S);
  idle.play();
  let current: HeroClip = 'idle';
  const actions = { idle, walk, win };
  let lastMs: number | null = null;
  let wasFallen = false;
  let wasWinning = false;

  const fadeTo = (next: HeroClip, fadeMs = look.hero.fadeMs) => {
    const fade = fadeMs / 1000;
    actions[current].fadeOut(fade);
    // reset() re-enables an action a previous fade-out disabled; it keeps walk's time scale.
    actions[next].reset().setEffectiveWeight(1).fadeIn(fade).play();
    current = next;
  };

  /** What the action contributes to the pose (a stopped or faded-out action gives 0). */
  const weight = (a: AnimationAction) => (a.isRunning() ? a.getEffectiveWeight() : 0);

  let target: Dir | null = null;
  let turn = { from: 0, delta: 0, startMs: 0 };

  return {
    object,
    update({
      position,
      facing,
      timeMs,
      moving,
      fallen,
      diedAtMs = null,
      cause = null,
      winning = false,
    }) {
      const h = look.hero;
      const pose = deathPose(
        diedAtMs === null ? null : timeMs - diedAtMs,
        fallen,
        reducedMotion(),
        cause,
        fx,
      );
      for (const m of materials) m.roughness = h.roughness;
      rim.rimStrength.value = pose.rim;
      rim.rimPower.value = h.rimPower;
      rim.hitFlash.value = pose.flash;
      rim.flashColor.value.copy(flashColors[pose.flashColor]);
      blob.scale.setScalar(2 * h.blobRadius * pose.scale.x); // the footprint follows the pose
      blob.material.opacity = h.blobOpacity;
      blobAlpha.paint(h.blobFalloff);
      pip.scale.set(pose.scale.x, pose.scale.y, pose.scale.x);
      for (const m of meshes) m.visible = pose.visible;

      // Knocked back away from a killing mummy, else opposite the facing it died with
      // (`position` and `facing` hold the death spot and facing until `gone`).
      const push = knockback(position, facing, cause, pose.knockback);
      object.position.set(position.x + push.x, 0, position.z + push.z);
      const face: Dir = winning ? 'south' : facing; // the Win faces the push-in's camera
      if (target === null) {
        turn = { from: facingYaw(face), delta: 0, startMs: timeMs }; // first frame: no turn
      } else if (face !== target) {
        const from = object.rotation.y; // mid-turn re-targets start from where it is
        turn = { from, delta: shortest(from, facingYaw(face)), startMs: timeMs };
      }
      target = face;
      const t = h.turnMs > 0 ? (timeMs - turn.startMs) / h.turnMs : 1;
      object.rotation.y = turn.from + turn.delta * Math.min(Math.max(t, 0), 1);

      // Clips: advance to this frame's simulation time, then switch (the fade starts now).
      const held = winning && reducedMotion(); // the Win's pose holds frame 0
      const dt = lastMs === null || fallen || held ? 0 : Math.max(0, timeMs - lastMs) / 1000;
      lastMs = timeMs;
      if ((wasFallen && !fallen) || (wasWinning && !winning)) {
        // Respawned, or the next level: drop the held pose outright rather than fade out of it.
        mixer.stopAllAction();
        idle.reset().setEffectiveWeight(1).play();
        current = 'idle';
      }
      wasFallen = fallen;
      wasWinning = winning;
      mixer.update(dt);
      if (winning && current !== 'win') {
        if (held) {
          mixer.stopAllAction();
          win.reset().setEffectiveWeight(1).play();
          current = 'win';
        } else fadeTo('win', look.shell.winCrossfadeMs);
        mixer.update(0);
      } else if (!fallen && !winning) {
        const want: HeroClip = moving ? 'walk' : 'idle';
        if (want !== current) {
          fadeTo(want);
          mixer.update(0);
        }
      }
    },
    anim() {
      const phase = walk.time / walk.getClip().duration;
      return {
        clip: current,
        idleWeight: weight(idle),
        walkWeight: weight(walk),
        winWeight: weight(win),
        winTime: win.time,
        walkPhase: phase - Math.floor(phase),
      };
    },
    fx: () => ({ ...fx, scale: { ...fx.scale } }),
  };
}
