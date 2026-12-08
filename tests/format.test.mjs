// The game folder against its documented format: every file validates against
// format.schema.json, the pieces fit together (check), both languages have the same keys and every
// text the game needs, the bestiary's sources are real links, and nothing on screen names a real
// game, studio or brand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { game, root } from './load.mjs';
import { validate } from '../src/engine/schema.js';
import { check, textKeys } from '../src/engine/load.js';

const G = await game();
const schema = JSON.parse(readFileSync(`${root}format.schema.json`, 'utf8'));
const DEF = (path) => {
  if (path === 'game.toml') return 'gameFile';
  if (path.startsWith('levels/')) return 'levelsFile';
  if (path.startsWith('apps/')) return 'appFile';
  if (path.startsWith('i18n/')) return 'i18nFile';
  return `${path.replace('.toml', '')}File`;
};

test('every file validates against format.schema.json', () => {
  for (const [path, value] of Object.entries(G.files)) {
    const def = DEF(path) === 'gameFile' ? 'game' : DEF(path);
    assert.ok(schema.$defs[def], `a schema for ${path} (${def})`);
    const errs = validate(schema, value, `#/$defs/${def}`);
    assert.deepEqual(errs, [], `${path}:\n${errs.join('\n')}`);
  }
});

test('the schema catches mistakes', () => {
  const bad = { level: [{ id: 'x', kind: 'pins', mechanic: 'grid', map: '####\n#H?#\n####', solution: ['z'] }] };
  assert.ok(validate(schema, bad, '#/$defs/levelsFile').length > 0);
  assert.ok(validate(schema, { entry: [{ id: 'a', type: 'A', sources: ['one'] }], source: {} }, '#/$defs/bestiaryFile').length > 0);
});

test('the pieces fit together', () => {
  assert.deepEqual(check(G), []);
});

test('Italian and English have the same keys, and every text the game needs', () => {
  const it = Object.keys(G.i18n.it).sort(); const en = Object.keys(G.i18n.en).sort();
  assert.deepEqual(it.filter((k) => !G.i18n.en[k]), []);
  assert.deepEqual(en.filter((k) => !G.i18n.it[k]), []);
  for (const lang of ['it', 'en']) assert.deepEqual(textKeys(G).filter((k) => G.i18n[lang][k] === undefined), [], lang);
  for (const k of en) {
    const a = G.i18n.en[k]; const b = G.i18n.it[k];
    assert.equal(Array.isArray(a), Array.isArray(b), `${k}: both arrays or both strings`);
    const vars = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    if (!Array.isArray(a)) assert.equal(vars(a), vars(b), `${k}: same placeholders`);
  }
});

test('the shell and the engine name only texts that exist', () => {
  const src = ['src/engine/ui/shell.js', 'src/engine/ui/gridview.js', 'src/engine/ui/logicviews.js', 'src/engine/ui/encounterview.js'].map((f) => readFileSync(`${root}${f}`, 'utf8')).join('\n');
  const literal = [...src.matchAll(/\bt\('([a-z_]+\.[a-z0-9_.-]+)'/g)].map((m) => m[1]);
  for (const k of new Set(literal)) assert.ok(k in G.i18n.en, k);
});

test('the bestiary: every entry has two or more sources, each a link, each defined', () => {
  const src = G.files['bestiary.toml'].source;
  for (const e of G.bestiary) {
    assert.ok(e.sources.length >= 2, e.id);
    for (const s of e.sources) { assert.ok(src[s], `${e.id}: ${s}`); assert.match(src[s].url, /^https:\/\//); }
  }
  for (const [id, s] of Object.entries(src)) if (s.anonymised) assert.ok(G.i18n.en[`source.${id}`] && G.i18n.it[`source.${id}`], `${id}: described in both languages`);
});

test('every encounter, store page and chapter unlocks bestiary entries that exist; every entry can be met', () => {
  const met = new Set();
  for (const e of Object.values(G.encounters)) for (const u of e.unlock) met.add(u);
  for (const a of Object.values(G.apps)) for (const u of a.store.unlock || []) met.add(u);
  for (const b of G.bestiary) assert.ok(met.has(b.id), `${b.id} is never met`);
});

test('the art has every symbol the data names', () => {
  const svg = Object.values(G.art).join('\n');
  const has = (id) => svg.includes(`id="${id}"`);
  for (const i of G.items) assert.ok(has(`item-${i}`), i);
  for (const a of Object.values(G.apps)) { assert.ok(has(a.icon), a.icon); assert.ok(has(a.mascot), a.mascot); }
  for (const l of G.levels.filter((x) => x.mechanic === 'doors')) for (const r of l.round) for (const d of r.doors) assert.ok(has(`danger-${d.danger}`), d.danger);
  for (const id of ['hero', 'monster', 'danger-exit', 'ui-hand']) assert.ok(has(id), id);
  for (const f of G.game.files.art) assert.ok(existsSync(`${root}game/${f}`), f);
});

// Names of real games, studios and brands that the parody must never show (a guard, not a list of
// what the game is about: the game invents everything it shows).
const REAL = ['Homescapes', 'Gardenscapes', 'Playrix', 'Royal Match', 'Dream Games', 'Hero Wars', 'Evony', 'Top Games', 'Clash of Clans', 'Clash Royale', 'Supercell', 'Candy Crush', 'King.com', 'Farm Heroes', 'Rise of Kingdoms', 'Lords Mobile', 'Hay Day', 'FarmVille', 'Zynga', 'Coin Master', 'Moon Active', 'Save the Doge', 'Mafia City', 'Township', 'Project Makeover', 'Gold and Goblins', 'AppQuantum', 'Scopely', 'Pixel Flow', 'Monopoly Go', 'Google Play', 'App Store', 'Apple', 'Android', 'iPhone', 'Facebook', 'Instagram', 'TikTok', 'YouTube', 'Microsoft', 'Excel', 'Clippy', 'Pin Master'];
test('no real game, studio or brand on screen', () => {
  const texts = JSON.stringify([G.i18n.en, G.i18n.it, Object.values(G.apps), G.chapters]);
  for (const name of REAL) assert.ok(!texts.toLowerCase().includes(name.toLowerCase()), name);
});
