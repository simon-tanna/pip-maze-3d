import { describe, expect, it } from 'vitest';
import { createGameState } from '@game/state';
import type { MachineState } from '@game/state';

describe('game state machine', () => {
  it('starts loading and walks loading → building → entering → playing', () => {
    const machine = createGameState();
    const seen: string[] = [];
    machine.onChange((to, from) => seen.push(`${from}→${to}`));
    expect(machine.state).toBe('loading');
    machine.go('building');
    machine.go('entering');
    machine.go('playing');
    expect(machine.state).toBe('playing');
    expect(seen).toEqual(['loading→building', 'building→entering', 'entering→playing']);
  });

  it('refuses a transition the machine does not have', () => {
    const machine = createGameState();
    expect(() => machine.go('playing')).toThrow(/loading → playing/);
    expect(machine.state).toBe('loading');
  });
});

describe('the full machine', () => {
  const PATH = ['building', 'entering', 'playing', 'leaving', 'win', 'closing'] as const;
  const walk = (...states: MachineState[]) => {
    const machine = createGameState();
    for (const s of states) machine.go(s);
    return machine;
  };

  it('loops playing → leaving → win → closing → building', () => {
    const m = walk(...PATH, 'building', 'entering', 'playing', 'leaving', 'win', 'closing');
    m.go('building');
    expect(m.state).toBe('building');
  });

  it('refuses leaving → building (every chest goes through the Win)', () => {
    expect(() => walk('building', 'entering', 'playing', 'leaving', 'building')).toThrow(
      /leaving → building/,
    );
  });

  it('refuses skipping or reversing the Win: playing → win, win → building, closing → win', () => {
    expect(() => walk('building', 'entering', 'playing', 'win')).toThrow();
    expect(() => walk('building', 'entering', 'playing', 'leaving', 'win', 'building')).toThrow();
    expect(() => walk(...PATH, 'win')).toThrow();
  });

  it.each(['loading', ...PATH] as const)('reaches failed from %s; failed is terminal', (from) => {
    const m = walk(...PATH.slice(0, PATH.indexOf(from as (typeof PATH)[number]) + 1));
    expect(m.state).toBe(from);
    m.go('failed');
    expect(m.state).toBe('failed');
    expect(() => m.go('building')).toThrow();
  });
});

describe('the shell states (ticket 09)', () => {
  const walk = (...states: MachineState[]) => {
    const machine = createGameState();
    for (const s of states) machine.go(s);
    return machine;
  };
  const SHELL = ['building', 'entering', 'player', 'title', 'descending', 'playing'] as const;

  it('walks entering → player → title → descending → playing, and entering → title', () => {
    expect(walk(...SHELL).state).toBe('playing');
    expect(walk('building', 'entering', 'title', 'descending', 'playing').state).toBe('playing');
  });

  it('refuses skipping or reversing a shell state', () => {
    expect(() => walk('building', 'entering', 'descending')).toThrow(/entering → descending/);
    expect(() => walk('building', 'entering', 'player', 'descending')).toThrow();
    expect(() => walk('building', 'entering', 'player', 'playing')).toThrow();
    expect(() => walk('building', 'entering', 'title', 'player')).toThrow();
    expect(() => walk('building', 'entering', 'title', 'playing')).toThrow();
    expect(() => walk(...SHELL.slice(0, 5), 'title')).toThrow();
  });

  it.each(['player', 'title', 'descending'] as const)('reaches failed from %s', (from) => {
    const m = walk(...SHELL.slice(0, SHELL.indexOf(from) + 1));
    m.go('failed');
    expect(m.state).toBe('failed');
  });
});
