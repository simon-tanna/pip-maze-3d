/** The HUD's visibility over every machine state (M3 spec: The shell → The HUD; ticket 09). */
import { describe, expect, it } from 'vitest';
import { hudVisible } from '@game/state';
import type { EntersTo, MachineState } from '@game/state';

describe('hudVisible', () => {
  const HIDDEN: MachineState[] = [
    'loading',
    'building',
    'player',
    'title',
    'descending',
    'win',
    'closing',
    'failed',
  ];

  it.each(['playing', 'leaving'] as const)('shows in %s', (state) => {
    expect(hudVisible(state, null)).toBe(true);
  });

  it.each(HIDDEN)('hides in %s', (state) => {
    expect(hudVisible(state, null)).toBe(false);
  });

  it.each([
    ['playing', true],
    ['player', false],
    ['title', false],
  ] as [EntersTo, boolean][])('in entering that leads to %s: %s', (to, shown) => {
    expect(hudVisible('entering', to)).toBe(shown);
  });

  it('covers all eleven states', () => {
    expect(new Set([...HIDDEN, 'playing', 'leaving', 'entering']).size).toBe(11);
  });
});
