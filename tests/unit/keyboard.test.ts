import { describe, expect, it } from 'vitest';
import type { Dir } from '@core/grid-input';
import { bindKeyboard, bindShellKeys } from '@game/keyboard';
import type { MachineState } from '@game/state';

/** A keyboard-shaped event; Node has `Event` but no `KeyboardEvent`. */
const key = (type: 'keydown' | 'keyup', code: string, repeat = false) =>
  Object.assign(new Event(type, { cancelable: true }), { code, repeat });

function harness() {
  const target = new EventTarget();
  const log: string[] = [];
  const unbind = bindKeyboard(target, {
    press: (d: Dir) => log.push(`press ${d}`),
    release: (d: Dir) => log.push(`release ${d}`),
    clear: () => log.push('clear'),
  });
  return { target, log, unbind };
}

describe('bindKeyboard', () => {
  it('maps arrows and WASD 1:1 to world directions', () => {
    const h = harness();
    for (const code of ['ArrowUp', 'KeyD', 'ArrowDown', 'KeyA'])
      h.target.dispatchEvent(key('keydown', code));
    h.target.dispatchEvent(key('keyup', 'KeyW'));
    expect(h.log).toEqual([
      'press north',
      'press east',
      'press south',
      'press west',
      'release north',
    ]);
  });

  it('ignores auto-repeat keydowns and unmapped keys', () => {
    const h = harness();
    h.target.dispatchEvent(key('keydown', 'ArrowRight', true));
    h.target.dispatchEvent(key('keydown', 'KeyQ'));
    expect(h.log).toEqual([]);
  });

  it('clears on blur', () => {
    const h = harness();
    h.target.dispatchEvent(new Event('blur'));
    expect(h.log).toEqual(['clear']);
  });

  it('stops arrow keys scrolling the page', () => {
    const h = harness();
    const e = key('keydown', 'ArrowDown');
    h.target.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('unbinding removes every listener', () => {
    const h = harness();
    h.unbind();
    h.target.dispatchEvent(key('keydown', 'ArrowUp'));
    h.target.dispatchEvent(new Event('blur'));
    expect(h.log).toEqual([]);
  });
});

describe('bindShellKeys', () => {
  /** The shell's keys bound before grid input, as `main.ts` binds them. */
  function shellHarness(initial: MachineState) {
    const target = new EventTarget();
    const log: string[] = [];
    const state = { now: initial };
    bindShellKeys(target, {
      state: () => state.now,
      win: (e) => log.push(`win ${e.code ?? ''}`),
      player: (e) => log.push(`player ${e.code ?? ''}`),
      title: (e) => log.push(`title ${e.code ?? ''}`),
    });
    bindKeyboard(target, {
      press: (d: Dir) => log.push(`press ${d}`),
      release: () => {},
      clear: () => {},
    });
    return { target, log, state };
  }

  it('routes a fresh key in win to the Win screen and consumes it (grid input never sees it)', () => {
    const h = shellHarness('win');
    const e = key('keydown', 'ArrowUp');
    h.target.dispatchEvent(e);
    expect(h.log).toEqual(['win ArrowUp']);
    expect(e.defaultPrevented).toBe(true);
  });

  it('routes every fresh press in win (a refused one uses nothing up)', () => {
    const h = shellHarness('win');
    h.target.dispatchEvent(key('keydown', 'Space'));
    h.target.dispatchEvent(key('keydown', 'Enter'));
    expect(h.log).toEqual(['win Space', 'win Enter']);
  });

  it.each(['closing', 'descending'] as const)('consumes and drops keys in %s', (state) => {
    const h = shellHarness(state);
    const e = key('keydown', 'ArrowDown');
    h.target.dispatchEvent(e);
    expect(h.log).toEqual([]);
    expect(e.defaultPrevented).toBe(true);
  });

  it.each(['player', 'title'] as const)(
    'routes a fresh key in %s to its screen and consumes it',
    (state) => {
      const h = shellHarness(state);
      const e = key('keydown', 'ArrowUp');
      h.target.dispatchEvent(e);
      expect(h.log).toEqual([`${state} ArrowUp`]);
      expect(e.defaultPrevented).toBe(true);
    },
  );

  it('a keydown aimed at an input in player is neither prevented nor routed', () => {
    // The shell alone: in the game the name field's own handler stops propagation, so grid
    // input never sees a typed key either.
    const target = new EventTarget();
    const log: string[] = [];
    bindShellKeys(target, {
      state: () => 'player',
      win: () => log.push('win'),
      player: () => log.push('player'),
      title: () => log.push('title'),
    });
    const e = key('keydown', 'KeyW'); // a movement key typed into the name field
    Object.defineProperty(e, 'target', { value: { tagName: 'INPUT' } });
    target.dispatchEvent(e);
    expect(log).toEqual([]);
    expect(e.defaultPrevented).toBe(false);
  });

  it.each(['loading', 'building', 'entering', 'playing', 'leaving', 'failed'] as const)(
    'consumes nothing in %s: the key reaches grid input as before',
    (state) => {
      const h = shellHarness(state);
      h.target.dispatchEvent(key('keydown', 'ArrowUp'));
      expect(h.log).toEqual(['press north']);
    },
  );

  it('follows the state live', () => {
    const h = shellHarness('playing');
    h.target.dispatchEvent(key('keydown', 'ArrowUp'));
    h.state.now = 'win';
    h.target.dispatchEvent(key('keydown', 'ArrowUp'));
    expect(h.log).toEqual(['press north', 'win ArrowUp']);
  });

  it('never consumes or routes a key aimed at an editable element', () => {
    const h = shellHarness('win');
    const editables = [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }];
    editables.push({ tagName: 'DIV', isContentEditable: true } as { tagName: string });
    for (const aimed of editables) {
      const e = key('keydown', 'KeyQ'); // not a grid key: grid input leaves it alone too
      Object.defineProperty(e, 'target', { value: aimed });
      h.target.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(false);
    }
    expect(h.log.filter((l) => l.startsWith('win'))).toEqual([]);
  });

  it('ignores repeats (a held arrow from the last step)', () => {
    const h = shellHarness('win');
    h.target.dispatchEvent(key('keydown', 'ArrowUp', true));
    expect(h.log.filter((l) => l.startsWith('win'))).toEqual([]);
  });

  it('ignores modifier-only presses and leaves them unconsumed', () => {
    const h = shellHarness('win');
    for (const code of ['ShiftLeft', 'ControlRight', 'AltLeft', 'MetaLeft', 'CapsLock']) {
      const e = key('keydown', code);
      h.target.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(false);
    }
    expect(h.log).toEqual([]);
  });

  it('leaves browser shortcuts alone (Meta/Ctrl/Alt chords, F-keys)', () => {
    const h = shellHarness('win');
    const chords = [
      Object.assign(key('keydown', 'KeyR'), { metaKey: true }),
      Object.assign(key('keydown', 'KeyR'), { ctrlKey: true }),
      Object.assign(key('keydown', 'Tab'), { altKey: true }),
      key('keydown', 'F5'),
      key('keydown', 'F12'),
    ];
    for (const e of chords) {
      h.target.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(false);
    }
    expect(h.log).toEqual([]);
  });

  it('still routes a Shift-held letter', () => {
    const h = shellHarness('win');
    h.target.dispatchEvent(Object.assign(key('keydown', 'KeyR'), { shiftKey: true }));
    expect(h.log).toEqual(['win KeyR']);
  });

  it('unbinding removes the listener', () => {
    const target = new EventTarget();
    const log: string[] = [];
    const unbind = bindShellKeys(target, {
      state: () => 'win',
      win: () => log.push('win'),
      player: () => {},
      title: () => {},
    });
    unbind();
    target.dispatchEvent(key('keydown', 'Enter'));
    expect(log).toEqual([]);
  });
});
