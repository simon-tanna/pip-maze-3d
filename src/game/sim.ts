/**
 * The hero's simulation on the grid (spec: Simulation). One `update()` is one fixed
 * 1/60 s tick; every rule runs on simulation milliseconds counted from those ticks.
 *
 * - Steps are grid-snap, `STEP_MS` per tile. The hero takes the destination tile at step
 *   start. A step lands on the first tick at or after its end, and a chained step starts
 *   at the previous step's end (not the landing tick), so its overshoot carries and held
 *   walking averages exactly `STEP_MS` per tile.
 * - Input (`@core/grid-input`) moves the hero only while the machine is `playing`. Held
 *   and buffered keys keep their state while locked and fire on the first tick after.
 * - `levelMs` is the level's hazard clock: 0 when `entering` begins.
 * - Pickups (`@core/pickups`) run on landing, after `landed`, in v2's order coin → key →
 *   chest. Coins bank at once into the `RunTally` total, which outlives the level's sim.
 * - Whole-tile hazards (`@core/hazards`): flames, floor spikes and wall spikes (ADR 0003)
 *   share one path. Each kind supplies its clock and its lethal state (a flame's
 *   `on`, a spike's `up`) in `TILE_HAZARD_KINDS`. A hazard kills the hero on its tile while
 *   lethal: checked on landing (before pickups, so a death beats the chest) and when it
 *   goes live (the occupant re-check). Kills happen only while `playing`, never while
 *   `dying` or in grace, and not with `ignoreHazards`. Grace ending re-checks nothing.
 * - Blades (`@core/blade`, ADR 0002) turn on the hazard clock and kill on contact: every
 *   tick, after the flames and before a landing, the blade outline is tested against the
 *   body capsule at the hero's `stepPosition` (mid-step included), with the same gates.
 * - Tick order (fixed): 1. `levelMs` and the death timers; 2. hazard states and go-lives;
 *   3. mummies; 4. contacts (blades vs the hero, blades vs each mummy, each mummy vs the
 *   hero); 5. the hero's landing and input, skipped while dying. Steps 1–4 run every tick;
 *   the first hero kill in a tick wins and sets its `DeathCause` (`died.cause`,
 *   `heroDeathCause()`). Mummy deaths that tick still happen.
 * - Mummies (`@core/mummy-ai`, ADRs 0004–0005): one controller per `MummyTrap`, built on
 *   `load` and ticked on the hazard clock in trap order, so hit-stop and `leaving` freeze
 *   them. A mummy dies (for the rest of the level) on landing on a live whole-tile hazard,
 *   when one goes live on its logical tile, or on blade contact mid-step (no grace). A
 *   surviving landing re-checks the hero against flames only (v2's `checkHazards`). The
 *   hero dies when its centre and a live mummy's, both mid-step, are under two capsule
 *   radii apart (`bodiesTouch`), with the hero's usual gates. `ignoreHazards` stops those
 *   kills too; `mummiesOff` takes the level's mummies out of the sim entirely, and switching
 *   it back on mid-level rebuilds the live ones at home, in `patrol`, on the current clock.
 * - Death (`DEATH_TIMING`): at t = 0 the step is cut, the hero takes the start tile facing
 *   south and drops its most recent key; at `gone` it respawns with `graceMs` of grace;
 *   at `unlock` input moves it again (held or buffered keys fire). Coins are untouched.
 * - Hit-stop (`HIT_STOP`): a key pickup skips the next `hitStopTicks()` updates whole, so
 *   the sim clock, the hazard clock, the step, the death timers and input all hold, and the
 *   views (which draw sim time) freeze with them. None on death.
 *
 * Pure game logic: no three.js, no DOM.
 */
