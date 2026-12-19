/**
 * The Title (M3 spec: The shell → Title; ticket 11): Pip only, over the live chamber under
 * the drifting title shot. The shell frame's logo; "PIP"; v2's bio on three lines; the
 * active player's `Name · N GOLD` in `GOLD_LIGHT`; "ENTER TO DESCEND" with the frame's
 * pulse. It shows from an `entering` that leads to `title` (after a Final Win) and through
 * `title`, reading the player when it shows (after `confirmPlayer`'s commit). Enter or
 * Space descends (the director refuses inside its lock); nothing goes back to the Player
 * screen (v2). On `descending` the text fades over `textFadeMs` while the crane starts
 * (instant under reduced motion), on sim time like the crane: `main.ts` calls `update` each
 * frame with the render's sim time, so `pause()`/`advance()` step the fade. DOM only.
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
  /**
   * Fade the text out over `textFadeMs` from `atMs` (sim ms: the director's `stateSinceMs`
   * as `descending` begins), then hide. Instant under reduced motion.
   */
  leave(atMs: number): void;
  /** Step the fade to `nowMs` (sim ms, the frame's render time). */
  update(nowMs: number): void;
  /** A key routed by `bindShellKeys` in `title`. */
  key(event: ShellKey): void;
  /** Shown and not leaving. */
  readonly visible: boolean;
}

/** The text's opacity `elapsedMs` into a fade of `fadeMs` (linear, 1 → 0). */
export function textFadeOpacity(elapsedMs: number, fadeMs: number): number {
  if (fadeMs <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - elapsedMs / fadeMs));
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

  /** When the fade began (sim ms), or null when not leaving. */
  let leftAt: number | null = null;
  const stopFade = () => {
    leftAt = null;
    delete section.dataset['leaving'];
    section.style.removeProperty('opacity');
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
    leave(atMs) {
      if (section.hidden || leftAt !== null) return;
      if (opts.reducedMotion() || opts.timing.textFadeMs <= 0) {
        hide();
        return;
      }
      leftAt = atMs;
      section.dataset['leaving'] = 'true';
    },
    update(nowMs) {
      if (leftAt === null) return;
      const opacity = textFadeOpacity(nowMs - leftAt, opts.timing.textFadeMs);
      if (opacity <= 0) hide();
      else section.style.opacity = String(opacity);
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
