/**
 * Headless level runs (spec: Mummies → self-thinning): a generated level loaded into a
 * sim the way the director's `building` loads it, and a hero that walks its fair route.
 */
import { levelBlades } from '@core/blade';
import { generateLevel, isFair, LEVEL_CONFIGS } from '@core/generator';
import type { GeneratedLevel, LevelConfig, MummyTrap } from '@core/generator';
import type { Dir } from '@core/grid-input';
import { levelFlames, levelSpikes } from '@core/hazards';
import { createSim } from '@game/sim';
import type { Sim } from '@game/sim';
import { createGameState } from '@game/state';

export interface LevelRun {
  sim: Sim;
  level: GeneratedLevel;
  /** The fair route's moves, start → key (→ key2) → chest. */
  moves: Dir[];
  /** One update. */
  tick(): void;
  /** Take one move and tick until it lands, is cut, or doesn't start. */
  step(dir: Dir): void;
}

const dirOf = (dc: number, dr: number): Dir =>
  dc > 0 ? 'east' : dc < 0 ? 'west' : dr > 0 ? 'south' : 'north';

/**
 * Level `index` for `seed`, playing, with its hazards and mummies (as the director builds it).
 * `configs` extends `LEVEL_CONFIGS` for candidate levels past v2's last (`generateLevel`).
 */
export function levelRun(
  index: number,
  seed: number,
  configs: readonly LevelConfig[] = LEVEL_CONFIGS,
): LevelRun {
  const machine = createGameState();
  const sim = createSim({ machine });
  const level = generateLevel(index, seed, configs);
  machine.go('building');
  sim.load({
    ...level,
    flames: levelFlames(level.traps, seed),
    spikes: levelSpikes(level.traps, seed),
    blades: levelBlades(level.traps, seed),
    mummies: level.traps.filter((t): t is MummyTrap => t.type === 'mummy'),
  });
  machine.go('entering');
  machine.go('playing');
  const fair = isFair(level);
  if (!fair.fair) throw new Error(`level ${index} seed ${seed} is unfair: ${fair.reason}`);
  const moves: Dir[] = [];
  for (let i = 1; i < fair.route.length; i++) {
    const [c0, r0] = fair.route[i - 1] ?? [0, 0];
    const [c1, r1] = fair.route[i] ?? [0, 0];
    moves.push(dirOf(c1 - c0, r1 - r0));
  }
  const tick = () => sim.update();
  return {
    sim,
    level,
    moves,
    tick,
    step(dir) {
      while (sim.snapshot().hitStop) tick();
      sim.input.press(dir);
      sim.input.release(dir);
      tick();
      while (sim.snapshot().moving) tick();
    },
  };
}
