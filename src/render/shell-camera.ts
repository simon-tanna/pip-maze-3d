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
 * Ticket 07 laid the plumbing. The title shot (`player`, `title`, and an `entering` that
 * leads to either) and the crane (`descending`) are ticket 11's; the push-in (`win`,
 * `closing`) is ticket 12's. Every other state has no move, so the rig's pose stands.
 */
import type { PerspectiveCamera } from 'three';
import { look } from './look';
import type { WorldXZ } from '@core/grid';
import { inShell } from '@game/state';
import type { EntersTo, MachineState } from '@game/state';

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

/** `look.shell`'s values. */
type ShellLook = typeof look.shell;

/** The title shot's and the crane's values (`look.shell`). */
export type TitleLook = Pick<
  ShellLook,
  'titleUp' | 'titleBack' | 'titleSide' | 'titleDrift' | 'titleDriftS' | 'craneMs'
>;

/** The push-in's values (`look.shell`). */
export type PushLook = Pick<ShellLook, 'pushBack' | 'pushUp' | 'pushLookY' | 'pushMs'>;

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
 * The crane (`descending`): from `from` (the camera's pose as `descending` began, captured
 * once by the move) to the rig's pose, position and target both (its camera position; its
 * focus on the floor), ease-out cubic over `craneMs`. It cuts under reduced motion.
 */
export function cranePose(
  from: CameraPose,
  shot: ShellShot,
  s: Pick<TitleLook, 'craneMs'>,
): CameraPose {
  const to: CameraPose = {
    position: { ...shot.rig.position },
    target: { x: shot.rig.focus.x, y: 0, z: shot.rig.focus.z },
  };
  if (shot.reduced || s.craneMs <= 0) return to;
  const u = easeOut((shot.t - shot.sinceMs) / s.craneMs);
  return {
    position: lerp3(from.position, to.position, u),
    target: lerp3(from.target, to.target, u),
  };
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
  s: PushLook,
): CameraPose {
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
    return pushPose(from, shot.hero, shot.t - (since ?? shot.sinceMs), shot.reduced, look.shell);
  };
}

/**
 * The crane as the move for `descending` (spec: Camera → Crane). On its first frame (a new
 * `descending`) it captures the camera's pose once: `current()`, the pose the shell camera
 * last wrote (the title shot), or, with none, the title shot as `descending` began. So
 * `look.shell` edits mid-crane never move its start.
 */
function crane(current: () => CameraPose | null): ShellMove {
  let since: number | null = null;
  let from: CameraPose | null = null;
  return (shot) => {
    if (!from || shot.sinceMs !== since) {
      since = shot.sinceMs;
      from = current() ?? titlePose({ ...shot, t: shot.sinceMs }, look.shell);
    }
    return cranePose(from, shot, look.shell);
  };
}

/** The title shot as a move (ticket 11): live `look.shell`, so panel edits show at once. */
const titleMove: ShellMove = (shot) => titlePose(shot, look.shell);

/**
 * One camera's moves. A move may keep state (the push-in's and the crane's captures), so
 * each camera has its own. They share the last pose any of them returned: the crane starts
 * from it.
 */
export function shellMoves(): ShellMoves {
  let last: CameraPose | null = null;
  const remember =
    (move: ShellMove): ShellMove =>
    (shot) => {
      const pose = move(shot);
      if (pose) last = pose;
      return pose;
    };
  const push = remember(pushIn());
  const title = remember(titleMove);
  return {
    // Ticket 11: the title shot and the crane.
    player: title,
    title,
    entering: (shot) => (shot.entersTo && inShell(shot.entersTo) ? title(shot) : null),
    descending: remember(crane(() => last)),
    // Ticket 12: the push-in.
    win: push,
    closing: push,
  };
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
