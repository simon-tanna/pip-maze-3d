import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { MachineState } from '@game/state';
import { createCameraRig } from '@render/camera-rig';
import { look } from '@render/look';
import {
  cranePose,
  createShellCamera,
  shellMoves,
  shellPose,
  titlePose,
} from '@render/shell-camera';
import type { CameraPose, ShellShot } from '@render/shell-camera';

/** The states no shell move ever overrides: the rig's pose stands. */
const STATES: readonly MachineState[] = ['loading', 'building', 'playing', 'leaving', 'failed'];

/** The spec's preset, fixed here so a panel tweak never moves these numbers. */
const S = {
  titleUp: 16,
  titleBack: 10,
  titleSide: 5,
  titleDrift: 3,
  titleDriftS: 24,
  craneMs: 900,
};

function shot(state: MachineState): ShellShot {
  return {
    state,
    t: 1234,
    sinceMs: 1000,
    hero: { x: 3, z: 5 },
    rig: { position: { x: 3, y: 9, z: 12 }, focus: { x: 3, z: 5 } },
    entersTo: null,
    reduced: false,
  };
}

/** A shot of the hero at (3, 5), the rig at (3, 9, 12) on focus (3, 5). */
function at(state: MachineState, t: number, extra: Partial<ShellShot> = {}): ShellShot {
  return { ...shot(state), t, sinceMs: 0, ...extra };
}

function expectPose(
  pose: CameraPose | null,
  [px, py, pz]: [number, number, number],
  [tx, ty, tz]: [number, number, number],
) {
  expect(pose).not.toBeNull();
  const { position, target } = pose as CameraPose;
  expect(position.x).toBeCloseTo(px, 9);
  expect(position.y).toBeCloseTo(py, 9);
  expect(position.z).toBeCloseTo(pz, 9);
  expect(target.x).toBeCloseTo(tx, 9);
  expect(target.y).toBeCloseTo(ty, 9);
  expect(target.z).toBeCloseTo(tz, 9);
}

/** The camera after the chase rig has posed it on the hero. */
function posed() {
  const camera = new PerspectiveCamera();
  createCameraRig(camera).update({ x: 3, z: 5 }, 'north', 0);
  camera.updateMatrixWorld();
  return camera;
}

