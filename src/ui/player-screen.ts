/**
 * The Player screen (M3 spec: Player screen; ticket 10), `data-screen="player"`: the shell
 * frame's logo above a panel holding the list of saved profiles ("SELECT PLAYER", a row
 * each, "+ NEW PLAYER") or name entry. Its logic is `player-menu.ts`; this draws it.
 *
 * It shows from the boot `entering` (the iris opens behind it) through `player`, inert
 * until `enable()` (the machine reaches `player`): the list's keys come only in `player`
 * (`bindShellKeys`), and the name field is disabled and unfocused until then. The field's
 * own keydown handler owns its keys (Enter, Esc) and stops propagation, so a typed W, A, S
 * or D never reaches grid input. DOM only.
 */
import type { ShellKey } from '@game/keyboard';
import { NAME_MAX } from '@game/player-db';
import type { NameErrorTiming, PlayerMenuOptions, PlayerMenuView } from './player-menu';
import { createPlayerMenu } from './player-menu';
import { applyPulse, shellLogo, shellPrompt, shellSection } from './shell-frame';
import type { PulseTiming } from './shell-frame';

export interface PlayerScreenOptions extends PlayerMenuOptions {
  timing: PulseTiming & NameErrorTiming;
  reducedMotion(): boolean;
  /** The clock the name errors time out on (ms). */
  now(): number;
}

/** What the dev handle reports: the list's focused row, or `'name'` in name entry. */
export interface PlayerScreenState {
  focus: number | 'name' | null;
  error: string | null;
}

export interface PlayerScreen {
  /** Open on the first row (or name entry) and show, inert. */
  show(): void;
  /** Take input: the machine is in `player`. Focuses the name field if shown. */
  enable(): void;
  hide(): void;
  /** A key routed by `bindShellKeys` in `player`. */
  key(event: ShellKey): void;
  readonly visible: boolean;
  readonly state: PlayerScreenState;
}

function div(className: string, text = ''): HTMLDivElement {
  const e = document.createElement('div');
  e.className = className;
  e.textContent = text;
  return e;
}

export function createPlayerScreen(root: HTMLElement, opts: PlayerScreenOptions): PlayerScreen {
  const menu = createPlayerMenu(opts);
  const section = shellSection('player', 'left');
  const panel = div('shell-panel');
  section.append(shellLogo(), panel);
  root.append(section);

  let enabled = false;
  let errorTimer: ReturnType<typeof setTimeout> | null = null;
  let input: HTMLInputElement | null = null;

  const view = (): PlayerMenuView => menu.view(opts.now());

  /** Redraw the panel. Name entry keeps its field (and what's typed) across redraws. */
  const render = () => {
    const v = view();
    if (v.mode === 'list') {
      input = null;
      const rows = v.rows.map((text, i) => {
        const row = div('shell-row', text);
        row.dataset['row'] = String(i);
        if (i === v.focus) row.dataset['focused'] = 'true';
        return row;
      });
      panel.replaceChildren(
        div('shell-label', 'SELECT PLAYER'),
        ...rows,
        div('shell-hint', '↑ ↓ choose · Enter confirm'),
      );
      return;
    }
    if (!input) {
      input = document.createElement('input');
      input.className = 'shell-input';
      input.maxLength = NAME_MAX;
      input.placeholder = 'Your name…';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.addEventListener('keydown', onFieldKey);
    }
    input.disabled = !enabled;
    const children: HTMLElement[] = [
      div('shell-label', 'ENTER YOUR NAME'),
      input,
      shellPrompt('PRESS ENTER TO BEGIN'),
    ];
    if (v.error) children.push(div('shell-error', v.error));
    if (v.canGoBack) children.push(div('shell-hint', 'Esc: back to the list'));
    panel.replaceChildren(...children);
  };

  const focusField = () => {
    if (enabled && input && !section.hidden) input.focus();
  };

  function onFieldKey(event: KeyboardEvent) {
    event.stopPropagation(); // typing never reaches grid input
    if (!enabled || event.repeat || !input) return;
    if (event.code !== 'Enter' && event.code !== 'NumpadEnter' && event.code !== 'Escape') return;
    event.preventDefault();
    menu.entryKey(event.code, input.value, opts.now());
    const v = view();
    render();
    if (v.mode === 'entry' && v.error) {
      if (errorTimer !== null) clearTimeout(errorTimer);
      errorTimer = setTimeout(() => {
        errorTimer = null;
        render();
      }, opts.timing.nameErrorMs);
    }
    focusField();
  }

  return {
    show() {
      enabled = false;
      menu.open();
      input = null;
      applyPulse(section, opts.timing, opts.reducedMotion());
      render();
      section.hidden = false;
    },
    enable() {
      enabled = true;
      render();
      focusField();
    },
    hide() {
      enabled = false;
      input?.blur();
      section.hidden = true;
    },
    key(event) {
      if (!enabled) return;
      menu.key(event.code ?? '');
      render();
      focusField();
    },
    get visible() {
      return !section.hidden;
    },
    get state(): PlayerScreenState {
      if (section.hidden) return { focus: null, error: null };
      const v = view();
      return v.mode === 'list'
        ? { focus: v.focus, error: null }
        : { focus: 'name' as const, error: v.error };
    },
  };
}
