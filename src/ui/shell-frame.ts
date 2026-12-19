/**
 * The shell frame (M3 spec: The shell → Stand-in screens and the shell frame; ticket 09):
 * the pieces the Player, Title and Win screens share. Each screen is a
 * `<section class="shell" data-screen="…">` in `#hud`'s overlay, over the live chamber;
 * e2e selects screens by `data-screen`, and the real screens keep it. DOM only.
 */
import './shell.css';

/** The screens' names (`data-screen`). */
export type ShellScreenName = 'player' | 'title' | 'win';

/** The prompt pulse's tunables (`look.shell`), read when a screen shows. */
export interface PulseTiming {
  pulseMs: number;
  pulseMin: number;
}

/** A `<div>` of class `className` holding `text`: a line of a screen's copy. */
export function line(className: string, text = ''): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  el.textContent = text;
  return el;
}

/** Enter or NumpadEnter: the screens' confirm (the list and the Title also take Space). */
export function isConfirmKey(code: string | undefined): boolean {
  return code === 'Enter' || code === 'NumpadEnter';
}

/** A hidden screen section with its scrim: `left` (Player, Title) or `lower` (Win). */
export function shellSection(screen: ShellScreenName, scrim: 'left' | 'lower'): HTMLElement {
  const section = document.createElement('section');
  section.className = `shell shell-scrim-${scrim}`;
  section.dataset['screen'] = screen;
  section.hidden = true;
  return section;
}

/** "DOOM MAZE" over "PIP'S TEMPLE ADVENTURE". */
export function shellLogo(): HTMLElement {
  const logo = line('shell-logo');
  logo.append(
    line('shell-logo-main', 'DOOM MAZE'),
    line('shell-logo-sub', "PIP'S TEMPLE ADVENTURE"),
  );
  return logo;
}

/** A pulsing prompt line. */
export function shellPrompt(text: string): HTMLElement {
  return line('shell-prompt', text);
}

/** Apply the pulse's live values (and reduced motion, which stops it) to a section. */
export function applyPulse(section: HTMLElement, timing: PulseTiming, reduced: boolean): void {
  section.style.setProperty('--shell-pulse-ms', `${timing.pulseMs}ms`);
  section.style.setProperty('--shell-pulse-min', String(timing.pulseMin));
  section.dataset['reduced'] = String(reduced);
}
