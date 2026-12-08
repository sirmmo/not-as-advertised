// Loads a game folder (FORMAT.md): game.toml names every other file; they are read with `read`
// (fetch in the browser, the file system in Node), parsed, and gathered into one object G. check(G)
// lists what does not fit together (a chapter naming a missing level, an encounter unlocking a
// bestiary entry that is not there...), so a broken folder says why instead of failing in play.

import { parseToml } from './toml.js';
import { flatten } from './i18n.js';
import { TYPES } from './patterns.js';
import { solveRound } from './kinds/doors.js';

export const MECHANICS = ['grid', 'doors', 'merge', 'quiz'];
export const PHASES = ['ad', 'levels', 'install', 'store', 'download', 'app', 'reveal', 'build', 'credits'];

/** read(path) -> Promise<string>, paths relative to the game folder. Returns G (with G.files: path -> parsed value). */
export async function loadGame(read) {
  const files = {};
  const parse = async (path) => { const v = parseToml(await read(path), path).value; files[path] = v; return v; };
  const game = await parse('game.toml');
  const G = { game, files, levels: [], level: {}, kinds: {}, apps: {}, chapters: [], encounters: {}, bestiary: [], entry: {}, items: [], recipes: [], i18n: {}, art: {} };
  for (const f of game.files.levels) for (const l of (await parse(f)).level || []) { G.levels.push(l); G.level[l.id] = l; }
  for (const k of (await parse(game.files.kinds)).kind) G.kinds[k.id] = k;
  for (const f of game.files.apps) {
    const a = await parse(f);
    G.apps[a.id] = a;
    for (const [id, e] of Object.entries(a.encounter || {})) G.encounters[id] = { id, app: a.id, ...e };
  }
  G.chapters = (await parse(game.files.chapters)).chapter;
  for (const e of (await parse(game.files.bestiary)).entry) { G.bestiary.push(e); G.entry[e.id] = e; }
  const items = await parse(game.files.items);
  G.items = items.items; G.recipes = items.recipe;
  G.settings = await parse(game.files.settings);
  G.hero = await parse(game.files.hero);
  for (const lang of game.languages) G.i18n[lang] = flatten(await parse(`i18n/${lang}.toml`));
  for (const a of game.files.art || []) G.art[a.replace(/^art\/|\.svg$/g, '')] = await read(a);
  return G;
}

/** Everything that does not fit together, as messages (empty when the folder is sound). */
export function check(G) {
  const err = [];
  const need = (ok, msg) => { if (!ok) err.push(msg); };
  for (const l of G.levels) {
    need(G.kinds[l.kind], `level ${l.id}: unknown kind ${l.kind}`);
    need(MECHANICS.includes(l.mechanic), `level ${l.id}: unknown mechanic ${l.mechanic}`);
    if (G.kinds[l.kind]) need(G.kinds[l.kind].mechanic === l.mechanic, `level ${l.id}: kind ${l.kind} is mechanic ${G.kinds[l.kind].mechanic}`);
    if (l.mechanic === 'doors') for (const r of l.round) { const s = solveRound(r); need(s.length === 1 && s[0] === r.answer, `level ${l.id}: a round's answer is ${r.answer}, the signs allow ${s.join(',') || 'none'}`); }
    if (l.mechanic === 'merge') {
      for (const i of [...l.board, l.target]) need(G.items.includes(i), `level ${l.id}: unknown item ${i}`);
    }
    if (l.mechanic === 'quiz') for (const q of l.question) need(q.answers.filter((a) => a.right).length === 1, `level ${l.id}: question ${q.id} needs exactly one right answer`);
  }
  for (const r of G.recipes) for (const i of [r.a, r.b, r.out]) need(G.items.includes(i), `recipe: unknown item ${i}`);
  const used = new Set();
  for (const c of G.chapters) {
    need(!c.app || G.apps[c.app], `chapter ${c.id}: unknown app ${c.app}`);
    for (const p of c.phases) need(PHASES.includes(p), `chapter ${c.id}: unknown phase ${p}`);
    for (const id of c.levels) { need(G.level[id], `chapter ${c.id}: unknown level ${id}`); used.add(id); }
  }
  for (const l of G.levels) need(used.has(l.id), `level ${l.id} is in no chapter`);
  for (const a of Object.values(G.apps)) {
    for (const b of a.beat) {
      if (b.encounter) need(G.encounters[b.encounter], `app ${a.id}: unknown encounter ${b.encounter}`);
      if (b.tap) need((a.action || []).some((x) => x.id === b.tap), `app ${a.id}: unknown action ${b.tap}`);
    }
    for (const u of [].concat(a.store?.unlock || [])) need(G.entry[u], `app ${a.id}: unknown bestiary entry ${u}`);
  }
  for (const e of Object.values(G.encounters)) {
    need(TYPES.includes(e.type), `encounter ${e.id}: unknown type ${e.type}`);
    for (const u of [].concat(e.unlock || [])) need(G.entry[u], `encounter ${e.id}: unknown bestiary entry ${u}`);
    if (e.ad_levels) for (const id of e.ad_levels) need(G.level[id], `encounter ${e.id}: unknown level ${id}`);
  }
  for (const b of G.bestiary) need(b.sources.length >= 2, `bestiary ${b.id}: at least two sources`);
  return err;
}

/** The text keys each thing needs, in every language (for the tests and for translators). */
export function textKeys(G) {
  const keys = [];
  for (const k of Object.keys(G.kinds)) keys.push(`kind.${k}.name`, `kind.${k}.headline`, `kind.${k}.goal`);
  for (const a of Object.values(G.apps)) {
    keys.push(`app.${a.id}.name`, `app.${a.id}.tagline`, `app.${a.id}.developer`, `app.${a.id}.store_text`, `app.${a.id}.mascot`);
    for (const c of a.currencies) keys.push(`cur.${c.id}`);
    for (const x of a.action || []) keys.push(`app.${a.id}.action.${x.id}`);
    for (const b of a.beat) if (b.line) keys.push(`app.${a.id}.line.${b.line}`);
    for (const e of Object.values(G.encounters).filter((x) => x.app === a.id)) keys.push(`enc.${e.id}.title`);
    keys.push(`app.${a.id}.review`, `app.${a.id}.honest`, `app.${a.id}.outro`);
  }
  for (const e of Object.values(G.encounters)) keys.push(`enc.${e.id}.title`);
  for (const c of G.chapters) keys.push(`chapter.${c.id}.title`, `chapter.${c.id}.intro`);
  for (const h of G.hero.situations) keys.push(`hero.${h}`);
  for (const b of G.bestiary) keys.push(`best.${b.id}.name`, `best.${b.id}.short`, `best.${b.id}.spot`, `best.${b.id}.long`, `best.${b.id}.met`);
  for (const i of G.items) keys.push(`item.${i}`);
  for (const t of G.settings.toggle) keys.push(`set.${t.id}`, `set.${t.id}_d`);
  for (const p of Object.keys(G.settings.preset)) keys.push(`set.preset_${p}`, `set.preset_${p}_d`);
  for (const l of G.levels) if (l.mechanic === 'quiz') for (const q of l.question) { keys.push(`quiz.${q.id}.q`, `quiz.${q.id}.why`); q.answers.forEach((_, i) => keys.push(`quiz.${q.id}.a${i + 1}`)); }
  return keys;
}
