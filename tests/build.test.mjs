// The builds: the service worker's files exist (and every file of the engine and the game folder
// is in its lists), the assembled build has what the page loads, and the Wavedash and itch.io dry
// runs pass (files, size, links); the manifest, the achievements and their icons and texts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, rmSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root, game } from './load.mjs';

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)).map((x) => `${f}/${x}`) : [f]));

test('every file the service worker keeps exists, and it keeps every file the game needs', () => {
  const sw = readFileSync(`${root}sw.js`, 'utf8');
  const lists = {};
  for (const name of ['SRC', 'GAME', 'ACHIEVEMENTS']) {
    const m = new RegExp(`const ${name} = \\[([\\s\\S]*?)\\]\\.map\\(\\(\\w\\) => \`([^\`]*)\\$\\{\\w\\}([^\`]*)\`\\)`).exec(sw);
    assert.ok(m, name);
    lists[name] = [...m[1].matchAll(/'([^']+)'/g)].map((x) => `${m[2]}${x[1]}${m[3]}`);
  }
  const core = [...(/const CORE = \[([\s\S]*?)\];/.exec(sw)[1]).matchAll(/'([^']+)'/g)].map((x) => x[1]).filter((f) => f !== './');
  for (const f of [...core, ...lists.SRC, ...lists.GAME, ...lists.ACHIEVEMENTS]) assert.ok(existsSync(join(root, f)), f);
  for (const f of walk(`${root}src`).filter((x) => x.endsWith('.js'))) assert.ok(lists.SRC.includes(`src/${f}`), `sw.js lacks src/${f}`);
  for (const f of walk(`${root}game`)) assert.ok(lists.GAME.includes(`game/${f}`), `sw.js lacks game/${f}`);
  assert.ok(sw.includes("const BUILD = '__BUILD__'") && sw.includes("const PREFIX = 'not-as-advertised-'"));
  assert.ok(sw.includes('key.startsWith(PREFIX)'), 'only our own caches are deleted');
});

test('the build is assembled, and passes the Wavedash and itch.io checks', () => {
  const out = mkdtempSync(join(tmpdir(), 'naa-'));
  execSync(`sh tools/assemble.sh ${out}`, { cwd: root });
  for (const f of ['index.html', 'src/main.js', 'src/engine/kinds/grid.js', 'game/game.toml', 'game/levels/pins.toml', 'game/i18n/it.toml', 'fonts/bangers.woff2', 'vendor/openachievements/openachievements.wasm', 'achievements.json', 'icons/icon-192.png']) assert.ok(existsSync(join(out, f)), f);
  assert.ok(!existsSync(join(out, 'sw.js')), 'no service worker in a platform build');
  assert.ok(!existsSync(join(out, 'tests')) && !existsSync(join(out, 'store')), 'no tests or store art in a build');
  rmSync(out, { recursive: true });
  const log = execSync('WAVEDASH_DRY_RUN=1 sh tools/wavedash.sh && ITCH_DRY_RUN=1 sh tools/itch.sh', { cwd: root, encoding: 'utf8' });
  assert.match(log, /would push _wavedash/);
  assert.match(log, /sirmmo\/not-as-advertised:html5/);
  assert.ok(Number(/_wavedash: (\d+) files/.exec(log)[1]) < 900);
  rmSync(join(root, '_wavedash'), { recursive: true, force: true });
});

test('the manifest and wavedash.toml', () => {
  const man = JSON.parse(readFileSync(`${root}manifest.webmanifest`, 'utf8'));
  for (const i of man.icons) assert.ok(existsSync(join(root, i.src)), i.src);
  assert.match(readFileSync(`${root}wavedash.toml`, 'utf8'), /^game_id = "[^"]*"$/m);
});

test('every achievement has an icon and texts in both languages, and the shell reports only achievements that exist', async () => {
  const G = await game();
  const ach = JSON.parse(readFileSync(`${root}achievements.json`, 'utf8'));
  assert.equal(ach.game, 'not-as-advertised');
  const ids = new Set(ach.achievements.map((a) => a.id));
  for (const a of ach.achievements) {
    assert.ok(existsSync(join(root, a.icon)), a.icon);
    assert.ok(a.title && a.description, a.id);
    for (const lang of ['en', 'it']) { assert.ok(G.i18n[lang][`ach.${a.id}.title`], `${lang} ${a.id}`); assert.ok(G.i18n[lang][`ach.${a.id}.desc`], `${lang} ${a.id}`); }
  }
  const shell = readFileSync(`${root}src/engine/ui/shell.js`, 'utf8');
  const reported = [...shell.matchAll(/unlock: '([A-Z_]+)'/g)].map((m) => m[1]);
  for (const id of reported) assert.ok(ids.has(id), `${id} is reported but not in achievements.json`);
  for (const id of ids) assert.ok(reported.includes(id), `${id} is never reported`);
  for (const s of ach.stats) assert.ok(shell.includes(s.id), `stat ${s.id} is reported`);
});

test('the engine holds no game content', () => {
  const engine = walk(`${root}src/engine`).map((f) => readFileSync(`${root}src/engine/${f}`, 'utf8')).join('\n');
  for (const word of ['THRONEHEIM', 'Cluckberry', 'Sparklo', 'Plumette', 'Pino', 'Grumbo', 'Clucky', 'pins-1', 'throne_']) assert.ok(!engine.includes(word), word);
});

test("notifications never use the achievement library's own toasts, which cover the page's controls", () => {
  assert.match(readFileSync(`${root}index.html`, 'utf8'), /toasts: false/);
  const shell = readFileSync(`${root}src/engine/ui/shell.js`, 'utf8');
  assert.ok(shell.includes('function blocked(') && shell.includes('roomBeside'), 'notes wait while a control is under the strip, and go beside the phone when there is room');
});

test('no class or id looks like an ad to an ad blocker (an `.ad-frame` once hid the whole ad screen)', () => {
  // The generic shapes of ad blockers' hiding rules; tools/blocklists.sh + tools/playthrough.mjs
  // (BLOCKLIST=…) check the game against the real lists.
  const css = readFileSync(join(root, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = new Set([...css.matchAll(/[.#](-?[A-Za-z_][\w-]*)/g)].map((m) => m[1]));
  const adLike = /^(ads?|adv|advert\w*|sponsor\w*|banner\w*|ad[-_]\w+|\w+[-_]ads?|\w+[-_]ad[-_]\w+|adsbox|adbox|adunit|adslot)$/i;
  assert.deepEqual([...names].filter((n) => adLike.test(n)), []);
});

test('no pop-up is a dead end: help comes after wrong moves even with hints off; the real tiny X is findable', () => {
  const view = readFileSync(join(root, 'src/engine/ui/encounterview.js'), 'utf8');
  assert.match(view, /f\.hints \|\| fails >= 2/);
  assert.match(view, /f\.hints \|\| fails >= 3/);
  const shell = readFileSync(join(root, 'src/engine/ui/shell.js'), 'utf8');
  assert.match(shell, /showMe: true/);
  const css = readFileSync(join(root, 'style.css'), 'utf8');
  const tiny = /\.x-tiny \{([^}]*)\}/.exec(css)[1];
  assert.ok(Number(/width: (\d+)px/.exec(tiny)[1]) >= 18, 'the tiny X can be seen');
  assert.match(css, /\.x-tiny::before \{[^}]*inset: -13px/, 'and has a finger-sized target');
});
