/**
 * The Title (M3 spec: The shell → Title; ticket 11): Pip only, over the live chamber under
 * the drifting title shot. The shell frame's logo; "PIP"; v2's bio on three lines; the
 * active player's `Name · N GOLD` in `GOLD_LIGHT`; "ENTER TO DESCEND" with the frame's
 * pulse. It shows from an `entering` that leads to `title` (after a Final Win) and through
 * `title`, reading the player when it shows (after `confirmPlayer`'s commit). Enter or
 * Space descends (the director refuses inside its lock); nothing goes back to the Player
 * screen (v2). On `descending` the text fades over `textFadeMs` while the crane starts
 * (instant under reduced motion). DOM only.
 */
import type { ShellKey } from '@game/keyboard';
import { applyPulse, shellLogo, shellPrompt, shellSection } from './shell-frame';
import type { PulseTiming } from './shell-frame';

/** The Title's tunables (`look.shell`), read live. */
export interface TitleTiming extends PulseTiming {
  textFadeMs: number;
}

export interface TitleScreenOptions {
  /** Into play: the director's `descend()` (refused inside the Title lock). */
  descend(): void;
  /** The active player's name and balance, read when the Title shows. */
  player(): { name: string; gold: number };
  timing: TitleTiming;
  reducedMotion(): boolean;
}

export interface TitleScreen {
  show(): void;
  /** Hide at once (a failure, a rebuild). */
  hide(): void;
  /** Fade the text out over `textFadeMs` as the crane starts, then hide. */
  leave(): void;
  /** A key routed by `bindShellKeys` in `title`. */
  key(event: ShellKey): void;
  /** Shown and not leaving. */
  readonly visible: boolean;
}

/** v2's bio, a line each. */
const BIO = ['Adventurer.', 'Driven by the potential', 'to get rich.'];

function line(className: string, text: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  el.textContent = text;
  return el;
}

export function createTitleScreen(root: HTMLElement, opts: TitleScreenOptions): TitleScreen {
  const section = shellSection('title', 'left');
  const info = document.createElement('div');
  info.className = 'shell-info';
  const bio = document.createElement('div');
  bio.className = 'shell-bio';
  bio.append(...BIO.map((text) => line('shell-bio-line', text)));
  const player = line('shell-player', '');
  player.dataset['title'] = 'player';
  info.append(line('shell-heading', 'PIP'), bio, player, shellPrompt('ENTER TO DESCEND'));
  section.append(shellLogo(), info);
  root.append(section);

  let fadeTimer: ReturnType<typeof setTimeout> | null = null;
  const stopFade = () => {
    if (fadeTimer !== null) clearTimeout(fadeTimer);
    fadeTimer = null;
    delete section.dataset['leaving'];
    section.style.removeProperty('--shell-fade-ms');
  };
  const hide = () => {
    stopFade();
    section.hidden = true;
  };

  return {
    show() {
      stopFade();
      const { name, gold } = opts.player();
      player.textContent = `${name} · ${gold} GOLD`;
      applyPulse(section, opts.timing, opts.reducedMotion());
      section.hidden = false;
    },
    hide,
    leave() {
      if (section.hidden || fadeTimer !== null) return;
      const ms = opts.reducedMotion() ? 0 : opts.timing.textFadeMs;
      if (ms <= 0) {
        hide();
        return;
      }
      section.style.setProperty('--shell-fade-ms', `${ms}ms`);
      section.dataset['leaving'] = 'true';
      fadeTimer = setTimeout(hide, ms);
    },
    key(event) {
      const code = event.code;
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') opts.descend();
    },
    get visible() {
      return !section.hidden && section.dataset['leaving'] === undefined;
    },
  };
}
