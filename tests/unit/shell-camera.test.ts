import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import type { MachineState } from '@game/state';
import { createCameraRig } from '@render/camera-rig';
import { createShellCamera, shellPose } from '@render/shell-camera';
import type { ShellShot } from '@render/shell-camera';

/** Every state today's machine has (no move overrides the rig until ticket 11). */
const STATES: readonly MachineState[] = [
  'loading',
  'building',
  'entering',
  'playing',
  'leaving',
  'win',
  'closing',
  'failed',
];

function shot(state: MachineState): ShellShot {
  return {
    state,
    t: 1234,
    sinceMs: 1000,
    hero: { x: 3, z: 5 },
    rig: { position: { x: 3, y: 9, z: 12 }, focus: { x: 3, z: 5 } },
    reduced: false,
  };
}

/** The camera after the chase rig has posed it on the hero. */
function posed() {
  const camera = new PerspectiveCamera();
  createCameraRig(camera).update({ x: 3, z: 5 }, 'north', 0);
  camera.updateMatrixWorld();
  return camera;
}

describe('shell camera', () => {
  it('overrides the rig in no state yet: every move is "no override"', () => {
    for (const state of STATES) expect(shellPose(shot(state))).toBeNull();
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