import { createGridInput, DIR_DELTA } from '@core/grid-input';
import type { Dir, GridInput } from '@core/grid-input';
import { tileToWorld } from '@core/grid';
import type { GridPos, WorldXZ } from '@core/grid';
import type { TileMap } from '@core/generator';
import { startTile } from '@core/level';
import { flameClock, spikeClock } from '@core/hazards';
import type { Flame, FlameState, Spike, SpikeState } from '@core/hazards';
import { bladeAngle, bladeTouches, bodiesTouch } from '@core/blade';
import type { Blade } from '@core/blade';
import { createPickups } from '@core/pickups';
import type { PickupLayout } from '@core/pickups';
import { STEP_MS, stepPosition } from '@core/step';
import { SPAWN_SAFE_RADIUS, tilesWithin } from '@core/generator';
import type { MummyTrap } from '@core/generator';
import { createGridPathfinder } from '@core/grid-path';
import type { GridPathfinder } from '@core/grid-path';
import { createMummy } from '@core/mummy-ai';
import type { Mummy, MummyState } from '@core/mummy-ai';
import type { GameState, MachineState } from './state';

/** Fixed update ticks per simulated second (matches `createFixedLoop`'s default step). */
export const TICKS_PER_SECOND = 60;
export const TICK_MS = 1000 / TICKS_PER_SECOND;

/** The death sequence, ms after the kill (v2 `resetPip`, `RESPAWN_GRACE_MS`). */
export const DEATH_TIMING = {
  /** The hero respawns on the start tile and grace begins. */
  gone: 270,
  /** Input moves the hero again. */
  unlock: 530,
  /** Hazards ignore the hero this long after the respawn. */
  graceMs: 1000,
} as const;

/** Hit-stop on a key pickup, in skipped update ticks (v2 `hitStop(scene, 60)`; 20 ms reduced). */
export const HIT_STOP = {
  keyTicks: 4,
  /** Under reduced motion. */
  reducedTicks: 1,
} as const;

/** Float slack for "at or after" threshold checks on tick-derived times. */
const TIME_EPSILON = 1e-6;

/** The hazards that kill over their whole tile (spec: Simulation → One path). */
export type TileHazardType = 'flame' | 'floorSpike' | 'wallSpike';
type TileState = FlameState | SpikeState;

interface TileHazardKind {
  /** The state and ms into it at hazard-clock time `t`. */
  clock(t: number, phase: number): { state: TileState; intoMs: number };
  /** The one state that kills; entering it is the go-live. */
  lethal: TileState;
}

/** Each whole-tile kind's clock and lethal state. A new kind is one entry here. */
const TILE_HAZARD_KINDS: Readonly<Record<TileHazardType, TileHazardKind>> = {
  flame: { clock: flameClock, lethal: 'on' },
  floorSpike: { clock: spikeClock, lethal: 'up' },
  wallSpike: { clock: spikeClock, lethal: 'up' },
};

/**
 * What killed the hero (spec: Kill order and death cause). Only a mummy kill sets `from`:
 * the killing mummy's mid-step position on the kill tick.
 */
export interface DeathCause {
  kind: TileHazardType | 'blade' | 'mummy';
  from?: WorldXZ;
}

/** One whole-tile hazard in the level, and its state as of the last tick. */
interface TileHazard {
  type: TileHazardType;
  tile: GridPos;
  phase: number;
  state: TileState | undefined;
}

export interface SimSnapshot {
  tile: GridPos;
  facing: Dir;
  moving: boolean;
  machine: MachineState;
  /** Simulation time since boot, ms. */
  simMs: number;
  /** The level's hazard clock, ms since `entering` began (0 before). */
  levelMs: number;
  ignoreHazards: boolean;
  /** Keys collected this level. */
  keys: number;
  requiredKeys: 1 | 2;
  /** The run tally's coin total (banked at pickup). */
  coins: number;
  /** From a kill until input unlocks (`DEATH_TIMING.unlock`). */
  dying: boolean;
  /** Hazards ignore the hero (`DEATH_TIMING.graceMs` from the respawn). */
  grace: boolean;
  /** Inside a hit-stop: the next update is skipped (and a key press waits for it to end). */
  hitStop: boolean;
  /** Updates skipped by hit-stops since boot (e2e reads it). */
  skippedTicks: number;
}

/**
 * What a run keeps across its levels (in memory, lost on reload): the coins banked so far.
 * The glossary's _Run_; not "session".
 */
export interface RunTally {
  coins: number;
}

export function createRunTally(): RunTally {
  return { coins: 0 };
}

/** Where something happened: its tile and the tile centre in world space. */
interface At {
  tile: GridPos;
  world: WorldXZ;
}

