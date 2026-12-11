// The store's preview video (about 45 s, 1280 x 720, VP8 WebM, no sound: browsers record none): the
// game on a desktop browser, its phone filling the frame's height and the bestiary's notes beside it,
// played through the hook window.__naa and the game's own buttons. THRONEHEIM's ad ("ONLY 1% CAN
// SOLVE THIS!"), the fake hand making the hero fail on purpose, FAIL!, the hero cracking the ad and
// walking out; a real puzzle solved (water and lava kept off the king); INSTALL NOW and the store
// page; THRONEHEIM itself and the KING'S MEGA BUNDLE, its tiny real X found; the bestiary entry for
// that trick popping up beside the phone, and read. A ring marks each tap the player makes; a caption
// in the store screenshots' lettering says, left of the phone, what is going on; the notes beside the
// phone are drawn larger, to be read at 1280 x 720.
//
//   python3 -m http.server 8962 --bind 127.0.0.1          (in the repository)
//   docker run --rm --network host -v $PWD:/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble \
//     sh -c 'npm i --no-save playwright@1.49.1 >/dev/null && URL=http://127.0.0.1:8962/ node tools/store/video.mjs'
// writes store/preview.webm. It is recorded in real time (Playwright's recordVideo), then the page's
// loading is cut off with the ffmpeg that comes with Playwright (FFMPEG= for another one). Only the start
// is cut by the clock: under load the recording runs a few seconds longer than the wall clock, so it
// keeps its own end (the page closes right after the last shot).
import { createRequire } from 'node:module';
import { readdirSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const require = createRequire(`${process.env.NODE_PATH || process.cwd()}/`);
const { chromium } = require('playwright');
const base = process.env.URL || 'http://127.0.0.1:8962/';
const out = process.env.OUT || 'store/preview.webm';
const ffmpeg = process.env.FFMPEG || (() => { const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/ms-playwright'; const d = existsSync(root) && readdirSync(root).find((x) => x.startsWith('ffmpeg-')); return d ? `${root}/${d}/ffmpeg-linux` : 'ffmpeg'; })();
const tmp = `${out}.parts`;
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-GB', recordVideo: { dir: tmp, size: { width: 1280, height: 720 } } });
// A clean player: nothing seen yet, English, no sound.
await ctx.addInitScript(() => { try { localStorage.clear(); } catch {} });
const t0 = Date.now();
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.goto(base, { waitUntil: 'load' });
await p.waitForFunction(() => window.__naa);
await p.evaluate(() => {
  const A = window.__naa;
  A.setPreset('realistic');
  Object.assign(A.app.settings.f, { music: false, sound: false, hints: false, commentary: true, bestiary: true });
  // The taps a player makes: a ring where the finger lands.
  const css = document.createElement('style');
  css.textContent = '.rec-tap{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;border:4px solid #fff;box-shadow:0 0 0 3px #1b1b2f;pointer-events:none;z-index:9999;animation:rec-tap .55s ease-out forwards}@keyframes rec-tap{from{transform:scale(.4);opacity:1}to{transform:scale(1.25);opacity:0}}';
  css.textContent += `@font-face{font-family:RecBangers;src:url(fonts/bangers.woff2)}
.rec-cap{position:fixed;left:36px;top:50%;width:400px;transform:translateY(-50%) rotate(-3deg);font-family:RecBangers,Impact,sans-serif;font-size:50px;line-height:1.05;letter-spacing:1.5px;text-align:center;color:#fff;-webkit-text-stroke:2px #1b1b2f;text-shadow:4px 4px 0 #1b1b2f;pointer-events:none;z-index:9998;transition:opacity .35s}
.rec-cap.off{opacity:0}
.side-notes{transform:scale(1.3);transform-origin:top right}`;
  document.head.append(css);
  const cap = document.createElement('div'); cap.className = 'rec-cap off'; document.body.append(cap);
  window.__cap = (text) => { cap.classList.add('off'); setTimeout(() => { cap.textContent = text; if (text) cap.classList.remove('off'); }, 350); };
  window.__tap = (el) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const d = document.createElement('div'); d.className = 'rec-tap';
    d.style.left = `${r.left + r.width / 2}px`; d.style.top = `${r.top + r.height / 2}px`;
    document.body.append(d); setTimeout(() => d.remove(), 700);
  };
});
await p.evaluate(() => document.fonts.load('50px RecBangers'));
// The title for a moment, already drawn when the recording is cut.
await p.waitForTimeout(1200);
const cap = (text) => p.evaluate((x) => window.__cap(x), text);
const start = (Date.now() - t0) / 1000;

const wait = (ms) => p.waitForTimeout(ms);
/** Taps what `sel` finds (a ring, then the click), as a player would. */
async function tap(sel, pause = 450) {
  await p.evaluate((s) => window.__tap(document.querySelector(s)), sel);
  await wait(180);
  await p.click(sel, { force: true });   // some buttons pulse: never "stable"
  await wait(pause);
}
/** Waits for the hero's (or a mascot's) bubble, leaves it on screen to be read, then taps "Next". */
async function read(min = 1600) {
  await p.waitForSelector('.bubble-wrap:not([hidden]) .next', { timeout: 20000 });
  const n = await p.evaluate(() => document.querySelector('.bubble-wrap:not([hidden]) .bubble p')?.textContent.length || 0);
  await wait(Math.max(min, Math.min(2600, 500 + n * 26)));
  await tap('.bubble-wrap:not([hidden]) .next', 350);
}

// 1. The ad: the countdown that never ends, the fake hand, FAIL!, then the hero breaks out.
await p.evaluate(() => { const A = window.__naa; A.app.chapter = 0; A.adPhase(A.G.chapters[0]).then(() => { window.__adDone = true; }); });
await cap('Only 1% can solve this!');
await wait(2200);
await cap('He fails on purpose. Every time.');
await p.waitForSelector('.fail-stamp', { timeout: 30000 });
await wait(400);
await read(1500);   // "They pay me to fail..."
await cap('Then he walks out of the ad.');
await read(1400);   // he breaks out of the loop
await read(1100);   // your turn
await p.waitForFunction(() => window.__adDone);

// 2. A real puzzle: lava from one side, water from the other, the king in the middle; two blocks.
await p.evaluate(() => {
  const A = window.__naa; const t = A.app.t;
  A.playLevel(A.G.level['flood-3'], { ad: A.app.settings.f.ad_chrome, label: t('ui.level_n', { n: 1, of: 5 }) }).then(() => { window.__won = true; });
});
await cap('Real puzzles. Real water, real lava.');
await wait(1100);
for (const a of [{ t: 'slot', i: 1 }, { t: 'slot', i: 2 }]) {
  await p.evaluate((a) => { const v = window.__naa.app.view; window.__tap(v.target(a)); }, a);
  await wait(200);
  await p.evaluate((a) => window.__naa.app.view.perform(a), a);
  await wait(700);
}
await p.evaluate(() => { const v = window.__naa.app.view; if (v.state.phase === 'plan') { window.__tap(v.target({ t: 'go' })); v.perform({ t: 'go' }); } });
await p.waitForFunction(() => window.__won, null, { timeout: 30000 });

// 3. INSTALL NOW, then the store page: 4.9 stars, the same five-star review five times.
await p.evaluate(() => { const A = window.__naa; A.installPhase(A.G.chapters[0]).then(() => { window.__installed = true; }); });
await cap('INSTALL NOW?');
await wait(1500);
await tap('.install-screen .btn.install', 300);
await p.evaluate(() => { const A = window.__naa; A.storePhase(A.G.chapters[0]).then(() => { window.__stored = true; }); });
await cap('4.9 stars. Every review the same.');
await wait(1500);
await p.evaluate(() => document.querySelector('#screen').scrollBy({ top: 520, behavior: 'smooth' }));
await wait(2000);
await p.evaluate(() => document.querySelector('#screen').scrollTo({ top: 0, behavior: 'smooth' }));
await wait(1000);
await tap('.store-screen .btn.install', 300);

// 4. THRONEHEIM: fourteen currencies, the tallyman, and the bundle whose X are all fake but one.
// (The app's first beats, its taps and the gem puzzle, are left for the game: the video goes to the bundle.)
await p.evaluate(() => {
  const A = window.__naa; const a = A.G.apps.throneheim;
  a.beat = [a.beat.find((b) => b.line === 'welcome'), a.beat.find((b) => b.encounter === 'throne_bundle'), { exit: true }];
  A.appPhase(A.G.chapters[0]);
});
await cap('It is not the game from the ad.');
await read(1300);   // the hero opens the app
await read(1400);   // the tallyman's welcome
await cap('Three fake X. Find the real one.');
await p.waitForSelector('.enc-layer:not([hidden]) .x-btn.x-tiny', { timeout: 20000 });
// 5. The bundle's tricks go into the bestiary: the note pops up beside the phone as the pop-up opens.
// The tiny X, then the note's "Read" (notes stay about 4 s), then the entry and its sources.
await wait(2200);
await tap('.enc-layer:not([hidden]) .x-btn.x-tiny', 500);
await cap('Every dark pattern, explained. With sources.');
await read(1000);   // "Door. Found it. Bye!"
// The entry, as its note's "Read" opens it (the note may have gone by now: the same call, then).
if (await p.$('.side-notes .note-read')) await tap('.side-notes .note-read', 0);
else await p.evaluate(() => { const A = window.__naa; A.openEntry(A.app.save.bestiary[A.app.save.bestiary.length - 1], true); });
// Its Close button takes the focus, at the bottom: the entry is shown from its top.
await p.evaluate(() => { for (const e of document.querySelectorAll('.entry-layer, .entry-layer .entry')) e.scrollTop = 0; });
await wait(2600);
await p.evaluate(() => { for (const e of document.querySelectorAll('.entry-layer, .entry-layer .entry')) e.scrollBy({ top: 320, behavior: 'smooth' }); });
await wait(2000);
const end = (Date.now() - t0) / 1000;

await ctx.close();
await browser.close();
const raw = join(tmp, readdirSync(tmp).find((x) => x.endsWith('.webm')));
const r = spawnSync(ffmpeg, ['-loglevel', 'error', '-y', '-ss', start.toFixed(2), '-i', raw, '-c:v', 'libvpx', '-b:v', '1000k', '-crf', '10', '-qmin', '4', '-qmax', '40', '-deadline', 'good', '-cpu-used', '1', '-an', out], { stdio: 'inherit' });
if (!process.env.KEEP) rmSync(tmp, { recursive: true, force: true });
if (r.status !== 0) { console.error('ffmpeg failed'); process.exit(1); }
for (const e of errors) console.error('page error:', e);
console.log(`${out}: about ${(end - start).toFixed(0)} s of play, ${(statSync(out).size / 1e6).toFixed(1)} MB`);
process.exit(errors.length ? 1 : 0);
