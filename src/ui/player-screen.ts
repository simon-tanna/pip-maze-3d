/**
 * The stand-in Player screen (M3 spec: The shell → Stand-in screens; ticket 09). Ticket 10
 * replaces it with the real one (the list, name entry, `validateName`), keeping
 * `data-screen="player"` and this interface. It shows from the boot `entering` (the iris
 * opens behind it) through `player`, and holds the state name and its prompt: Enter
 * confirms the dev guest. Keys reach it only in `player` (`bindShellKeys`), so it's inert
 * while the iris opens. DOM only.
 */
import type { ShellKey } from '@game/keyboard';
import { applyPulse, shellLogo, shellPrompt, shellSection } from './shell-frame';
import type { PulseTiming } from './shell-frame';

export interface PlayerScreenOptions {
  /**
   * Confirm the player. `main.ts` calls the director's `confirmPlayer(commit)`, whose
   * `commit` makes the player active; a refused call (inside the lock) changes nothing.
   */
  confirm(): void;
  timing: PulseTiming;
  reducedMotion(): boolean;
}

export interface PlayerScreen {
  show(): void;
  hide(): void;
  /** A key routed by `bindShellKeys` in `player`. */
  key(event: ShellKey): void;
  readonly visible: boolean;
}

export function createPlayerScreen(root: HTMLElement, opts: PlayerScreenOptions): PlayerScreen {
  const section = shellSection('player', 'left');
  const panel = document.createElement('div');
  panel.className = 'shell-panel';
  const label = document.createElement('div');
  label.className = 'shell-label';
  label.textContent = 'PLAYER';
  panel.append(label, shellPrompt('PRESS ENTER'));
  section.append(shellLogo(), panel);
  root.append(section);

  return {
    show() {
      applyPulse(section, opts.timing, opts.reducedMotion());
      section.hidden = false;
    },
    hide() {
      section.hidden = true;
    },
    key(event) {
      if (event.code === 'Enter' || event.code === 'NumpadEnter') opts.confirm();
    },
    get visible() {
      return !section.hidden;
    },
  };
}
