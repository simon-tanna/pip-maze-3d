/**
 * The mummy sidestep (M3 ticket 04, settled by the mummies-meet map ticket): two mummies
 * that meet step apart in render only. The sim is untouched (mummies ignore each other,
 * as in v2), and so are the contact kill and the ground-truth overlay; this only says
 * where to draw each body.
 *
 * - **Distance.** A pair under `sidestepReach` apart is weighted by a smoothstep from 0 at
 *   `sidestepReach` to 1 at `sidestepTouch` (`bodiesTouch`).
 * - **Who yields.** Rank chase > alert > search > return > patrol: the lower rank takes
 *   `sidestepMax · w`, the higher keeps its true line; equal ranks take half each.
 * - **Side.** Across the yielder's direction of travel, away from the other's centre; to
 *   its right when the two are exactly in line (so head-on, each passes on its right). Two
 *   equal ranks in line one behind the other would both go right: the second goes left.
 * - **Several pairs.** Offsets sum, clamped to `sidestepMax` (`sidestepChaseMax` for a
 *   chaser, whose sim position is what kills). The shoulder turn is `sidestepYaw` at a full
 *   `sidestepMax` step, in proportion.
 *
 * Pure (no three.js): render code feeds it the interpolated sim positions.
 */
import type { WorldXZ } from '@core/grid';
import type { MummyState } from '@core/mummy-ai';

/** One mummy as the sidestep sees it, at its interpolated sim position (world XZ). */
export interface SidestepMummy extends WorldXZ {
  state: MummyState;
  /** Its direction of travel (its facing when standing), a unit world XZ vector. */
  dirX: number;
  dirZ: number;
  /** Alive and not crumbling: only live mummies take part. */
  live: boolean;
}

/** `look.mummy`'s sidestep values. */
export interface SidestepTunables {
  sidestepReach: number;
  sidestepTouch: number;
  sidestepMax: number;
  sidestepChaseMax: number;
  sidestepYaw: number;
}

/** A body's drawn offset from its sim position (world XZ, m) and its shoulder turn (rad). */
export interface Sidestep extends WorldXZ {
  yaw: number;
}

/** Who keeps the line: the higher rank. */
const RANK: Readonly<Record<MummyState, number>> = {
  patrol: 0,
  return: 1,
  search: 2,
  alert: 3,
  chase: 4,
};

/** A pair's weight at distance `d`: 0 at `reach`, 1 at `touch` and closer, smoothstepped. */
function weight(d: number, reach: number, touch: number): number {
  if (d <= touch) return 1;
  const t = Math.min(1, Math.max(0, (reach - d) / (reach - touch)));
  return t * t * (3 - 2 * t);
}

/** Each mummy's sidestep, in input order. */
export function sidesteps(mummies: readonly SidestepMummy[], tune: SidestepTunables): Sidestep[] {
  const out: Sidestep[] = mummies.map(() => ({ x: 0, z: 0, yaw: 0 }));
  for (let i = 0; i < mummies.length; i++) {
    for (let j = i + 1; j < mummies.length; j++) {
      const a = mummies[i];
      const b = mummies[j];
      if (!a?.live || !b?.live) continue;
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (!(d < tune.sidestepReach)) continue;
      const w = weight(d, tune.sidestepReach, tune.sidestepTouch);
      const ra = RANK[a.state];
      const rb = RANK[b.state];
      if (ra !== rb) {
        const [yielder, other, k] = ra < rb ? [a, b, i] : [b, a, j];
        add(out[k], away(yielder, other), tune.sidestepMax * w);
        continue;
      }
      const half = (tune.sidestepMax * w) / 2;
      const sideA = away(a, b);
      // Both in line: head-on, the flip is b's own right anyway; one behind the other, both
      // rights are the same side, so b takes the other and they still part.
      const sideB = sideA.inLine && away(b, a).inLine ? flip(sideA) : away(b, a);
      add(out[i], sideA, half);
      add(out[j], sideB, half);
    }
  }
  for (const [k, o] of out.entries()) {
    const self = mummies[k];
    if (!self) continue;
    const limit = self.state === 'chase' ? tune.sidestepChaseMax : tune.sidestepMax;
    const len = Math.hypot(o.x, o.z);
    if (len > limit) {
      o.x *= limit / len;
      o.z *= limit / len;
    }
    // The shoulder turn: towards the side it steps (a positive yaw turns a body left), in
    // proportion to the step.
    const right = o.x * -self.dirZ + o.z * self.dirX;
    if (right !== 0 && tune.sidestepMax > 0) o.yaw = (-tune.sidestepYaw * right) / tune.sidestepMax;
  }
  return out;
}

/** A unit world XZ direction, and whether it came from the in-line rule. */
interface Side extends WorldXZ {
  inLine: boolean;
}

/** Under this lateral distance (m) two centres count as exactly in line. */
const IN_LINE = 1e-9;

/**
 * Across `self`'s travel, away from `other`'s centre; to its right when they are exactly in
 * line (head-on or one behind the other).
 */
function away(self: SidestepMummy, other: SidestepMummy): Side {
  // The right: forward (x, z) turned a quarter clockwise seen from above (north is −z), so
  // facing north it is east.
  const rx = -self.dirZ;
  const rz = self.dirX;
  const lateral = (other.x - self.x) * rx + (other.z - self.z) * rz;
  const inLine = Math.abs(lateral) < IN_LINE;
  const s = !inLine && lateral > 0 ? -1 : 1;
  return { x: rx * s, z: rz * s, inLine };
}

const flip = (side: Side): Side => ({ x: -side.x, z: -side.z, inLine: side.inLine });

function add(into: Sidestep | undefined, side: Side, step: number): void {
  if (!into) return;
  into.x += side.x * step;
  into.z += side.z * step;
}
