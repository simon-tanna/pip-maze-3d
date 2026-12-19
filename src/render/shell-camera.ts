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
 * Ticket 07 laid the plumbing. The push-in (`win`, `closing`) is ticket 12's; the title shot
 * (`player`, `title`, and an `entering` that leads to either) and the crane (`descending`)
 * are ticket 11's. Every other state has no move, so the rig's pose stands.
 */
import type { PerspectiveCamera } from 'three';
import { look } from './look';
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

/** The moves, by state. */
export type ShellMoves = Partial<Record<MachineState, ShellMove>>;

/** Ease-out cubic over `u` in [0, 1] (clamped). */
function easeOut(u: number): number {
  const k = Math.min(1, Math.max(0, u));
  return 1 - (1 - k) ** 3;
}

function lerp3(a: Point3, b: Point3, k: number): Point3 {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
}

/**
 * The push-in's pose `elapsedMs` into the Win (spec: Camera → Push-in): from `from` (the
 * rig's pose as the Win began) to `pushBack` m south of and `pushUp` m over the hero,
 * looking at `pushLookY` over it, with an ease-out cubic over `pushMs`. A cut under reduced
 * motion. Steep, near overhead, because a lower one is blocked by the corridor walls at a
 * dead-end chest. The FOV stays the rig's.
 */
export function pushPose(
  from: CameraPose,
  hero: WorldXZ,
  elapsedMs: number,
  reduced: boolean,
): CameraPose {
  const s = look.shell;
  const k = reduced || s.pushMs <= 0 ? 1 : easeOut(elapsedMs / s.pushMs);
  const position = { x: hero.x, y: s.pushUp, z: hero.z + s.pushBack };
  const target = { x: hero.x, y: s.pushLookY, z: hero.z };
  return { position: lerp3(from.position, position, k), target: lerp3(from.target, target, k) };
}

/**
 * The push-in as a move for `win` and `closing`. It captures the rig's pose once, on the
 * Win's first frame (the chest shake has ended by then, so the pose is still), and times
 * the push from the Win's start, so a key mid-push lets it run on through `closing`.
 */
function pushIn(): ShellMove {
  let since: number | null = null;
  let from: CameraPose | null = null;
  return (shot) => {
    if (!from || (shot.state === 'win' && shot.sinceMs !== since)) {
      since = shot.sinceMs;
      const { position, focus } = shot.rig;
      from = {
        position: { x: position.x, y: position.y, z: position.z }, // a copy: it's the camera's own
        target: { x: focus.x, y: 0, z: focus.z },
      };
    }
    return pushPose(from, shot.hero, shot.t - (since ?? shot.sinceMs), shot.reduced);
  };
}

/** One camera's moves. A move may keep state (the push-in's capture), so each camera has its own. */
export function shellMoves(): ShellMoves {
  const push = pushIn();
  return { win: push, closing: push };
}

/** The pose the shell camera wants for `shot`, or null when the rig's pose stands. */
export function shellPose(shot: ShellShot, moves: ShellMoves = shellMoves()): CameraPose | null {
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
  moves: ShellMoves = shellMoves(),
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
