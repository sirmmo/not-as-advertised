// Plays chapters end to end in Chromium (hints on, so every level's solution and every pop-up's
// "show me" exist), screenshots every new screen and pop-up, and checks, at every step, that no
// notification (bestiary, achievements, the library's own toasts) covers a button, a link, an input
// or the hero's speech bubble. Exits 1 on a page error or an overlap.
//   URL=http://127.0.0.1:8000/ node tools/playthrough.mjs <chapters, e.g. 0-5> <phone|desk> [lang] [preset] [outdir]
// (Playwright available, as for tools/build-icons.mjs.)
// BLOCKLIST=<file> (from tools/blocklists.sh) also checks, on every new screen and pop-up, that no
// element of the game matches an ad blocker's generic hiding rule: it would vanish for its players.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';

const require = createRequire(`${process.env.NODE_PATH || process.cwd()}/`);
const { chromium } = require('playwright');
const base = process.env.URL || 'http://127.0.0.1:8000/';
const [range = '0-5', tag = 'phone', lang = 'en-GB', preset = 'realistic', outRoot = 'shots'] = process.argv.slice(2);
const [a, b = a] = range.split('-').map(Number);
const phone = tag === 'phone';
const browser = await chromium.launch();
let failures = 0;
const blockRules = process.env.BLOCKLIST ? readFileSync(process.env.BLOCKLIST, 'utf8').split('\n').filter(Boolean) : null;

for (let ci = a; ci <= b; ci++) {
  const out = `${outRoot}/ch${ci}-${tag}-${lang.slice(0, 2)}-${preset}`;
  mkdirSync(out, { recursive: true });
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, locale: lang, hasTouch: phone, isMobile: phone });
  const p = await ctx.newPage();
  const errors = []; const overlaps = new Set();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base);
  await p.waitForFunction(() => window.__naa);
  const blocked = new Set();
  if (blockRules) await p.evaluate((rules) => {
    // Only the rules this browser can parse, in groups, so a screen is checked in a few calls.
    const ok = rules.filter((r) => { try { document.querySelector(r); return true; } catch { return false; } });
    const groups = []; for (let i = 0; i < ok.length; i += 400) groups.push(ok.slice(i, i + 400));
    window.__blockCheck = () => {
      const found = [];
      for (const el of document.querySelectorAll('#stage, #stage *, .side-notes, .side-notes *')) {
        for (const g of groups) {
          if (!el.matches(g.join(','))) continue;
          const rule = g.find((r) => el.matches(r));
          found.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].join('.')} hidden by "${rule}"`);
        }
      }
      return found;
    };
    return ok.length;
  }, blockRules).then((n) => console.log(`blocklist: ${n} rules`));
  await p.evaluate(({ ci, preset }) => {
    const A = window.__naa; A.setPreset(preset); A.app.settings.f.hints = true; A.app.settings.f.music = false; A.app.save.chapter = ci; A.runChapter(ci);
  }, { ci, preset });
  let n = 0; let lastKey = '';
  for (let step = 0; step < 900; step++) {
    await p.waitForTimeout(350);
    const st = await p.evaluate(() => {
      const vis = (e) => { if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).opacity !== '0' ? r : null; };
      const notes = [...document.querySelectorAll('.note-strip .note, .side-notes .note, .oa-toast')].map((e) => [e, vis(e)]).filter((x) => x[1] && !x[0].classList.contains('out'));
      const controls = [...document.querySelectorAll('button, a, input, select, .bubble-wrap:not([hidden])')].filter((e) => !e.closest('.note, .oa-toast'));
      const hits = [];
      for (const [ne, nr] of notes) for (const c of controls) {
        const r = vis(c); if (!r) continue;
        if (r.left < nr.right && r.right > nr.left && r.top < nr.bottom && r.bottom > nr.top) hits.push(`"${ne.textContent.trim().slice(0, 40)}" over ${c.tagName.toLowerCase()}.${[...c.classList].join('.')} "${c.textContent.trim().slice(0, 30)}"`);
      }
      const scr = document.querySelector('.scr');
      const enc = document.querySelector('.enc-layer:not([hidden]) .enc-title');
      return { scr: scr ? scr.className : '', enc: enc ? enc.textContent : '', hits };
    });
    for (const x of st.hits) overlaps.add(x);
    const key = `${st.scr}|${st.enc}`;
    if (key !== lastKey) {
      lastKey = key;
      if (blockRules) for (const x of await p.evaluate(() => window.__blockCheck())) blocked.add(x);
      await p.waitForTimeout(500);
      await p.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}-${(st.enc || st.scr).replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.png` });
    }
    if (/exit-card|credits-screen|honest-screen/.test(st.scr)) { await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}-end.png` }); break; }
    await p.evaluate(() => {
      const vis = (el) => el && el.offsetParent !== null && !el.disabled;
      const q = (s) => [...document.querySelectorAll(s)].find(vis);
      const next = q('.bubble-wrap:not([hidden]) .next'); if (next) { next.click(); return; }
      const intro = q('.chapter-intro .btn.primary'); if (intro) { intro.click(); return; }
      const showme = q('.enc-layer:not([hidden]) .showme'); if (showme) { showme.click(); return; }
      if (q('.enc-layer:not([hidden])')) return;
      const pz = document.querySelector('.pz');
      const sol = [...document.querySelectorAll('.level-tools button')].find((x) => /solution|soluzione/i.test(x.textContent) && vis(x));
      if (sol && pz && !pz.dataset.solving) { pz.dataset.solving = 1; sol.click(); return; }
      for (const s of ['.install-screen .btn.install', '.store-screen .btn.install', '.download-screen .btn.primary', '.app-btn.forced', '.build-screen .btn.primary', '.exit-card .btn.primary']) { const x = q(s); if (x) { x.click(); return; } }
    });
  }
  console.log(`ch${ci} ${tag} ${lang} ${preset}: ${n} screens, ${errors.length} page errors, ${overlaps.size} overlaps${blockRules ? `, ${blocked.size} hidden by ad blockers` : ''}`);
  for (const e of errors) console.log('  error:', e);
  for (const o of overlaps) console.log('  overlap:', o);
  for (const x of blocked) console.log('  blocked:', x);
  if (errors.length || overlaps.size || blocked.size) failures++;
  await ctx.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