export interface SimEvents {
  /** A step started: the hero already holds `to` (`tile` and `world` are `to`). */
  step: At & { from: GridPos; to: GridPos; dir: Dir };
  /** A step ended on `tile`. */
  landed: At;
  /** A coin was picked up and banked: `total` is the run tally's new total. */
  coin: At & { total: number };
  /** Key `index` was collected: `keys` is the new count. */
  key: At & { index: number; keys: number };
  /** Key `index` appeared (key 2 once key 1 is collected). */
  keyRevealed: At & { index: number };
  /** Key `index` was dropped and respawns on its tile: `keys` is the new count. */
  keyLost: At & { index: number; keys: number };
  /** An uncollected key `index` was hidden again (key 2, when key 1 is lost). */
  keyHidden: At & { index: number };
  /** Landed on the chest without every required key. */
  chestLocked: At;
  /** Landed on the chest with every required key. */
  chestOpened: At;
  /** A whole-tile hazard on `tile` turned lethal (a flame went `on`, a spike `up`). */
  hazardLive: At & { type: TileHazardType };
  /** The hero was killed on `tile` (where it stood, or where its step was cut). */
  died: At & { cause: DeathCause };
  /** The hero respawned on the start tile (`tile`); grace begins. */
  respawned: At;
  /** Mummy `index` (trap order) entered `state` at level time `atMs`. */
  mummyState: { index: number; state: MummyState; atMs: number };
  /** Mummy `index` died at `position` (where it was drawn, for the crumble). */
  mummyDied: {
    index: number;
    atMs: number;
    position: WorldXZ;
    cause: Exclude<DeathCause['kind'], 'mummy'>;
  };
}

/** A mummy as of the last tick (for views, the dev overlay and e2e). */
export interface MummyNow {
  /** Trap order; stable after deaths. */
  index: number;
  state: MummyState;
  /** The step in progress (`from` → `to`), or `from` = `to` = its tile between steps. */
  from: GridPos;
  to: GridPos;
  /** 0–1 along the step (1 between steps). */
  progress: number;
  facing: Dir;
  alive: boolean;
}

/** A flame and its state on the hazard clock now. */
export interface FlameNow extends Flame {
  state: FlameState;
  /** Ms into `state` on the same clock (`flameClock`): what the flame view animates from. */
  intoMs: number;
}

/** A spike (floor or wall, by `kind`; a wall spike carries its `axis`) and its state now. */
export type SpikeNow = Spike & {
  state: SpikeState;
  /** Ms into `state` on the same clock (`spikeClock`): what the spike view animates from. */
  intoMs: number;
};

/** A blade and its angle θ on the hazard clock now (degrees, `@core/blade`). */
export interface BladeNow extends Blade {
  angle: number;
}

/** What `load` swaps in: the map, its pickups, flames, floor and wall spikes, blades, mummies (default none). */
export type SimLevel = {
  map: TileMap;
  flames?: readonly Flame[];
  spikes?: readonly Spike[];
  blades?: readonly Blade[];
  mummies?: readonly MummyTrap[];
} & PickupLayout;

