// Writes tests/fingerprints.json: each grid level's world after its recorded solution, as
// "<fingerprint>@<tick>". Run after a deliberate change to the physics or to a level.
import { writeFileSync, readFileSync } from 'node:fs';
import { loadGame } from '../src/engine/load.js';
import { replay, gridBytes } from '../src/engine/kinds/grid.js';
import { fingerprint } from '../src/engine/rng.js';

const root = new URL('..', import.meta.url);
const G = await loadGame(async (p) => readFileSync(new URL(`game/${p}`, root), 'utf8'));
const out = {};
for (const lv of G.levels.filter((l) => l.mechanic === 'grid')) {
  const st = replay(lv, lv.solution);
  out[lv.id] = `${fingerprint(gridBytes(st))}@${st.tick}`;
}
writeFileSync(new URL('tests/fingerprints.json', root), `${JSON.stringify(out, null, 1)}\n`);
console.log(`${Object.keys(out).length} fingerprints written`);
