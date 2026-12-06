// Writes tests/fixtures/grid-path-baseline.json from pip-maze-v-2's own lib/grid-path.js.
//
// v2 has no grid-path tests, so this records its answers on real chambers: the first
// generator-baseline map of each level index (0–8). Per map it pins
//   - paths start → key, start → chest, and start → chest with every trap tile blocked
//     (the goal exemption makes the chest reachable even when it is listed), plus
//     key → key2 when there is one;
//   - the distance field from start, flattened row-major;
//   - line of sight (range 5, v2's MUMMY_SIGHT) from start, key and chest to every tile,
//     as a row-major string of 0/1.
// v2 is read, never modified.
//
// Usage: node scripts/make-grid-path-fixtures.mjs [path/to/pip-maze-v-2]
//   (defaults to ../pip-maze-v-2, relative to the current directory)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const v2Root = resolve(process.argv[2] ?? '../pip-maze-v-2');
const { createGridPathfinder, hasLineOfSight } = await import(
  pathToFileURL(resolve(v2Root, 'src/game/lib/grid-path.js')).href
);

const SIGHT = 5;
const baselineUrl = new URL('../tests/fixtures/generator-baseline.json', import.meta.url);
const baseline = JSON.parse(readFileSync(baselineUrl, 'utf8'));

const firstPerIndex = baseline.filter((e, n) => baseline.findIndex((o) => o.i === e.i) === n);

const out = firstPerIndex.map(({ i, seed, map, key, key2, traps, exitCol, exitRow }) => {
  const rows = map.length;
  const cols = map[0].length;
  const startRow = map.findIndex((row) => row.includes(2));
  const start = { col: map[startRow].indexOf(2), row: startRow };
  const chest = { col: exitCol, row: exitRow };
  const trapTiles = new Set(traps.map((t) => `${t.col},${t.row}`));
  trapTiles.add(`${chest.col},${chest.row}`); // proves the goal is exempt
  const onTrap = (c, r) => trapTiles.has(`${c},${r}`);

  const pf = createGridPathfinder(map);
  const paths = [
    { from: start, to: key, blockTraps: false },
    { from: start, to: chest, blockTraps: false },
    { from: start, to: chest, blockTraps: true },
  ];
  if (key2) paths.push({ from: key, to: key2, blockTraps: true });
  for (const p of paths) p.route = pf.path(p.from, p.to, p.blockTraps ? onTrap : null);

  const field = pf.distanceField(start);
  const dist = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) dist.push(field.at(c, r));

  const los = [start, key, chest].map((from) => {
    let seen = '';
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++)
        seen += hasLineOfSight(map, from, { col: c, row: r }, SIGHT) ? '1' : '0';
    return { from, seen };
  });

  return { i, seed, paths, dist, los };
});

const outUrl = new URL('../tests/fixtures/grid-path-baseline.json', import.meta.url);
writeFileSync(outUrl, JSON.stringify(out));
console.log(`wrote ${out.length} entries from ${v2Root}`);