export interface Sim {
  /** One fixed tick. */
  update(): void;
  /** The grid input the keyboard (and dev `sim.press`) drives. */
  readonly input: GridInput;
  /** Dev/e2e switch: hazards ignore the hero (ticket 07's hazard checks); mummies can't kill it either. */
  ignoreHazards: boolean;
  /**
   * Dev/e2e switch: the level's mummies leave the sim (no ticks, deaths or kills; `mummies()`
   * is empty). Live. Back on, the live ones restart at home in `patrol` on the current level
   * clock (their timers didn't run while off); dead ones stay dead.
   */
  mummiesOff: boolean;
  snapshot(): SimSnapshot;
  /** Simulation time at `alpha` of the way to the next tick, ms (what render draws); alpha is ignored in a hit-stop. */
  timeAt(alpha: number): number;
  /** The level's hazard clock at `alpha` (`levelMs`, which stops when `leaving` begins). */
  levelAt(alpha: number): number;
  /** The hero's world position at `alpha`, from `stepPosition` mid-step. */
  heroPosition(alpha: number): WorldXZ;
  /**
   * The facing views draw: the snapshot's, except from a kill until `gone`, where it stays
   * the facing the hero died with (the sim's facing is already south), so the hero view
   * doesn't turn and the camera's lead doesn't drift off the death spot.
   */
  heroFacing(): Dir;
  /** A step is under way (the snapshot's `moving`, without building a snapshot). */
  heroMoving(): boolean;
  /** From a kill until the respawn at `DEATH_TIMING.gone` (the hero is not on the board). */
  heroFallen(): boolean;
  /**
   * Sim time of this level's latest kill, ms (null before one). The views time the death
   * sequence, the respawn pop and the grace flicker from it and `DEATH_TIMING`.
   */
  heroDiedAt(): number | null;
  /** What made this level's latest kill (null before one). */
  heroDeathCause(): DeathCause | null;
  on<K extends keyof SimEvents>(type: K, listener: (event: SimEvents[K]) => void): void;
  /**
   * Swap in the next level (state machine `building`): the hero goes to its start tile,
   * facing south; keys, pickups, the step and input reset. The clock, the run tally and
   * every listener carry over.
   */
  load(level: SimLevel): void;
  /**
   * The level's flames and their current states (for views and the dev overlay). The same
   * array and objects are refilled on every call: read them, don't keep them.
   */
  flames(): readonly FlameNow[];
  /** The level's spikes and their current states, refilled per call like `flames()`. */
  spikes(): readonly SpikeNow[];
  /** The level's blades and their current angles (for views and the dev overlay). */
  blades(): readonly BladeNow[];
  /** The level's mummies in trap order, dead ones included (`alive: false`); none while `mummiesOff`. */
  mummies(): readonly MummyNow[];
  /** Mummy `index`'s world position at `alpha` (mid-step included; where it died once dead). */
  mummyPosition(index: number, alpha: number): WorldXZ;
  /** Drop the most recent key (death, ticket 07). False when none is held. */
  dropKey(): boolean;
  /** Whether key `index` stands in the level (for the pickup view). */
  keyVisible(index: number): boolean;
  /** Whether coin `index` is still in the level. */
  coinVisible(index: number): boolean;
}

/** Before the first `load`: a lone start tile. */
const NO_LEVEL: TileMap = [[2]];
const NO_PICKUPS: PickupLayout = { coins: [], key: { col: -1, row: -1 }, key2: null };

interface Step {
  from: GridPos;
  to: GridPos;
  startMs: number;
}

export interface SimOptions {
  /**
   * The first level's map. Optional: a sim whose levels come from `load` (the director's
   * `building`) starts on a one-tile placeholder until the first load.
   */
  map?: TileMap;
  machine: GameState;
  /** The level's coins and keys (default: none; the map's chest stays locked). */
  pickups?: PickupLayout;
  /** The run's tally; pass the same one to every level's sim. */
  tally?: RunTally;
  /** The level's flames (default: none). */
  flames?: readonly Flame[];
  /** The level's floor and wall spikes (default: none). */
  spikes?: readonly Spike[];
  /** The level's blades (default: none). */
  blades?: readonly Blade[];
  /** The level's mummy traps (default: none). */
  mummies?: readonly MummyTrap[];
  /** Updates a key pickup skips (default `HIT_STOP.keyTicks`; main caps it under reduced motion). */
  hitStopTicks?: () => number;
  /**
   * False while the hero is out of play (the shell: `player`, `title`, `descending`, and an
   * `entering` that leads to one; ticket 09): mummies see no hero then. Read every tick;
   * `main.ts` wires it to the director. Default: always in play.
   */
  heroInPlay?: () => boolean;
}

interface Death {
  atMs: number;
  /** Where the hero was drawn when it died (the camera holds here until `gone`). */
  spot: WorldXZ;
  /** The facing the hero died with (drawn until `gone`). */
  facing: Dir;
  respawned: boolean;
}

