// Plays one grid level with the given actions and draws the world (every N ticks with --film):
//   node tools/try.mjs <level-id> '<json actions>' [--film N]
import { readFileSync, readdirSync } from 'node:fs';
import { parseToml } from '../src/engine/toml.js';
import { createGrid, act, step, MAT } from '../src/engine/kinds/grid.js';

const [id, json = '[]'] = process.argv.slice(2);
const film = process.argv.includes('--film') ? Number(process.argv[process.argv.indexOf('--film') + 1]) : 0;
const CH = { [MAT.EMPTY]: ' ', [MAT.WALL]: '#', [MAT.PIN]: '-', [MAT.WATER]: '~', [MAT.LAVA]: '^', [MAT.SAND]: ':', [MAT.GOLD]: '$', [MAT.STONE]: '=', [MAT.HERO]: 'H', [MAT.MONSTER]: 'M', [MAT.DRAIN]: 'D', [MAT.INK]: '%', [MAT.BLOCK]: 'B' };
const draw = (st) => { const o = []; for (let y = 0; y < st.H; y++) { let r = ''; for (let x = 0; x < st.W; x++) r += CH[st.mat[x + y * st.W]]; o.push(r); } return o.join('\n'); };
const dir = new URL('../game/levels/', import.meta.url);
let lv;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.toml'))) for (const l of parseToml(readFileSync(new URL(f, dir), 'utf8'), f).value.level || []) if (l.id === id) lv = l;
const st = createGrid(lv);
for (const a of JSON.parse(json)) act(st, typeof a === 'string' ? { t: 'pin', id: a } : a);
if (st.phase === 'plan') act(st, { t: 'go' });
for (let k = 0; k < 6000 && st.status === 'playing'; k++) {
  step(st);
  if (film && st.tick % film === 0) console.log(`t${st.tick}\n${draw(st)}`);
  if (st.quiet > 30 && st.tick > st.endTick) break;
}
console.log(`${st.status} ${st.reason} t${st.tick} ink ${st.inkUsed}/${st.ink} drained ${st.drained}\n${draw(st)}`);
