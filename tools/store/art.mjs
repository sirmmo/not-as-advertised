// Store art: the cover, the itch.io cover and banners, and seven screenshots (each three phone
// screens, 390 × 844 at 2×, side by side), made with Playwright against a local server of the game:
//   URL=http://127.0.0.1:8000/ node tools/store/art.mjs      (Playwright available, as for tools/build-icons.mjs)
// LANG=it-IT for the Italian screens (OUT=store/it).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(`${process.env.NODE_PATH || process.cwd()}/`);
const { chromium } = require('playwright');
const base = process.env.URL || 'http://127.0.0.1:8000/';
const out = process.env.OUT || 'store';
const lang = process.env.LANG_TAG || 'en-GB';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();

async function phone() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: lang, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  await p.goto(base, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__naa, null, { timeout: 30000 });
  await p.evaluate(() => { const A = window.__naa; A.app.settings.f.music = false; A.app.settings.f.sound = false; A.app.settings.f.commentary = true; });
  await p.waitForTimeout(400);
  return p;
}
const png = async (p) => (await p.screenshot()).toString('base64');
/** Clicks "Next" on speech bubbles and the forced buttons until `until()` is true in the page. */
async function advance(p, until, max = 160) {
  for (let k = 0; k < max; k++) {
    if (await p.evaluate(until)) return true;
    await p.evaluate(() => {
      const vis = (el) => el && el.offsetParent !== null && !el.disabled;
      const q = (s) => [...document.querySelectorAll(s)].find(vis);
      // Other pop-ups on the way are seen through with their "show me" button (hints are on).
      const me = q('.enc-layer:not([hidden]) .showme');
      if (me) { me.click(); return; }
      if (q('.enc-layer:not([hidden])')) return;
      (q('.bubble-wrap:not([hidden]) .next') || q('.app-btn.forced') || q('.chapter-intro .btn.primary'))?.click();
    });
    await p.waitForTimeout(450);
  }
  return false;
}