describe('shell camera', () => {
  it('leaves the rig’s pose in play and outside the shell: every such move is "no override"', () => {
    for (const state of STATES) expect(shellPose(shot(state))).toBeNull();
    expect(shellPose({ ...shot('entering'), entersTo: 'playing' })).toBeNull();
  });

  describe('the title shot', () => {
    it('at t = 0 stands titleSide west, titleUp high and titleBack south of Pip', () => {
      // x = 3 − 5, no drift yet; the target is half the drift over, a metre north of Pip.
      expectPose(titlePose(at('title', 0), S), [-2, 16, 15], [-2, 0, 4]);
    });

    it('at a quarter of the drift is the full drift east, its target half of it', () => {
      // t = 6 s of a 24 s period: sin(π/2) = 1, so drift = 3.
      expectPose(titlePose(at('title', 6000), S), [1, 16, 15], [-0.5, 0, 4]);
    });

    it('drifts on sim time alone, whatever the state began', () => {
      expectPose(titlePose(at('title', 6000, { sinceMs: 5000 }), S), [1, 16, 15], [-0.5, 0, 4]);
    });

    it('stops drifting under reduced motion', () => {
      expectPose(titlePose(at('title', 6000, { reduced: true }), S), [-2, 16, 15], [-2, 0, 4]);
    });

    it('is the move in player, title and an entering that leads to either', () => {
      for (const s of [
        at('player', 6000),
        at('title', 6000),
        at('entering', 6000, { entersTo: 'player' }),
        at('entering', 6000, { entersTo: 'title' }),
      ]) {
        expect(shellPose(s)).toEqual(titlePose(s, look.shell));
      }
    });
  });

  describe('the crane', () => {
    /** The title shot at t = 0: where the camera stands as `descending` begins. */
    const FROM = titlePose(at('title', 0), S);

    it('starts on the pose it was given', () => {
      expectPose(cranePose(FROM, at('descending', 0), S), [-2, 16, 15], [-2, 0, 4]);
    });

    it('is 7/8 of the way at half its length (ease-out cubic), position and target both', () => {
      // 1 − 0.5³ = 0.875 from (−2, 16, 15) → (3, 9, 12), and (−2, 0, 4) → (3, 0, 5).
      expectPose(
        cranePose(FROM, at('descending', 450), S),
        [2.375, 9.875, 12.375],
        [2.375, 0, 4.875],
      );
    });

    it('ends on the rig’s pose: its camera position, its focus as the target', () => {
      expectPose(cranePose(FROM, at('descending', 900), S), [3, 9, 12], [3, 0, 5]);
      const moved = at('descending', 900, {
        rig: { position: { x: 4, y: 9, z: 13.5 }, focus: { x: 4.2, z: 6.1 } },
      });
      expectPose(cranePose(FROM, moved, S), [4, 9, 13.5], [4.2, 0, 6.1]);
      expectPose(cranePose(FROM, at('descending', 2000), S), [3, 9, 12], [3, 0, 5]);
    });

    it('cuts to the rig’s pose under reduced motion', () => {
      expectPose(cranePose(FROM, at('descending', 0, { reduced: true }), S), [3, 9, 12], [3, 0, 5]);
    });

    it('as the move in descending, captures the camera’s pose on its first frame', () => {
      const moves = shellMoves();
      // The last title frame, then descending from 6 s: from the pose the camera stood at.
      const title = shellPose(at('title', 5990), moves);
      const first = shellPose(at('descending', 6000, { sinceMs: 6000 }), moves);
      expect(first).toEqual(title);
      const half = at('descending', 6000 + look.shell.craneMs / 2, { sinceMs: 6000 });
      expect(shellPose(half, moves)).toEqual(cranePose(title as CameraPose, half, look.shell));
    });

    it('with no pose before it, starts on the title shot as descending began', () => {
      const late = at('descending', 6000, { sinceMs: 6000 });
      expectPose(shellPose(late, shellMoves()), [1, 16, 15], [-0.5, 0, 4]);
    });

    it('keeps its start when look.shell changes mid-crane (spec: captured once)', () => {
      const s = look.shell;
      const saved = { titleUp: s.titleUp, titleBack: s.titleBack, titleSide: s.titleSide };
      try {
        const moves = shellMoves();
        shellPose(at('title', 0), moves);
        shellPose(at('descending', 0), moves);
        const half = at('descending', s.craneMs / 2);
        const before = shellPose(half, moves);
        Object.assign(s, { titleUp: 30, titleBack: 2, titleSide: -9 });
        expect(shellPose(half, moves)).toEqual(before);
      } finally {
        Object.assign(s, saved);
      }
    });

    it('captures afresh at the next descending', () => {
      const moves = shellMoves();
      shellPose(at('title', 0), moves);
      shellPose(at('descending', 0), moves);
      shellPose(at('descending', 900), moves);
      const next = shellPose(at('title', 6000), moves);
      expect(shellPose(at('descending', 6000, { sinceMs: 6000 }), moves)).toEqual(next);
    });
  });

  it('leaves the rig’s pose and matrices untouched when no move overrides it', () => {
    const camera = posed();
    const position = camera.position.clone();
    const quaternion = camera.quaternion.clone();
    const world = camera.matrixWorld.clone();
    const shell = createShellCamera(camera);
    for (const state of STATES) expect(shell.update(shot(state))).toBe(false);
    expect(camera.position.equals(position)).toBe(true);
    expect(camera.quaternion.equals(quaternion)).toBe(true);
    expect(camera.matrixWorld.equals(world)).toBe(true);
    expect(shell.overriding).toBe(false);
  });

  it('writes a move’s pose, aims at its target and refreshes the world matrix at once', () => {
    const camera = posed();
    const shell = createShellCamera(camera, {
      playing: () => ({ position: { x: 0, y: 10, z: 10 }, target: { x: 0, y: 0, z: 0 } }),
    });
    expect(shell.update(shot('playing'))).toBe(true);
    expect(shell.overriding).toBe(true);
    expect(camera.position.toArray()).toEqual([0, 10, 10]);
    // The world matrix is already this pose's: a projector reading it needs no refresh.
    expect(camera.matrixWorld.elements[12]).toBe(0);
    expect(camera.matrixWorld.elements[13]).toBe(10);
    expect(camera.matrixWorld.elements[14]).toBe(10);
    // Looking at the origin from (0, 10, 10): the view axis is (0, −1, −1)/√2.
    const forward = camera.getWorldDirection(camera.position.clone());
    expect(forward.x).toBeCloseTo(0, 9);
    expect(forward.y).toBeCloseTo(-Math.SQRT1_2, 9);
    expect(forward.z).toBeCloseTo(-Math.SQRT1_2, 9);
    expect(shell.update(shot('leaving'))).toBe(false); // no move for leaving: the rig stands
    expect(shell.overriding).toBe(false);
  });

  it('hands a move the shot it was given (sim time and its state’s start)', () => {
    const seen: ShellShot[] = [];
    const shell = createShellCamera(posed(), {
      entering: (s) => {
        seen.push(s);
        return null;
      },
    });
    shell.update(shot('entering'));
    expect(seen).toEqual([shot('entering')]);
  });
});

