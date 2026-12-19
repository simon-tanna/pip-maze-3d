/** The Win's and the Final Win's copy (M3 spec: The shell → Win and Final Win; ticket 12). */
import { describe, expect, it } from 'vitest';
import { winCopy } from '@ui/win-copy';

describe('winCopy', () => {
  it('an ordinary Win: the chamber cleared (1-based), the treasure, and the continue prompt', () => {
    expect(winCopy({ final: false, levelIndex: 2, runCoins: 9, balance: 40 })).toEqual({
      headline: 'CHAMBER 3 CLEARED',
      subline: 'You found the treasure!',
      tally: null,
      prompt: 'PRESS ANY KEY TO CONTINUE',
    });
  });

  it('the Final Win: the temple, every chamber, the run’s gold and the balance, and play again', () => {
    expect(winCopy({ final: true, levelIndex: 9, runCoins: 57, balance: 212 })).toEqual({
      headline: 'THE TEMPLE IS YOURS',
      subline: 'Every chamber cleared.',
      tally: '57 GOLD THIS RUN · 212 GOLD TOTAL',
      prompt: 'PRESS ANY KEY TO PLAY AGAIN',
    });
  });
});
