/**
 * Keyboard → grid input (v2 `grid-input`'s Phaser wiring, on plain DOM events).
 * `keydown` presses (auto-repeats ignored: holding is the input's job), `keyup`
 * releases, and `blur` clears so a key released outside the window can't stick.
 */
import { KEY_DIRS } from '@core/grid-input';
import type { GridInput } from '@core/grid-input';
import type { MachineState } from './state';

interface KeyLike {
  code?: string;
  repeat?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
}

/** Modifier and lock keys: pressing one alone is never a shell key. */
const MODIFIER_CODE =
  /^(Shift|Control|Alt|Meta|OS)(Left|Right)?$|^(CapsLock|NumLock|ScrollLock|Fn|FnLock)$/;
/** F1–F24 belong to the browser (F5 reload, F12 devtools). */
const FUNCTION_CODE = /^F\d{1,2}$/;

/** True for a keydown the shell may act on: not a modifier, F-key or browser shortcut. */
function isShellKey(event: KeyLike): boolean {
  const code = event.code ?? '';
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return false;
  return !MODIFIER_CODE.test(code) && !FUNCTION_CODE.test(code);
}

/** A form field or contenteditable: its keys are its own (the name field, the dev panel). */
function isEditable(target: EventTarget | null): boolean {
  const t = target as { tagName?: string; isContentEditable?: boolean } | null;
  if (!t) return false;
  const tag = t.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable === true;
}

/** A shell key as the screens see it. */
export type ShellKey = KeyLike & { key?: string };

/**
 * The states whose keys the shell takes, each routed to its screen's handler
 * (`descending` and `closing` have none: their keys are consumed and dropped).
 */
const SHELL_STATES: readonly MachineState[] = ['player', 'title', 'descending', 'win', 'closing'];

export interface ShellKeyRouter {
  /** The machine's state now (read on every key). */
  state(): MachineState;
  /** A key on the Win screen (`continue()`, which refuses inside the lock). */
  win(event: ShellKey): void;
  /** A key on the Player screen (Enter confirms through `confirmPlayer(commit)`). */
  player(event: ShellKey): void;
  /** A key on the Title (Enter or Space: `descend()`, refused inside the lock). */
  title(event: ShellKey): void;
}

/**
 * The shell's keys (spec: The shell → Keys): a capture-phase `keydown` listener that, in
 * the shell's states, consumes the key (so grid input never sees it) and routes it to the
 * current screen. Outside them it does nothing, and grid input works as before. It never
 * touches a key aimed at an editable element, and ignores auto-repeats, modifier-only
 * presses, F-keys and anything held with Meta/Ctrl/Alt (browser shortcuts such as Cmd+R).
 * Bind it **before** `bindKeyboard` on the same target. Returns the unbind function.
 */
export function bindShellKeys(target: EventTarget, router: ShellKeyRouter): () => void {
  const onKeyDown = (event: Event) => {
    const state = router.state();
    if (!SHELL_STATES.includes(state)) return;
    if (isEditable(event.target) || !isShellKey(event as KeyLike)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (state === 'win') router.win(event as ShellKey);
    else if (state === 'player') router.player(event as ShellKey);
    else if (state === 'title') router.title(event as ShellKey);
  };
  target.addEventListener('keydown', onKeyDown, { capture: true });
  return () => target.removeEventListener('keydown', onKeyDown, { capture: true });
}

/** Listen on `target` (the window in the game). Returns the unbind function. */
export function bindKeyboard(
  target: EventTarget,
  input: Pick<GridInput, 'press' | 'release' | 'clear'>,
): () => void {
  const onKeyDown = (event: Event) => {
    const { code = '', repeat = false } = event as KeyLike;
    const dir = KEY_DIRS[code];
    if (!dir) return;
    event.preventDefault(); // arrows would scroll the page
    if (!repeat) input.press(dir);
  };
  const onKeyUp = (event: Event) => {
    const dir = KEY_DIRS[(event as KeyLike).code ?? ''];
    if (dir) input.release(dir);
  };
  const onBlur = () => input.clear();

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);
  return () => {
    target.removeEventListener('keydown', onKeyDown);
    target.removeEventListener('keyup', onKeyUp);
    target.removeEventListener('blur', onBlur);
  };
}
