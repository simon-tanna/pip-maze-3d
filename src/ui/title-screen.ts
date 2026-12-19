/**
 * The stand-in Title (M3 spec: The shell → Stand-in screens; ticket 09). Ticket 11 replaces
 * it with the real one (PIP, the bio, `Name · N GOLD`, the text fade), keeping
 * `data-screen="title"` and this interface. It shows from an `entering` that leads to
 * `title` (after a Final Win) and through `title`, and holds the state name and its
 * prompt: Enter or Space descends. DOM only.
 */
import type { ShellKey } from '@game/keyboard';
import { applyPulse, shellLogo, shellPrompt, shellSection } from './shell-frame';
import type { PulseTiming } from './shell-frame';

export interface TitleScreenOptions {
  /** Into play: the director's `descend()` (refused inside the Title lock). */
  descend(): void;
  timing: PulseTiming;
  reducedMotion(): boolean;
}

export interface TitleScreen {
  show(): void;
  hide(): void;
  /** A key routed by `bindShellKeys` in `title`. */
  key(event: ShellKey): void;
  readonly visible: boolean;
}

export function createTitleScreen(root: HTMLElement, opts: TitleScreenOptions): TitleScreen {
  const section = shellSection('title', 'left');
  const info = document.createElement('div');
  info.className = 'shell-info';
  const heading = document.createElement('div');
  heading.className = 'shell-heading';
  heading.textContent = 'TITLE';
  info.append(heading, shellPrompt('ENTER TO DESCEND'));
  section.append(shellLogo(), info);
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
      const code = event.code;
      if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') opts.descend();
    },
    get visible() {
      return !section.hidden;
    },
  };
}