const shots = {};
// The ad: the fake hand, FAIL!, the hero stepping out.
{
  const p = await phone();
  await p.evaluate(() => { const A = window.__naa; A.app.chapter = 0; A.adPhase(A.G.chapters[0]); });
  await p.waitForTimeout(3400); shots.hand = await png(p);
  await p.waitForFunction(() => document.querySelector('.fail-stamp'), null, { timeout: 20000 });
  await p.waitForTimeout(700); shots.fail = await png(p);
  await p.click('.bubble-wrap .next'); await p.waitForTimeout(1300); shots.breakout = await png(p);
  await p.close();
}
// Levels, as the player gets them.
async function level(id, act, ms = 2500, ch = 0) {
  const p = await phone();
  await p.evaluate(({ id, ch }) => { const A = window.__naa; A.app.chapter = ch; A.playLevel(A.G.level[id], { ad: true }); }, { id, ch });
  await p.waitForTimeout(800);
  if (act) await p.evaluate(act);
  await p.waitForTimeout(ms);
  const s = await png(p); await p.close(); return s;
}
shots.pins = await level('pins-4', () => { const v = window.__naa.app.view; v.perform({ t: 'pin', id: 'a' }); }, 2600);
shots.flood = await level('flood-3', () => { const v = window.__naa.app.view; v.perform({ t: 'slot', i: 1 }); v.perform({ t: 'slot', i: 2 }); v.perform({ t: 'go' }); }, 3500, 1);
shots.draw = await level('draw-2', () => { const v = window.__naa.app.view; v.perform({ t: 'ink', pts: [[10, 24], [23, 16]] }); v.perform({ t: 'ink', pts: [[23, 16], [37, 24]] }); v.perform({ t: 'go' }); }, 2200, 2);
shots.doors = await level('doors-4', null, 600, 3);
shots.merge = await level('merge-4', null, 600, 4);
shots.quiz = await level('quiz-3', null, 600, 4);
// The store, the download, the apps and their dark patterns.
async function phase(fn, ci, until, extra) {
  const p = await phone();
  await p.evaluate(({ fn, ci }) => { const A = window.__naa; A.app.settings.f.hints = true; A.app.chapter = ci; A[fn](A.G.chapters[ci]); }, { fn, ci });
  if (until) await advance(p, until); else await p.waitForTimeout(1500);
  if (extra) await p.evaluate(extra);
  // The hints were for getting here; the screenshot shows the pop-up as players see it.
  await p.evaluate(() => document.querySelectorAll('.hint-note, .showme').forEach((e) => e.remove()));
  await p.waitForTimeout(900);
  const s = await png(p); await p.close(); return s;
}
shots.store = await phase('storePhase', 0, null, () => { window.scrollTo(0, 0); });
shots.reviews = await phase('storePhase', 1, null, () => { document.querySelector('.sort').click(); document.querySelector('.reviews-head').scrollIntoView(); });
shots.throne = await phase('appPhase', 0, () => document.querySelector('.app-timers .timer') && !document.querySelector('.bubble-wrap:not([hidden]) .next'));
shots.speedup = await phase('appPhase', 0, () => /SPEED|ACCELERA/.test(document.querySelector('.enc-title')?.textContent || ''));
shots.bundle = await phase('appPhase', 0, () => /BUNDLE|PACCHETTO/.test(document.querySelector('.enc-title')?.textContent || ''));
shots.shame = await phase('appPhase', 1, () => /WAIT|ASPETTA/.test(document.querySelector('.enc-title')?.textContent || ''), null);
shots.farm = await phase('appPhase', 1, () => /ENERGY|ENERGIA/.test(document.querySelector('.enc-title')?.textContent || ''));
shots.terms = await phase('appPhase', 2, () => /terms|Termini/i.test(document.querySelector('.enc-title')?.textContent || ''));
shots.ldw = await phase('appPhase', 4, () => /WINNER|VINCITORE/.test(document.querySelector('.enc-title')?.textContent || ''));
shots.pack = await phase('appPhase', 3, () => /STARTER|INIZIALE/.test(document.querySelector('.enc-title')?.textContent || ''), null);
// The bestiary, the settings, the finale, the honest mode.
{
  const p = await phone();
  await p.evaluate(() => { const A = window.__naa; A.app.settings.f.bestiary_long = true; A.app.settings.f.bestiary = true; A.app.save.bestiary = A.G.bestiary.map((e) => e.id).slice(0, 14); A.bestiary(); });
  await p.waitForTimeout(600); shots.bestiary = await png(p);
  await p.evaluate(() => window.__naa.openEntry('fake-urgency'));
  await p.waitForTimeout(600); shots.entry = await png(p);
  await p.evaluate(() => window.__naa.settingsScreen());
  await p.waitForTimeout(600); shots.settings = await png(p);
  await p.evaluate(() => { const A = window.__naa; A.app.save.honest = true; A.honest(); });
  await p.waitForTimeout(600); shots.honest = await png(p);
  await p.evaluate(() => { const A = window.__naa; A.app.chapter = 5; A.revealPhase(A.G.chapters[5]); });
  await p.waitForTimeout(2600); shots.reveal = await png(p);
  await p.evaluate(() => { window.__naa.buildPhase(); });
  await p.waitForTimeout(900); shots.build = await png(p);
  await p.evaluate(() => window.__naa.title());
  await p.waitForTimeout(900); shots.title = await png(p);
  await p.close();
}

