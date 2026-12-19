import { describe, expect, it } from 'vitest';
import { createDevSim } from '@game/dev-sim';
import { createFixedLoop } from '@game/loop';
import { createRunTally, createSim } from '@game/sim';
import { createGameState } from '@game/state';

describe('dev sim snapshot', () => {
  it('carries the director’s level index, stateSinceMs, final and winLocked', () => {
    const machine = createGameState();
    const sim = createSim({ machine, tally: createRunTally() });
    const loop = createFixedLoop({ update: () => sim.update(), render: () => {} });
    const game = { levelIndex: 3, stateSinceMs: 1250, final: false, winLocked: true };
    const dev = createDevSim(sim, loop, game, new EventTarget());
    expect(dev.snapshot()).toMatchObject({
      levelIndex: 3,
      stateSinceMs: 1250,
      final: false,
      winLocked: true,
      paused: false,
    });
    game.stateSinceMs = 2000;
    game.final = true;
    game.winLocked = false;
    // Read live, not captured.
    expect(dev.snapshot()).toMatchObject({ stateSinceMs: 2000, final: true, winLocked: false });
  });
});
