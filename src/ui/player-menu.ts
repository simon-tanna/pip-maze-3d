/**
 * The Player screen's logic (M3 spec: Player screen; ticket 10), with no DOM: the list
 * of saved profiles and "+ NEW PLAYER", or name entry. `player-screen.ts` draws it.
 */
import { validateName } from '@game/player-db';
import type { PlayerDb } from '@game/player-db';

export type PlayerMenuView =
  | { mode: 'list'; rows: string[]; focus: number }
  | { mode: 'entry'; error: string | null; canGoBack: boolean };

export interface PlayerMenuOptions {
  db: Pick<PlayerDb, 'all' | 'add'>;
  /** The director's `confirmPlayer(commit)`: runs `commit` and returns true, or refuses. */
  confirm(commit: () => void): boolean;
  /** Make a profile active (inside `commit`): the HUD's name tag and balance. */
  activate(name: string): void;
  /** The name errors' timing (`look.shell`), read live. */
  timing: NameErrorTiming;
}

/** How long a name error shows, ms (`look.shell.nameErrorMs`; v2's 1500). */
export interface NameErrorTiming {
  nameErrorMs: number;
}

/** The name errors' copy, by `validateName`'s error. */
export const NAME_ERRORS = { empty: 'Enter a name', taken: 'Name already taken' } as const;

export interface PlayerMenu {
  /** Back to the start: the first row, or name entry when there are no saved profiles. */
  open(): void;
  view(now: number): PlayerMenuView;
  /** A key on the list (routed by `bindShellKeys` in `player`). */
  key(code: string): void;
  /** A key in the name field (its own handler): Enter submits `value`, Esc goes back. */
  entryKey(code: string, value: string, now: number): void;
}

const CONFIRM = new Set(['Enter', 'NumpadEnter', 'Space']);

export function createPlayerMenu(opts: PlayerMenuOptions): PlayerMenu {
  let mode: 'list' | 'entry' = 'list';
  let focus = 0;
  let error: { text: string; at: number } | null = null;
  const hasProfiles = () => opts.db.all().length > 0;
  const rows = () => [
    ...opts.db.all().map((p) => `${p.name.toUpperCase()}   ${p.coins} GOLD`),
    '+ NEW PLAYER',
  ];

  return {
    open() {
      mode = hasProfiles() ? 'list' : 'entry';
      focus = 0;
      error = null;
    },
    view(now) {
      if (mode === 'entry') {
        const shown = error && now - error.at < opts.timing.nameErrorMs ? error.text : null;
        return { mode, error: shown, canGoBack: hasProfiles() };
      }
      return { mode, rows: rows(), focus };
    },
    key(code) {
      if (mode !== 'list') return;
      const n = opts.db.all().length + 1;
      if (code === 'ArrowUp' || code === 'KeyW') focus = (focus - 1 + n) % n;
      else if (code === 'ArrowDown' || code === 'KeyS') focus = (focus + 1) % n;
      else if (CONFIRM.has(code)) {
        const profile = opts.db.all()[focus];
        if (!profile) mode = 'entry';
        else opts.confirm(() => opts.activate(profile.name));
      }
    },
    entryKey(code, value, now) {
      if (mode !== 'entry') return;
      if (code === 'Escape' && hasProfiles()) {
        mode = 'list';
        focus = 0;
        error = null;
      } else if (code === 'Enter' || code === 'NumpadEnter') {
        const check = validateName(
          value,
          opts.db.all().map((p) => p.name),
        );
        if (!check.ok) {
          error = { text: NAME_ERRORS[check.error], at: now };
          return;
        }
        error = null;
        opts.confirm(() => {
          opts.db.add(check.name);
          opts.activate(check.name);
        });
      }
    },
  };
}