describe('the Win push-in (win, closing)', () => {
  const s = look.shell;
  /** A Win shot: the hero at (3, 5), the rig south of its focus at (3, 4), the Win from 1000. */
  function winShot(over: Partial<ShellShot> = {}): ShellShot {
    return {
      state: 'win',
      t: 1000,
      sinceMs: 1000,
      hero: { x: 3, z: 5 },
      rig: { position: { x: 3, y: 15.7, z: 11 }, focus: { x: 3, z: 4 } },
      entersTo: null,
      reduced: false,
      ...over,
    };
  }
  /** Where the camera stands and the unit direction it looks along. */
  function pose(camera: PerspectiveCamera) {
    return {
      position: camera.position.toArray(),
      forward: camera.getWorldDirection(new Vector3()),
    };
  }
  function expectAt(camera: PerspectiveCamera, position: number[], target: number[]) {
    const p = pose(camera);
    position.forEach((v, i) => expect(p.position[i]).toBeCloseTo(v, 9));
    const want = new Vector3(...target).sub(new Vector3(...position)).normalize();
    expect(p.forward.distanceTo(want)).toBeCloseTo(0, 9);
  }
  const END = [3, s.pushUp, 5 + s.pushBack];
  const END_LOOK = [3, s.pushLookY, 5];

  it('starts on the rig’s pose, looking at its focus, as the Win begins', () => {
    const camera = new PerspectiveCamera();
    const shell = createShellCamera(camera);
    expect(shell.update(winShot())).toBe(true);
    expectAt(camera, [3, 15.7, 11], [3, 0, 4]);
  });

  it('ends over Pip after pushMs: (hero.x, pushUp, hero.z + pushBack), looking at (hero.x, pushLookY, hero.z)', () => {
    const camera = new PerspectiveCamera();
    const shell = createShellCamera(camera);
    shell.update(winShot());
    shell.update(winShot({ t: 1000 + s.pushMs }));
    expectAt(camera, END, END_LOOK);
    shell.update(winShot({ t: 1000 + 3 * s.pushMs })); // and holds
    expectAt(camera, END, END_LOOK);
  });

  it('eases out (cubic): at half time it is 7/8 of the way', () => {
    const camera = new PerspectiveCamera();
    const shell = createShellCamera(camera);
    shell.update(winShot());
    shell.update(winShot({ t: 1000 + s.pushMs / 2 }));
    const k = 1 - 0.5 ** 3;
    expect(camera.position.y).toBeCloseTo(15.7 + (s.pushUp - 15.7) * k, 9);
    expect(camera.position.z).toBeCloseTo(11 + (5 + s.pushBack - 11) * k, 9);
  });

  it('captures the rig’s pose once: the rig moving after the Win begins changes nothing', () => {
    const camera = new PerspectiveCamera();
    const shell = createShellCamera(camera);
    shell.update(winShot());
    const half = { t: 1000 + s.pushMs / 2 };
    shell.update(winShot(half));
    const steady = camera.position.toArray();
    shell.update(
      winShot({ ...half, rig: { position: { x: 9, y: 2, z: 30 }, focus: { x: 9, z: 9 } } }),
    );
    expect(camera.position.toArray()).toEqual(steady);
  });

  it('carries on through closing, timed from the Win’s start', () => {
    const camera = new PerspectiveCamera();
    const shell = createShellCamera(camera);
    shell.update(winShot());
    // A key at 200 ms: closing begins mid-push and the push runs on to its end.
    shell.update(winShot({ state: 'closing', t: 1200, sinceMs: 1200 }));
    const k = 1 - (1 - 200 / s.pushMs) ** 3;
    expect(camera.position.y).toBeCloseTo(15.7 + (s.pushUp - 15.7) * k, 9);
    shell.update(winShot({ state: 'closing', t: 1000 + s.pushMs, sinceMs: 1200 }));
    expectAt(camera, END, END_LOOK);
  });

  it('captures afresh at the next Win', () => {
    const camera = new PerspectiveCamera();
    const shell = createShellCamera(camera);
    shell.update(winShot());
    shell.update(winShot({ t: 1000 + s.pushMs }));
    const next = { sinceMs: 9000, t: 9000, hero: { x: 7, z: 1 } };
    shell.update(
      winShot({ ...next, rig: { position: { x: 7, y: 15.7, z: 7 }, focus: { x: 7, z: 0 } } }),
    );
    expectAt(camera, [7, 15.7, 7], [7, 0, 0]);
  });

  it('cuts to the end pose under reduced motion', () => {
    const camera = new PerspectiveCamera();
    const shell = createShellCamera(camera);
    shell.update(winShot({ reduced: true }));
    expectAt(camera, END, END_LOOK);
  });
});
