/**
 * The stand-in Win screen (M3 spec: The shell → Stand-in screens; ticket 08). Ticket 12
 * replaces it with the Win's copy and the Final Win's tally, keeping `data-screen="win"`,
 * which e2e selects it by. It shows over the live chamber from `win` and hides as
 * `closing` begins. DOM only; colours are the palette's CSS variables.
 */
import './win-screen.css';

export interface WinScreen {
  /** Show the Win (`final`: the Final Win, after the run's last level). */
  show(opts: { final: boolean }): void;
  hide(): void;
}

export function createWinScreen(root: HTMLElement): WinScreen {
  const section = document.createElement('section');
  section.className = 'win-screen';
  section.dataset['screen'] = 'win';
  section.hidden = true;
  const title = document.createElement('div');
  title.className = 'win-screen-title';
  const prompt = document.createElement('div');
  prompt.className = 'win-screen-prompt';
  prompt.textContent = 'PRESS ANY KEY';
  section.append(title, prompt);
  root.append(section);

  return {
    show({ final }) {
      section.dataset['final'] = String(final);
      title.textContent = final ? 'FINAL WIN' : 'WIN';
      section.hidden = false;
    },
    hide() {
      section.hidden = true;
    },
  };
}
