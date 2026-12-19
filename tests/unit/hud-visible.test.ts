/** The HUD's visibility over every machine state (M3 spec: The shell → The HUD; ticket 09). */
import { describe, expect, it } from 'vitest';
import { heroInPlay, hudVisible, inShell, inWin } from '@game/state';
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

describe('the shell and Win state sets (one source for the keys, the camera and the views)', () => {
  const ALL: MachineState[] = [
    'loading',
    'building',
    'entering',
    'player',
    'title',
    'descending',
    'playing',
    'leaving',
    'win',
    'closing',
    'failed',
  ];

  it('inWin: win and closing only', () => {
    expect(ALL.filter(inWin)).toEqual(['win', 'closing']);
  });

  it('inShell: the screens before play, player, title and descending only', () => {
    expect(ALL.filter(inShell)).toEqual(['player', 'title', 'descending']);
  });

  it('heroInPlay is false exactly in the shell, and in an entering that leads to it', () => {
    expect(ALL.filter((s) => s !== 'entering' && !heroInPlay(s, null))).toEqual(
      ALL.filter(inShell),
    );
    expect(heroInPlay('entering', 'playing')).toBe(true);
    expect(heroInPlay('entering', 'player')).toBe(false);
    expect(heroInPlay('entering', 'title')).toBe(false);
    expect(heroInPlay('entering', null)).toBe(false);
  });
});
