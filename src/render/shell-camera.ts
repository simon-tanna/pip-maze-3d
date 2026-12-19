/**
 * The shell camera (spec: The shell → Camera): writes over the chase rig's pose in the
 * shell's states. The rig (`camera-rig.ts`) still updates every frame; `main.ts`'s `sync`
 * calls this immediately after it, so everything after (the HUD, the marks, the iris) sees
 * the final pose.
 *
 * It dispatches on the machine state to one move per state. A move is pure maths over a
 * `ShellShot` (the hero, the rig's pose and focus, sim time, the state's start, reduced
 * motion; `look.shell` for its values), so it's unit-tested in Node. Time is sim time, never
 * `performance.now`, so `pause()`/`advance()` drive it and a move ends exactly when its state
 * does.
 *
 * Ticket 11 fills the title shot (`player`, `title`, and an `entering` that leads to
 * either) and the crane (`descending`); the push-in (`win`, `closing`) comes in ticket 12.
 * Every other state has no move, so the rig's pose stands.
 */
import type { PerspectiveCamera } from 'three';
import type { WorldXZ } from '@core/grid';
import type { EntersTo, MachineState } from '@game/state';
import { look } from '@render/look';

/** A world point, m. */
export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** Everything a move reads, all in sim time. */
export interface ShellShot {
  state: MachineState;
  /** Render time, sim ms (`sim.timeAt(alpha)`). */
  t: number;
  /** When the current state began, sim ms (the director's `stateSinceMs`). */
  sinceMs: number;
  /** The hero's interpolated position. */
  hero: WorldXZ;
  /** The chase rig's pose this frame: its camera position and the focus it looks at. */
  rig: { position: Point3; focus: WorldXZ };
  /** Where an `entering` leads (the director's `entersTo`; null outside `entering`). */
  entersTo: EntersTo | null;
  reduced: boolean;
}

/** A camera pose: where it stands and the point it looks at. */
export interface CameraPose {
  position: Point3;
  target: Point3;
}

/** One state's move: a pose, or null for "no override" (the rig's pose stands). */
export type ShellMove = (shot: ShellShot) => CameraPose | null;

/** The title shot's and the crane's values (`look.shell`). */
export interface TitleLook {
  titleUp: number;
  titleBack: number;
  titleSide: number;
  titleDrift: number;
  titleDriftS: number;
  craneMs: number;
}

/** Ease-out cubic over [0, 1], clamped. */
function easeOut(u: number): number {
  return 1 - (1 - Math.min(Math.max(u, 0), 1)) ** 3;
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/**
 * The title shot: high, south and west of Pip so Pip sits right of the text column,
 * drifting sideways on a sine of sim time (none under reduced motion). The target drifts
 * half as far, a metre north of Pip on the floor.
 */
export function titlePose(shot: ShellShot, s: TitleLook): CameraPose {
  const drift = shot.reduced
    ? 0
    : s.titleDrift * Math.sin((2 * Math.PI * (shot.t / 1000)) / s.titleDriftS);
  const x = shot.hero.x - s.titleSide;
  return {
    position: { x: x + drift, y: s.titleUp, z: shot.hero.z + s.titleBack },
    target: { x: x + drift / 2, y: 0, z: shot.hero.z - 1 },
  };
}

/**
 * The crane (`descending`): from the title shot as `descending` began (Pip stands still in
 * the shell, so that pose is fixed from the state's start) to the rig's pose, position and
 * target both (its camera position; its focus on the floor), ease-out cubic over `craneMs`.
 * It cuts under reduced motion.
 */
export function cranePose(shot: ShellShot, s: TitleLook): CameraPose {
  const to: CameraPose = {
    position: { ...shot.rig.position },
    target: { x: shot.rig.focus.x, y: 0, z: shot.rig.focus.z },
  };
  if (shot.reduced || s.craneMs <= 0) return to;
  const u = easeOut((shot.t - shot.sinceMs) / s.craneMs);
  const from = titlePose({ ...shot, t: shot.sinceMs }, s);
  const mix = (a: Point3, b: Point3): Point3 => ({
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
    z: lerp(a.z, b.z, u),
  });
  return { position: mix(from.position, to.position), target: mix(from.target, to.target) };
}

/** The title shot's move (ticket 11): live `look.shell`, so panel edits show at once. */
const titleMove: ShellMove = (shot) => titlePose(shot, look.shell);

/** The moves, by state. */
const MOVES: Partial<Record<MachineState, ShellMove>> = {
  // Ticket 11: the title shot and the crane.
  player: titleMove,
  title: titleMove,
  entering: (shot) =>
    shot.entersTo === 'player' || shot.entersTo === 'title' ? titleMove(shot) : null,
  descending: (shot) => cranePose(shot, look.shell),
};

/** The pose the shell camera wants for `shot`, or null when the rig's pose stands. */
export function shellPose(
  shot: ShellShot,
  moves: Partial<Record<MachineState, ShellMove>> = MOVES,
): CameraPose | null {
  return moves[shot.state]?.(shot) ?? null;
}

export interface ShellCamera {
  /**
   * Write `shot`'s pose over the rig's, if its state has one, and refresh the camera's
   * world matrix (the HUD's and iris's projector doesn't refresh it itself). True when it
   * wrote a pose.
   */
  update(shot: ShellShot): boolean;
  /** Whether the last update wrote a pose (the dev handle reads it). */
  readonly overriding: boolean;
}

export function createShellCamera(
  camera: PerspectiveCamera,
  moves: Partial<Record<MachineState, ShellMove>> = MOVES,
): ShellCamera {
  let overriding = false;
  return {
    get overriding() {
      return overriding;
    },
    update(shot) {
      const pose = shellPose(shot, moves);
      overriding = pose !== null;
      if (!pose) return false;
      camera.position.set(pose.position.x, pose.position.y, pose.position.z);
      camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
      camera.updateMatrixWorld();
      return true;
    },
  };
}
