// Writes tests/fixtures/generator-coins-route.json from pip-maze-v-2's own generator, and
// tests/fixtures/generator-wall-spikes.json from this repo's.
//
// v2's generator-baseline.json predates coins: it pins map, keys, traps and the exit only.
// This second fixture pins what the baseline can't, coin positions and the isFair route,
// for the same 72 (index, seed) pairs, so the TS port is proven against v2 field for field.
// v2 is read, never modified.
//
// Wall spikes (ADR 0003) aren't v2's, so their fixture is a regression pin of our own
// generator: the wall spikes, axis included, for levels 2–4 over the baseline's seeds.
//
// Usage: node scripts/make-generator-fixtures.mjs [path/to/pip-maze-v-2]
//   (defaults to ../pip-maze-v-2, relative to the current directory)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runnerImport } from 'vite';

const v2Root = resolve(process.argv[2] ?? '../pip-maze-v-2');
const { generateLevel, isFair } = await import(
  pathToFileURL(resolve(v2Root, 'src/game/lib/generator.js')).href
);

const baselineUrl = new URL('../tests/fixtures/generator-baseline.json', import.meta.url);
const baseline = JSON.parse(readFileSync(baselineUrl, 'utf8'));

const out = baseline.map(({ i, seed }) => {
  const level = generateLevel(i, seed);
  const fair = isFair(level);
  if (!fair.fair) throw new Error(`v2 level ${i} seed ${seed} is not fair: ${fair.reason}`);
  return { i, seed, coins: level.coins, route: fair.route };
});

const outUrl = new URL('../tests/fixtures/generator-coins-route.json', import.meta.url);
writeFileSync(outUrl, JSON.stringify(out));
console.log(`wrote ${out.length} entries from ${v2Root}`);

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const { module: ours } = await runnerImport(resolve(repoRoot, 'src/core/generator.ts'), {
  root: repoRoot,
  configFile: false,
  logLevel: 'silent',
});
const wallSpikes = baseline
  .filter(({ i }) => i >= 2 && i <= 4)
  .map(({ i, seed }) => {
    const level = ours.generateLevel(i, seed);
    if (level.wallSpikesDropped) throw new Error(`level ${i} seed ${seed} dropped its wall spikes`);
    return { i, seed, wallSpikes: level.traps.filter((t) => t.type === 'wallSpike') };
  });
const wallSpikesUrl = new URL('../tests/fixtures/generator-wall-spikes.json', import.meta.url);
writeFileSync(wallSpikesUrl, JSON.stringify(wallSpikes));
console.log(`wrote ${wallSpikes.length} wall spike entries`);
