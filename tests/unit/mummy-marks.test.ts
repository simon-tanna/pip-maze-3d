import { describe, expect, it } from 'vitest';
import { edgePlacement, mummyMarker, popFrame } from '@ui/mummy-marks';

/** A 800 × 400 canvas at (100, 50) in the viewport. */
const RECT = { left: 100, top: 50, width: 800, height: 400 };
const INSET = 34;
const ndc = (ndcX: number, ndcY: number) => ({ ndcX, ndcY });

describe('edgePlacement', () => {
  it('maps an in-frame point to viewport CSS px', () => {
    expect(edgePlacement(ndc(0, 0), false, RECT, INSET)).toEqual({
      onScreen: true,
      x: 500,
      y: 250,
    });
    // NDC y is up; CSS y is down.
    expect(edgePlacement(ndc(-1, 1), false, RECT, INSET)).toEqual({
      onScreen: true,
      x: 100,
      y: 50,
    });
    expect(edgePlacement(ndc(0.5, -0.5), false, RECT, INSET)).toEqual({
      onScreen: true,
      x: 700,
      y: 350,
    });
  });

  it('pins an off-screen point to the inset edge, on the ray from the centre', () => {
    // Straight right: the right edge, inset, at mid height, pointing right (angle 0).
    expect(edgePlacement(ndc(3, 0), false, RECT, INSET)).toEqual({
      onScreen: false,
      x: 900 - 34,
      y: 250,
      angle: 0,
    });
    // Straight down (NDC −y): the bottom edge, pointing down (+π/2 in CSS px).
    const down = edgePlacement(ndc(0, -2), false, RECT, INSET);
    expect(down).toMatchObject({ onScreen: false, x: 500, y: 450 - 34 });
    expect(down.onScreen === false && down.angle).toBeCloseTo(Math.PI / 2, 9);
  });

  it('a diagonal ray meets whichever inset edge it reaches first', () => {
    // NDC (2, 2) → px direction (800, −400) from the centre. The inset top is reached at
    // t = 166/400 = 0.415, before the inset right (366/800 = 0.4575), so it pins to the top.
    const p = edgePlacement(ndc(2, 2), false, RECT, INSET);
    expect(p.onScreen).toBe(false);
    expect(p.y).toBeCloseTo(50 + 34, 9);
    expect(p.x).toBeCloseTo(500 + 800 * (166 / 400), 9);
    expect(p.onScreen === false && p.angle).toBeCloseTo(Math.atan2(-400, 800), 9);
  });

  it('flips a point behind the camera (the divide mirrors it) and never shows it in frame', () => {
    // Behind the camera the projected NDC comes back mirrored: (0, 0.5) behind is really
    // below the frame, so it pins to the bottom edge, not the top.
    const p = edgePlacement(ndc(0, 0.5), true, RECT, INSET);
    expect(p).toMatchObject({ onScreen: false, x: 500, y: 450 - 34 });
    const q = edgePlacement(ndc(-0.2, 0), true, RECT, INSET);
    expect(q).toMatchObject({ onScreen: false, x: 900 - 34, y: 250 });
  });

  it('a point dead behind the centre still gets an edge (the bottom)', () => {
    expect(edgePlacement(ndc(0, 0), true, RECT, INSET)).toMatchObject({
      onScreen: false,
      x: 500,
      y: 450 - 34,
    });
  });
});

describe('the marker rule', () => {
  const off = edgePlacement(ndc(0, -3), false, RECT, INSET);
  const inFrame = edgePlacement(ndc(0.2, 0.1), false, RECT, INSET);

  it('an aware mummy off-screen gets a marker with its mark at the edge', () => {
    expect(mummyMarker({ state: 'alert', alive: true }, off)).toMatchObject({
      mark: '!',
      x: 500,
      y: 450 - 34,
    });
    expect(mummyMarker({ state: 'chase', alive: true }, off)?.mark).toBe('!');
    expect(mummyMarker({ state: 'search', alive: true }, off)?.mark).toBe('?');
  });

  it('a patrolling (or returning) mummy gets none, even off-screen', () => {
    expect(mummyMarker({ state: 'patrol', alive: true }, off)).toBeNull();
    expect(mummyMarker({ state: 'return', alive: true }, off)).toBeNull();
  });

  it('hands over to the in-world pop once the eyes are in frame', () => {
    for (const state of ['alert', 'chase', 'search'] as const) {
      expect(mummyMarker({ state, alive: true }, inFrame)).toBeNull();
    }
  });

  it('a dead mummy gets none', () => {
    expect(mummyMarker({ state: 'chase', alive: false }, off)).toBeNull();
  });
});

describe('pop timing (v2: 600 ms, Cubic-out rise and fade)', () => {
  const T = { popRise: 28, popMs: 600 };

  it('rises popRise px over popMs, Cubic-out, fading to 0', () => {
    expect(popFrame(0, T, false)).toEqual({ rise: 0, opacity: 1 });
    // Half way: cubicOut(0.5) = 0.875.
    const mid = popFrame(300, T, false);
    expect(mid?.rise).toBeCloseTo(28 * 0.875, 9);
    expect(mid?.opacity).toBeCloseTo(0.125, 9);
    expect(popFrame(600, T, false)).toBeNull();
    expect(popFrame(-1, T, false)).toBeNull();
  });

  it('under reduced motion it fades the same way, without rising', () => {
    for (const ms of [0, 150, 300, 599]) {
      expect(popFrame(ms, T, true)?.rise).toBe(0);
      expect(popFrame(ms, T, true)?.opacity).toBeCloseTo(popFrame(ms, T, false)?.opacity ?? -1, 9);
    }
    expect(popFrame(600, T, true)).toBeNull();
  });
});
