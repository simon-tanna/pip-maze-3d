/**
 * The Win's and the Final Win's words (M3 spec: The shell → Win and Final Win; ticket 12).
 * Pure, so it's unit-tested in Node; `win-screen.ts` puts it in the shell frame's lower third.
 */

export interface WinFacts {
  /** The Final Win: the Win of the run's last level. */
  final: boolean;
  /** The level just cleared, 0-based. */
  levelIndex: number;
  /** The gold picked up this run (the run tally's `coins`). */
  runCoins: number;
  /** The active player's gold, all runs (`balance()`). */
  balance: number;
}

export interface WinCopy {
  headline: string;
  subline: string;
  /** The Final Win's tally; null on an ordinary Win. */
  tally: string | null;
  prompt: string;
}

export function winCopy({ final, levelIndex, runCoins, balance }: WinFacts): WinCopy {
  if (final) {
    return {
      headline: 'THE TEMPLE IS YOURS',
      subline: 'Every chamber cleared.',
      tally: `${runCoins} GOLD THIS RUN · ${balance} GOLD TOTAL`,
      prompt: 'PRESS ANY KEY TO PLAY AGAIN',
    };
  }
  return {
    headline: `CHAMBER ${levelIndex + 1} CLEARED`,
    subline: 'You found the treasure!',
    tally: null,
    prompt: 'PRESS ANY KEY TO CONTINUE',
  };
}
