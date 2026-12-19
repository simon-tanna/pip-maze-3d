/**
 * The Win and the Final Win (M3 spec: The shell → Win and Final Win; ticket 12): the copy in
 * the shell frame's lower third, over the live chamber, where Pip stands. An ordinary Win
 * reads `CHAMBER N CLEARED` (GOLD_LIGHT), "You found the treasure!" and a pulsing prompt;
 * the Final Win reads its smaller SAND headline, its subline, the run's tally (GOLD_LIGHT)
 * and a prompt that shows only once the director's `winLocked` is false. It shows from
 * `win` and hides as `closing` begins. `data-screen="win"` and `data-final` are what e2e
 * selects it by. DOM only; colours are the palette's CSS variables.
 */
import './win-screen.css';
import { applyPulse, shellPrompt, shellSection } from './shell-frame';
import type { PulseTiming } from './shell-frame';
import { winCopy } from './win-copy';
import type { WinFacts } from './win-copy';

export interface WinShow extends WinFacts {
  /** The director's `winLocked` as the Win begins. */
  locked: boolean;
  timing: PulseTiming;
  reduced: boolean;
}

export interface WinScreen {
  show(opts: WinShow): void;
  /** Follow the director's `winLocked` (each frame): the Final Win's prompt waits for it. */
  setLocked(locked: boolean): void;
  hide(): void;
  readonly visible: boolean;
}

function line(className: string): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  return el;
}

export function createWinScreen(root: HTMLElement): WinScreen {
  const section = shellSection('win', 'lower');
  const head = line('win-head');
  const headline = line('win-headline');
  headline.dataset['win'] = 'headline';
  const subline = line('win-subline');
  subline.dataset['win'] = 'subline';
  const tally = line('win-tally');
  tally.dataset['win'] = 'tally';
  head.append(headline, subline, tally);
  const prompt = shellPrompt('');
  prompt.classList.add('win-prompt');
  prompt.dataset['win'] = 'prompt';
  section.append(head, prompt);
  root.append(section);
  let final = false;

  const setLocked = (locked: boolean) => {
    // Only the Final Win hides its prompt through the lock (its 1 s); an ordinary Win's shows.
    const hidden = final && locked;
    if (prompt.hidden !== hidden) prompt.hidden = hidden;
  };

  return {
    show(opts) {
      final = opts.final;
      const copy = winCopy(opts);
      section.dataset['final'] = String(final);
      headline.textContent = copy.headline;
      subline.textContent = copy.subline;
      tally.textContent = copy.tally ?? '';
      tally.hidden = copy.tally === null;
      prompt.textContent = copy.prompt;
      applyPulse(section, opts.timing, opts.reduced);
      setLocked(opts.locked);
      section.hidden = false;
    },
    setLocked,
    hide() {
      section.hidden = true;
    },
    get visible() {
      return !section.hidden;
    },
  };
}