// Composites.
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.goto(base);
const font = `<style>@font-face{font-family:Bangers;src:url(${base}fonts/bangers.woff2)}@font-face{font-family:Fredoka;src:url(${base}fonts/fredoka-700.woff2);font-weight:700}
body{margin:0;font-family:Fredoka,sans-serif;overflow:hidden}
.bg{position:absolute;inset:0;background:linear-gradient(135deg,#ff2fb0,#ffb020)}
.phones{position:absolute;inset:0;display:flex;gap:56px;align-items:center;justify-content:center}
.phones img{height:900px;border-radius:30px;border:8px solid #1b1b2f;box-shadow:0 24px 60px #0007;background:#fff}
.cap{position:absolute;left:0;right:0;bottom:22px;text-align:center;font-family:Bangers;font-size:54px;letter-spacing:2px;color:#fff;-webkit-text-stroke:2px #1b1b2f;text-shadow:4px 4px 0 #1b1b2f}
.logo{font-family:Bangers;line-height:.9;color:#fff;-webkit-text-stroke:3px #1b1b2f;text-shadow:7px 7px 0 #1b1b2f;transform:rotate(-4deg)}
.logo b{display:block;color:#e63946;text-shadow:7px 7px 0 #ffd23f}
</style>`;
async function compose(file, imgs, caption, w = 1920, h = 1080) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><head>${font}</head><body><div class="bg"></div><div class="phones" style="${caption ? 'top:-40px' : ''}">${imgs.map((b) => `<img src="data:image/png;base64,${shots[b]}">`).join('')}</div>${caption ? `<div class="cap">${caption}</div>` : ''}</body></html>`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${file}` });
}
async function cover(file, w, h, big) {
  await page.setViewportSize({ width: w, height: h });
  const ph = Math.round(h * 0.86);
  await page.setContent(`<html><head>${font}</head><body><div class="bg"></div>
  <div style="position:absolute;left:${w * 0.05}px;top:${h * 0.5}px;transform:translateY(-50%);width:${w * (big ? 0.5 : 0.56)}px">
    <div class="logo" style="font-size:${Math.round(h * (big ? 0.15 : 0.13))}px">NOT AS<b>ADVERTISED</b></div>
    <p style="font-size:${Math.round(h * (big ? 0.04 : 0.045))}px;color:#1b1b2f;margin:${h * 0.04}px 0 0;max-width:95%">${big ? 'He failed on purpose in the ads for years. Now he wants the game he was promised.' : 'He wants the game he was promised.'}</p>
  </div>
  <img src="data:image/png;base64,${shots.fail}" style="position:absolute;right:${w * (big ? 0.2 : 0.2)}px;top:${(h - ph) / 2}px;height:${ph}px;border-radius:${h * 0.03}px;border:${Math.max(3, h * 0.008)}px solid #1b1b2f;transform:rotate(-5deg);box-shadow:0 20px 50px #0007">
  <img src="data:image/png;base64,${shots.bundle}" style="position:absolute;right:${w * 0.03}px;top:${(h - ph) / 2 + h * 0.03}px;height:${ph}px;border-radius:${h * 0.03}px;border:${Math.max(3, h * 0.008)}px solid #1b1b2f;transform:rotate(6deg);box-shadow:0 20px 50px #0007">
  </body></html>`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${file}` });
}
await cover('cover.png', 1920, 1080, true);
await cover('itch-cover.png', 630, 500, false);
await cover('itch-banner.png', 1920, 600, false);
await cover('itch-banner-960.png', 960, 300, false);
await compose('screenshot-1-ad.png', ['hand', 'fail', 'breakout'], 'He fails on purpose. Then he walks out of the ad.');
await compose('screenshot-2-puzzles.png', ['pins', 'flood', 'draw'], 'Real puzzles: water, lava, sand and gold');
await compose('screenshot-3-logic.png', ['doors', 'merge', 'quiz'], 'Doors that lie, merges, a genius quiz');
await compose('screenshot-4-store.png', ['store', 'reviews', 'throne'], 'INSTALL NOW: it is not the game');
await compose('screenshot-5-patterns.png', ['bundle', 'speedup', 'shame'], 'Beat the dark patterns. Never pay.');
await compose('screenshot-6-apps.png', ['farm', 'terms', 'ldw'], 'Energy, fine print, losses disguised as wins');
await compose('screenshot-7-bestiary.png', ['bestiary', 'entry', 'settings'], 'A bestiary of dark patterns, with sources');
await compose('screenshot-8-finale.png', ['reveal', 'build', 'honest'], 'Then he builds the honest game himself');
await browser.close();
console.log('store art written to', out);