export function createSim({
  map = NO_LEVEL,
  machine,
  pickups: layout = NO_PICKUPS,
  tally = createRunTally(),
  flames: initialFlames = [],
  spikes: initialSpikes = [],
  blades: initialBlades = [],
  mummies: initialMummies = [],
  hitStopTicks = () => HIT_STOP.keyTicks,
  heroInPlay = () => true,
}: SimOptions): Sim {
  let ticks = 0;
  /** Updates left to skip in the current hit-stop, and the running total skipped. */
  let frozen = 0;
  let skippedTicks = 0;
  let current = map;
  const now = () => (ticks * 1000) / TICKS_PER_SECOND;
  /**
   * The hazard clock, kept in ticks so `levelMs` depends only on the ticks since `entering`,
   * never on the absolute sim time (two runs that spent different times in the shell read
   * the same float; ticket 09's determinism test).
   */
  let levelStartTick: number | null = null;
  /** Set when `leaving` begins: the hazard clock stops there. */
  let levelEndTick: number | null = null;
  machine.onChange((to) => {
    if (to === 'entering') {
      levelStartTick = ticks;
      levelEndTick = null;
      resetTileHazards();
    } else if (to === 'leaving') levelEndTick = ticks;
  });

  let tile = startTile(map);
  let facing: Dir = 'south';
  let step: Step | null = null;
  /** While chaining on landing, the time the next step starts (the last step's end). */
  let chainStartMs: number | null = null;

  let pickups = createPickups(map, layout);
  /** Every whole-tile hazard: the flames first (`flameCount` of them), then the spikes. */
  let tileHazards: TileHazard[] = [];
  let flameCount = 0;
  const setTileHazards = (flames: readonly Flame[], spikes: readonly Spike[]) => {
    const entry = (type: TileHazardType, h: Flame | Spike): TileHazard => ({
      type,
      tile: h.tile,
      phase: h.phase,
      state: undefined,
    });
    flameCount = flames.length;
    tileHazards = [...flames.map((f) => entry('flame', f)), ...spikes.map((s) => entry(s.kind, s))];
    // One record per spike per level; `spikes()` refreshes their state in place.
    spikesNow = spikes.map((sp) => ({ ...sp, state: 'off', intoMs: 0 }));
  };
  /** What `flames()` and `spikes()` return: reused, so the per-frame calls allocate no array. */
  const flamesNow: FlameNow[] = [];
  let spikesNow: SpikeNow[] = [];
  setTileHazards(initialFlames, initialSpikes);
  let blades: readonly Blade[] = initialBlades;
  let death: Death | null = null;
  let diedAtMs: number | null = null;
  let deathCause: DeathCause | null = null;
  /** Grace lasts until this sim time (ms). */
  let graceUntilMs = -Infinity;
  const listeners: { [K in keyof SimEvents]: ((e: SimEvents[K]) => void)[] } = {
    step: [],
    landed: [],
    coin: [],
    key: [],
    keyRevealed: [],
    keyLost: [],
    keyHidden: [],
    chestLocked: [],
    chestOpened: [],
    hazardLive: [],
    died: [],
    respawned: [],
    mummyState: [],
    mummyDied: [],
  };
  const emit = <K extends keyof SimEvents>(type: K, event: SimEvents[K]) => {
    for (const l of listeners[type]) l(event);
  };

  const at = (t: GridPos) => tileToWorld(t.col, t.row);

  const levelMs = () =>
    levelStartTick === null
      ? 0
      : (((levelEndTick ?? ticks) - levelStartTick) * 1000) / TICKS_PER_SECOND;
  const inGrace = () => now() + TIME_EPSILON < graceUntilMs;
  const killable = () => machine.state === 'playing' && !death && !inGrace() && !self.ignoreHazards;
  const lethal = (h: TileHazard) => h.state === TILE_HAZARD_KINDS[h.type].lethal;
  /** The first whole-tile hazard lethal on `t` right now, if any. */
  const lethalAt = (t: GridPos) =>
    tileHazards.find((h) => h.tile.col === t.col && h.tile.row === t.row && lethal(h));

  /** Kill the hero. Callers check `killable()` first, so the first kill in a tick wins. */
  const kill = (cause: DeathCause) => {
    const spot = self.heroPosition(0);
    const diedFacing = facing;
    const where = { tile: { ...tile }, world: at(tile) };
    step = null;
    chainStartMs = null;
    tile = startTile(current);
    facing = 'south';
    death = { atMs: now(), spot, facing: diedFacing, respawned: false };
    diedAtMs = death.atMs;
    deathCause = cause;
    emit('died', { ...where, cause });
    self.dropKey();
  };

  /** The level's mummies in trap order (dead ones stay, so indices are stable). */
  let mummies: Mummy[] = [];
  let mummiesOff = false;
  /** Live mummies with their trap-order index (none while `mummiesOff`). */
  const liveMummies = (): [number, Mummy][] => {
    if (mummiesOff) return [];
    const live: [number, Mummy][] = [];
    mummies.forEach((m, i) => {
      if (!m.dead) live.push([i, m]);
    });
    return live;
  };
  const killMummy = (index: number, m: Mummy, cause: SimEvents['mummyDied']['cause']) => {
    const t = levelMs();
    m.kill(t);
    emit('mummyDied', { index, atMs: t, position: m.position(t), cause });
  };
  /** A surviving mummy landing re-checks the hero against flames only (v2's `checkHazards`). */
  const landingRecheck = () => {
    if (killable() && lethalAt(tile)?.type === 'flame') kill({ kind: 'flame' });
  };
  let mummyTraps: readonly MummyTrap[] = [];
  let mummyRefs: { pathfinder: GridPathfinder; safeZone: ReadonlySet<string> } | null = null;
  /** Trap `index`'s controller, its period starting at `startMs`. */
  const buildMummy = (index: number, startMs: number): Mummy => {
    const trap = mummyTraps[index];
    if (!trap || !mummyRefs) throw new RangeError(`no mummy trap ${index}`);
    return createMummy(
      trap,
      {
        map: current,
        ...mummyRefs,
        hero: () => (death || !heroInPlay() ? null : { ...tile }),
        isLiveForMummy: (col, row) => lethalAt({ col, row }) !== undefined,
        onLand(m) {
          const h = lethalAt({ col: m.col, row: m.row });
          if (h) killMummy(index, m, h.type);
          else landingRecheck();
        },
        onState: (state, atMs) => emit('mummyState', { index, state, atMs }),
      },
      startMs,
    );
  };
  const setMummies = (traps: readonly MummyTrap[]) => {
    mummyTraps = traps;
    if (traps.length === 0) {
      mummyRefs = null;
      mummies = [];
      return;
    }
    mummyRefs = {
      pathfinder: createGridPathfinder(current),
      safeZone: tilesWithin(current, startTile(current), SPAWN_SAFE_RADIUS),
    };
    mummies = traps.map((_, index) => buildMummy(index, 0));
  };
  /** `mummiesOff` back on: the live mummies restart now (their timers held while off). */
  const restartLiveMummies = () => {
    const t = levelMs();
    mummies = mummies.map((m, index) => (m.dead ? m : buildMummy(index, t)));
  };

  /**
   * Step 2: advance every whole-tile hazard to the current hazard clock. A go-live re-checks
   * its occupants: the hero (gated), and every live mummy whose logical tile it is.
   */
  const updateTileHazards = () => {
    const t = levelMs();
    for (const h of tileHazards) {
      const was = h.state;
      h.state = TILE_HAZARD_KINDS[h.type].clock(t, h.phase).state;
      if (!lethal(h) || was === h.state || was === undefined) continue;
      emit('hazardLive', { tile: { ...h.tile }, world: at(h.tile), type: h.type });
      if (killable() && h.tile.col === tile.col && h.tile.row === tile.row) kill({ kind: h.type });
      for (const [i, m] of liveMummies()) {
        if (m.col === h.tile.col && m.row === h.tile.row) killMummy(i, m, h.type);
      }
    }
  };

  /** Step 3: tick each live mummy in trap order (its landing death and re-check run inside). */
  const updateMummies = () => {
    const t = levelMs();
    for (const [, m] of liveMummies()) m.tick(t);
  };

  /** Contact: does any blade's outline touch a body capsule centred at `pos` this tick? */
  const bladeHit = ({ x, z }: WorldXZ) => {
    if (blades.length === 0) return false;
    const t = levelMs();
    return blades.some((b) => {
      const c = at(b.tile);
      return bladeTouches(bladeAngle(t, b.phase), z - c.z, x - c.x);
    });
  };

  /** Settle every whole-tile hazard's state at the current clock, firing no go-live. */
  const resetTileHazards = () => {
    const t = levelMs();
    for (const h of tileHazards) h.state = TILE_HAZARD_KINDS[h.type].clock(t, h.phase).state;
  };

  /** Step 1 (with the tick count): the death timers, respawn at `gone`, unlock at `unlock`. */
  const updateDeath = () => {
    if (!death) return;
    const since = now() - death.atMs + TIME_EPSILON;
    if (!death.respawned && since >= DEATH_TIMING.gone) {
      death.respawned = true;
      graceUntilMs = death.atMs + DEATH_TIMING.gone + DEATH_TIMING.graceMs;
      emit('respawned', { tile: { ...tile }, world: at(tile) });
    }
    if (since >= DEATH_TIMING.unlock) death = null;
  };

  /**
   * Step 4: the contact pass at this tick's positions. Blades against the hero (gated), blades
   * against each mummy (no grace), then each mummy against the hero (gated; ADR 0005).
   */
  const contactPass = () => {
    if (killable() && bladeHit(self.heroPosition(0))) kill({ kind: 'blade' });
    const t = levelMs();
    for (const [i, m] of liveMummies()) {
      if (bladeHit(m.position(t))) killMummy(i, m, 'blade');
    }
    for (const [, m] of liveMummies()) {
      if (!killable()) break;
      const from = m.position(t);
      if (bodiesTouch(self.heroPosition(0), from)) kill({ kind: 'mummy', from });
    }
  };

  /** Step 5: the hero's landing (hazards, then pickups), then input. Skipped while dying. */
  const updateHero = () => {
    if (death) return;
    if (step && now() + TIME_EPSILON >= step.startMs + STEP_MS) {
      const endMs = step.startMs + STEP_MS;
      step = null;
      land();
      chainStartMs = endMs;
      input.update();
      chainStartMs = null;
    } else if (!step) {
      input.update(); // held keys after an unlock
    }
  };

  const land = () => {
    emit('landed', { tile: { ...tile }, world: at(tile) });
    const hazard = killable() ? lethalAt(tile) : undefined;
    if (hazard) {
      kill({ kind: hazard.type });
      return;
    }
    for (const hit of pickups.land(tile)) {
      const where = { tile: hit.tile, world: at(hit.tile) };
      switch (hit.type) {
        case 'coin':
          tally.coins++;
          emit('coin', { ...where, total: tally.coins });
          break;
        case 'key':
          frozen = Math.max(frozen, hitStopTicks());
          emit('key', { ...where, index: hit.index, keys: hit.keys });
          break;
        case 'keyRevealed':
          emit('keyRevealed', { ...where, index: hit.index });
          break;
        case 'chestLocked':
        case 'chestOpened':
          emit(hit.type, where);
          break;
      }
    }
  };

  const walkable = (col: number, row: number) => {
    const v = current[row]?.[col];
    return v !== undefined && v !== 1;
  };

  const move = (dir: Dir): boolean => {
    if (machine.state !== 'playing' || step || death || frozen > 0) return false;
    const { dCol, dRow } = DIR_DELTA[dir];
    const to = { col: tile.col + dCol, row: tile.row + dRow };
    if (!walkable(to.col, to.row)) return false; // no move, no turn
    const from = tile;
    facing = dir;
    tile = to;
    step = { from, to, startMs: chainStartMs ?? now() };
    emit('step', { from, to, dir, tile: { ...to }, world: at(to) });
    return true;
  };

  const input = createGridInput({ move, now });

  const self: Sim = {
    input,
    ignoreHazards: false,
    get mummiesOff() {
      return mummiesOff;
    },
    set mummiesOff(off) {
      if (mummiesOff && !off) restartLiveMummies();
      mummiesOff = off;
    },
    update() {
      if (frozen > 0) {
        frozen--;
        skippedTicks++;
        return;
      }
      // The fixed tick order (spec: Kill order). Steps 1–4 run whatever the hero's state;
      // only the hero's own kill checks are gated (`killable`), so the first hero kill in a
      // tick wins and a kill always lands before the step it cuts.
      ticks++; // 1. levelMs advances with the tick count,
      updateDeath(); //   and the hero's death timers run.
      updateTileHazards(); // 2. Hazard states and this tick's go-lives.
      updateMummies(); // 3. Each live mummy, in trap order.
      contactPass(); // 4. Contacts at this tick's positions.
      updateHero(); // 5. The hero's landing, then input.
    },
    snapshot() {
      return {
        tile: { ...tile },
        facing,
        moving: step !== null,
        machine: machine.state,
        simMs: now(),
        levelMs: levelMs(),
        ignoreHazards: self.ignoreHazards,
        keys: pickups.keys,
        requiredKeys: pickups.requiredKeys,
        coins: tally.coins,
        dying: death !== null,
        grace: inGrace(),
        hitStop: frozen > 0,
        skippedTicks,
      };
    },
    timeAt(alpha) {
      // In a hit-stop the next tick is skipped, so there is nothing to interpolate toward.
      return now() + (frozen > 0 ? 0 : alpha * TICK_MS);
    },
    levelAt(alpha) {
      const running = levelStartTick !== null && levelEndTick === null && frozen === 0;
      return levelMs() + (running ? alpha * TICK_MS : 0);
    },
    heroPosition(alpha) {
      if (death && !death.respawned) return death.spot;
      if (!step) return tileToWorld(tile.col, tile.row);
      return stepPosition(step.from, step.to, (self.timeAt(alpha) - step.startMs) / STEP_MS);
    },
    heroFacing() {
      return death && !death.respawned ? death.facing : facing;
    },
    heroMoving() {
      return step !== null;
    },
    heroFallen() {
      return death !== null && !death.respawned;
    },
    heroDiedAt: () => diedAtMs,
    heroDeathCause: () => deathCause,
    on(type, listener) {
      listeners[type].push(listener);
    },
    load(level) {
      current = level.map;
      pickups = createPickups(level.map, level);
      tile = startTile(level.map);
      facing = 'south';
      step = null;
      chainStartMs = null;
      levelStartTick = null;
      levelEndTick = null;
      setTileHazards(level.flames ?? [], level.spikes ?? []);
      blades = level.blades ?? [];
      setMummies(level.mummies ?? []);
      resetTileHazards();
      death = null;
      diedAtMs = null;
      deathCause = null;
      graceUntilMs = -Infinity;
      frozen = 0;
      input.clear();
    },
    flames: () => {
      // One array, refilled per call (the flame view reads it every frame). The clock is
      // the rule's: `levelMs` moves only on ticks, so this is the state the last tick set.
      const t = levelMs();
      flamesNow.length = flameCount;
      for (let i = 0; i < flameCount; i++) {
        const f = tileHazards[i];
        if (!f) continue;
        const now = (flamesNow[i] ??= { tile: f.tile, phase: 0, state: 'off', intoMs: 0 });
        const c = flameClock(t, f.phase);
        now.tile = f.tile;
        now.phase = f.phase;
        now.state = c.state;
        now.intoMs = c.intoMs;
      }
      return flamesNow;
    },
    spikes: () => {
      const t = levelMs();
      for (const now of spikesNow) {
        const c = spikeClock(t, now.phase);
        now.state = c.state;
        now.intoMs = c.intoMs;
      }
      return spikesNow;
    },
    blades: () => {
      const t = levelMs();
      return blades.map((b) => ({ ...b, angle: bladeAngle(t, b.phase) }));
    },
    mummies: () => {
      if (self.mummiesOff) return [];
      const t = levelMs();
      return mummies.map((m, index) => {
        const s = m.step;
        return {
          index,
          state: m.state,
          from: s ? { ...s.from } : { col: m.col, row: m.row },
          to: s ? { ...s.to } : { col: m.col, row: m.row },
          progress: s ? Math.min(Math.max((t - s.startMs) / s.durationMs, 0), 1) : 1,
          facing: m.facing,
          alive: !m.dead,
        };
      });
    },
    mummyPosition(index, alpha) {
      const m = mummies[index];
      if (!m) throw new RangeError(`no mummy ${index}`);
      return m.position(self.levelAt(alpha));
    },
    dropKey() {
      const losses = pickups.loseKey();
      for (const loss of losses) {
        const where = { tile: loss.tile, world: at(loss.tile) };
        if (loss.type === 'keyHidden') emit('keyHidden', { ...where, index: loss.index });
        else emit('keyLost', { ...where, index: loss.index, keys: loss.keys });
      }
      return losses.length > 0;
    },
    keyVisible: (index) => pickups.keyVisible(index),
    coinVisible: (index) => pickups.coinVisible(index),
  };
  setMummies(initialMummies);
  resetTileHazards();
  return self;
}
