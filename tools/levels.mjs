// Level designer's check: for every grid level (or those whose id matches the argument), solves it
// by brute force and prints the ways to win, and the world after the recorded solution and after
// the ad's scripted failure, in characters.
//   node tools/levels.mjs [id-substring] [--draw]
import { readFileSync, readdirSync } from 'node:fs';
import { parseToml } from '../src/engine/toml.js';
import { createGrid, replay, solve, MAT } from '../src/engine/kinds/grid.js';

const want = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
const show = process.argv.includes('--draw');
const CH = { [MAT.EMPTY]: ' ', [MAT.WALL]: '#', [MAT.PIN]: '-', [MAT.WATER]: '~', [MAT.LAVA]: '^', [MAT.SAND]: ':', [MAT.GOLD]: '$', [MAT.STONE]: '=', [MAT.HERO]: 'H', [MAT.MONSTER]: 'M', [MAT.DRAIN]: 'D', [MAT.INK]: '%', [MAT.BLOCK]: 'B' };
const draw = (st) => {
  const out = [];
  for (let y = 0; y < st.H; y += 1) { let r = ''; for (let x = 0; x < st.W; x++) r += CH[st.mat[x + y * st.W]]; out.push(r); }
  return out.join('\n');
};
const dir = new URL('../game/levels/', import.meta.url);
for (const f of readdirSync(dir).filter((x) => x.endsWith('.toml')).sort()) {
  const doc = parseToml(readFileSync(new URL(f, dir), 'utf8'), f).value;
  for (const lv of doc.level || []) {
    if (lv.mechanic !== 'grid' && !lv.map) continue;
    if (want && !lv.id.includes(want)) continue;
    const t0 = Date.now();
    const st0 = createGrid(lv);
    const res = st0.pins.length || st0.slots.length ? solve(lv) : null;
    const sol = replay(lv, lv.solution || []);
    const fail = lv.fail ? replay(lv, lv.fail) : null;
    const m = lv.solution ? replay(lv, lv.solution, { mirror: true }) : null;
    const wins = res ? res.wins.map((w) => w.map((a) => (typeof a === 'string' ? a : a.t === 'slot' ? `+${a.i}` : a.t)).join('')).join(' ') : '-';
    console.log(`${lv.id}: start ${st0.status}; wins [${wins}] of ${res?.tried ?? '-'}; solution → ${sol.status}/${sol.reason} t${sol.tick} gold ${Math.round((sol.gold0 ? sol.mat.filter((x) => x === MAT.GOLD).length / sol.gold0 : 0) * 100)}%; mirrored → ${m?.status}; fail → ${fail ? `${fail.status}/${fail.reason}` : '-'} (${Date.now() - t0} ms)`);
    if (show) { console.log(draw(sol)); if (fail) console.log(draw(fail)); }
  }
}
