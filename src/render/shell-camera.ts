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
 * Ticket 07 lays the plumbing: no state has a move yet, so the rig's pose always stands.
 * The title shot (`player`, `title`, and an `entering` that leads to either) and the crane
 * (`descending`) come in ticket 11, the push-in (`win`, `closing`) in ticket 12.
 */
import type { PerspectiveCamera } from 'three';
import type { WorldXZ } from '@core/grid';
import type { MachineState } from '@game/state';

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
  reduced: boolean;
}

/** A camera pose: where it stands and the point it looks at. */
export interface CameraPose {
  position: Point3;
  target: Point3;
}

/** One state's move: a pose, or null for "no override" (the rig's pose stands). */
export type ShellMove = (shot: ShellShot) => CameraPose | null;

/** The moves, by state. Empty until tickets 11 and 12 fill them. */
const MOVES: Partial<Record<MachineState, ShellMove>> = {};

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
