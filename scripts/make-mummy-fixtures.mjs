// Writes tests/fixtures/mummy-baseline.json by running pip-maze-v-2's own
// `createMummyController` (src/game/lib/mummy-ai.js) under a stub scene.
//
// - Timers are Phaser's real `Clock` (phaser/src/time/Clock.js from v2's node_modules),
//   driven one 1/60 s frame at a time. Delays are converted to frames (every MUMMY_TIMING
//   value is a whole number of frames) and each frame advances the clock by exactly 1, so
//   float drift can't move a boundary by a frame.
// - Tweens are stubbed as one-shot Clock events of the tween's duration (the only thing
//   the controller reads from a tween is its `onComplete`). `killTweensOf` removes them.
// - The visual helpers from `hazards.js` are no-ops; the module source is loaded with
//   that import swapped for a stub. v2 is read, never modified.
//
// Each scenario is a v2 generator-baseline chamber, a scripted hero track (a tile per frame,
// or null while "dying") and a scripted lethal schedule on the chamber's flame and spike
// tiles. A mummy that lands on a lethal tile is killed, as v2's `onStep` does. The trace
// records every frame on which a mummy's (state, tile, moving, dead) changes.
//
// Usage: node scripts/make-mummy-fixtures.mjs [path/to/pip-maze-v-2]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const v2Root = resolve(process.argv[2] ?? '../pip-maze-v-2');
const lib = (f) => pathToFileURL(resolve(v2Root, 'src/game/lib', f)).href;
// By file path: phaser's `exports` map doesn't expose its sources.
const require = createRequire(resolve(v2Root, 'package.json'));
const Clock = require(resolve(v2Root, 'node_modules/phaser/src/time/Clock.js'));

const stub =
  'data:text/javascript,' +
  encodeURIComponent(
    'export const createMummyVisual = () => ({ destroy() {} });' +
      'export const setMummyAlert = () => {}; export const setMummyFacing = () => {};',
  );
const source = readFileSync(resolve(v2Root, 'src/game/lib/mummy-ai.js'), 'utf8')
  .replace("'./constants.js'", `'${lib('constants.js')}'`)
  .replace("'./hazards.js'", `'${stub}'`)
  .replace("'./grid-path.js'", `'${lib('grid-path.js')}'`);
const { createMummyController } = await import(
  'data:text/javascript,' + encodeURIComponent(source)
);
const { createGridPathfinder } = await import(lib('grid-path.js'));
const { tilesWithin, SPAWN_SAFE_RADIUS } = await import(lib('generator.js'));

const FRAMES = 1500;
const MS_TO_FRAMES = (ms) => (ms * 60) / 1000;
const WALK = 8; // frames per hero tile
const LETHAL = { period: 120, on: 50 };

const baseline = JSON.parse(
  readFileSync(new URL('../tests/fixtures/generator-baseline.json', import.meta.url), 'utf8'),
);
const pick = (i, n) => baseline.filter((e) => e.i === i)[n];
const chambers = [pick(4, 0), pick(4, 1), pick(4, 2), pick(4, 3), pick(6, 0), pick(8, 0)];

/** Hero track as change points `[frame, col, row]`; col −1 means null (dying). */
function heroScripts(map, start, mummies, pf, level) {
  const walk = (track, from, to) => {
    let f = track.at(-1)[0];
    for (const t of pf.path(from, to) ?? []) track.push([(f += WALK), t.col, t.row]);
    return to;
  };
  const wait = (track, frames) => {
    const [f, c, r] = track.at(-1);
    track.push([f + frames, c, r]);
  };
  const home = { col: mummies[0].col, row: mummies[0].row };
  const s = [0, start.col, start.row];

  const approach = [s];
  walk(approach, start, home);
  wait(approach, 90);
  walk(approach, home, start);

  const killed = [s];
  walk(killed, start, home);
  killed.push([killed.at(-1)[0] + 1, -1, -1]);
  killed.push([killed.at(-1)[0] + 32, start.col, start.row]);

  const tour = [s];
  let at = start;
  for (const goal of [level.key, level.key2, { col: level.exitCol, row: level.exitRow }]) {
    if (!goal) continue;
    at = walk(tour, at, goal);
    wait(tour, 30);
  }
  return { idle: [s], approach, killed, tour };
}

const out = [];
for (const level of chambers) {
  const { map, traps } = level;
  const startRow = map.findIndex((row) => row.includes(2));
  const start = { col: map[startRow].indexOf(2), row: startRow };
  const mummies = traps.filter((t) => t.type === 'mummy');
  const lethal = traps
    .filter((t) => t.type === 'flame' || t.type === 'spike')
    .map((t, n) => [t.col, t.row, (n * 17) % LETHAL.period]);
  const pf = createGridPathfinder(map);
  const safeZone = tilesWithin(map, start, SPAWN_SAFE_RADIUS);

  for (const [name, heroTrack] of Object.entries(heroScripts(map, start, mummies, pf, level))) {
    let frame = 0;
    const hero = () => {
      let cur = heroTrack[0];
      for (const p of heroTrack) if (p[0] <= frame) cur = p;
      return cur[1] < 0 ? null : { col: cur[1], row: cur[2] };
    };
    const isLethal = (c, r) =>
      lethal.some(
        ([lc, lr, ph]) => lc === c && lr === r && (frame + ph) % LETHAL.period < LETHAL.on,
      );

    const clock = new Clock({
      sys: { events: { on() {}, once() {} }, game: { loop: { time: 0 } } },
    });
    const tweens = new Map();
    const scene = {
      time: { addEvent: (cfg) => clock.addEvent({ ...cfg, delay: MS_TO_FRAMES(cfg.delay) }) },
      tweens: {
        add: ({ targets, duration, onComplete }) => {
          const ev = clock.addEvent({
            delay: MS_TO_FRAMES(duration),
            callback: onComplete ?? (() => {}),
          });
          tweens.set(targets, [...(tweens.get(targets) ?? []), ev]);
        },
        killTweensOf: (t) => {
          for (const ev of tweens.get(t) ?? []) ev.remove();
          tweens.delete(t);
        },
      },
    };
    const controllers = mummies.map((trap) =>
      createMummyController(scene, trap, {
        map,
        pathfinder: pf,
        hero,
        isLethal,
        safeZone,
        onStep: (m) => {
          if (isLethal(m.col, m.row)) m.kill();
        },
      }),
    );
    const traces = controllers.map(() => []);
    const last = controllers.map(() => '');
    for (frame = 1; frame <= FRAMES; frame++) {
      clock.preUpdate();
      clock.update(frame, 1);
      controllers.forEach((m, n) => {
        const key = `${m.state} ${m.col},${m.row} ${m.moving ? 'm' : '-'}${m.dead ? ' x' : ''}`;
        if (key !== last[n]) traces[n].push(`${frame} ${key}`);
        last[n] = key;
      });
    }
    out.push({ i: level.i, seed: level.seed, scenario: name, heroTrack, lethal, traces });
  }
}

const header = {
  source: 'pip-maze-v-2 createMummyController under Phaser Clock, 1/60 s frames',
  frames: FRAMES,
  lethal: LETHAL,
};
const url = new URL('../tests/fixtures/mummy-baseline.json', import.meta.url);
writeFileSync(url, JSON.stringify({ ...header, scenarios: out }) + '\n');
console.log(`wrote ${out.length} scenarios to ${url.pathname}`);
