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
  const logo = document.createElement('div');
  logo.className = 'shell-logo';
  const main = document.createElement('div');
  main.className = 'shell-logo-main';
  main.textContent = 'DOOM MAZE';
  const sub = document.createElement('div');
  sub.className = 'shell-logo-sub';
  sub.textContent = "PIP'S TEMPLE ADVENTURE";
  logo.append(main, sub);
  return logo;
}

/** A pulsing prompt line. */
export function shellPrompt(text: string): HTMLElement {
  const prompt = document.createElement('div');
  prompt.className = 'shell-prompt';
  prompt.textContent = text;
  return prompt;
}

/** Apply the pulse's live values (and reduced motion, which stops it) to a section. */
export function applyPulse(section: HTMLElement, timing: PulseTiming, reduced: boolean): void {
  section.style.setProperty('--shell-pulse-ms', `${timing.pulseMs}ms`);
  section.style.setProperty('--shell-pulse-min', String(timing.pulseMin));
  section.dataset['reduced'] = String(reduced);
}
