import { describe, expect, it } from 'vitest';
import { isConfirmKey } from '@ui/shell-frame';
import { textFadeOpacity } from '@ui/title-screen';

describe('the Title text fade', () => {
  it('runs linearly from 1 to 0 over textFadeMs of sim time since descending began', () => {
    expect(textFadeOpacity(0, 260)).toBe(1);
    expect(textFadeOpacity(130, 260)).toBeCloseTo(0.5);
    expect(textFadeOpacity(260, 260)).toBe(0);
    expect(textFadeOpacity(1000, 260)).toBe(0);
  });

  it('holds at 1 before its start (a frame interpolated behind the stamp)', () => {
    expect(textFadeOpacity(-5, 260)).toBe(1);
  });

  it('is gone at once with no fade length', () => {
    expect(textFadeOpacity(0, 0)).toBe(0);
  });
});

describe('isConfirmKey (the shell frame)', () => {
  it('is Enter and NumpadEnter only', () => {
    expect(
      ['Enter', 'NumpadEnter', 'Space', 'Escape', 'KeyE', undefined].map(isConfirmKey),
    ).toEqual([true, true, false, false, false, false]);
  });
});
