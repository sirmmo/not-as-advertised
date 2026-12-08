// Draws the app's icons and one badge per achievement as SVG, and renders them to PNG with
// Playwright (Chromium), so no image of another party is used. Run with Playwright available:
//   docker run --rm -v "$PWD":/w -v <a folder with node_modules/playwright>:/pw -w /w \
//     -e NODE_PATH=/pw/node_modules mcr.microsoft.com/playwright:v1.49.1-noble node tools/build-icons.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

const require = createRequire(`${process.env.NODE_PATH || process.cwd()}/`);
const { chromium } = require('playwright');
const INK = '#1b1b2f';

// The hero, from the game's own drawing, stepping out of an ad frame.
const heroSym = readFileSync('game/art/hero.svg', 'utf8').match(/<symbol[^>]*>([\s\S]*)<\/symbol>/)[1]
  .replace(/<g class="face-(worried|fed|happy|dead)">[\s\S]*?<\/g>/g, '').replace(/<g class="(crown|soot|wet)"[^>]*>[\s\S]*?<\/g>/g, '');
function appIcon(size, pad = 0) {
  const s = 512; const p = pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${size}" height="${size}">
  <rect width="${s}" height="${s}" rx="${pad ? 0 : 96}" fill="#ffb020"/>
  <rect x="${p}" y="${p}" width="${s - 2 * p}" height="${s - 2 * p}" rx="${pad ? 60 : 96}" fill="url(#g)"/>
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff2fb0"/><stop offset="1" stop-color="#ffb020"/></linearGradient></defs>
  <g transform="translate(${70 + p * 0.4} ${86 + p * 0.4}) scale(${(s - 2 * p) / 512})">
    <path d="M0 0 h260 v60 l-30 30 l30 30 v220 h-260z" fill="#2a1f4a" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/>
    <rect x="16" y="16" width="72" height="40" rx="8" fill="#ffd23f" stroke="${INK}" stroke-width="6"/>
    <text x="52" y="48" font-family="Impact,sans-serif" font-size="30" text-anchor="middle" fill="${INK}">AD</text>
    <g transform="translate(150 70) scale(2.2)"><g class="face-calm-only">${heroSym}</g></g>
  </g></svg>`;
}

const G = {
  'failed-on-purpose': `<text y="16" text-anchor="middle" font-family="Impact,sans-serif" font-size="52" fill="#e63946" stroke="${INK}" stroke-width="2.5" transform="rotate(-12)">FAIL!</text>`,
  'better-than-promised': `<path d="M-54 6 h86" stroke="${INK}" stroke-width="18" stroke-linecap="round"/><path d="M-54 6 h86" stroke="#ffd23f" stroke-width="10" stroke-linecap="round"/><circle cx="48" cy="6" r="16" fill="none" stroke="${INK}" stroke-width="14"/><circle cx="48" cy="6" r="16" fill="none" stroke="#ffd23f" stroke-width="7"/><path d="M-20 -52 l8 18 l20 2 l-15 13 l5 20 l-18 -11 l-18 11 l5 -20 l-15 -13 l20 -2z" fill="#fff" stroke="${INK}" stroke-width="4"/>`,
  'found-real-x': `<circle cx="-10" cy="-8" r="34" fill="#fff" stroke="${INK}" stroke-width="9"/><path d="M14 16 l34 34" stroke="${INK}" stroke-width="14" stroke-linecap="round"/><path d="M-18 -16 l16 16 M-2 -16 l-16 16" stroke="#e63946" stroke-width="6" stroke-linecap="round"/>`,
  'no-gems': `<path d="M-30 -30 h60 l20 22 l-50 54 l-50 -54z" fill="#ff4fc1" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><circle r="56" fill="none" stroke="#e63946" stroke-width="10"/><path d="M-40 -40 l80 80" stroke="#e63946" stroke-width="10"/>`,
  'fine-print': `<g stroke="${INK}" stroke-width="4"><rect x="-46" y="-50" width="72" height="92" rx="6" fill="#fff"/><path d="M-36 -34 h52 M-36 -22 h52 M-36 -10 h40 M-36 2 h52 M-36 14 h30" stroke="#999" stroke-width="3"/></g><circle cx="20" cy="14" r="24" fill="#cfefff" fill-opacity="0.6" stroke="${INK}" stroke-width="7"/><path d="M38 32 l22 22" stroke="${INK}" stroke-width="11" stroke-linecap="round"/>`,
  'clock-was-lying': `<circle r="48" fill="#fff" stroke="${INK}" stroke-width="7"/><path d="M0 0 v-32 M0 0 l22 12" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M30 -60 q30 10 24 40" fill="none" stroke="#e63946" stroke-width="7" stroke-linecap="round"/><path d="M58 -24 l-8 10 l-8 -12z" fill="#e63946"/>`,
  'checked-out': `<rect x="-36" y="-52" width="52" height="100" rx="6" fill="#c06a3a" stroke="${INK}" stroke-width="6"/><circle cx="6" cy="0" r="5" fill="#ffd23f"/><path d="M10 0 h46 M40 -16 l16 16 l-16 16" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
  'not-ashamed': `<circle r="46" fill="#ffd23f" stroke="${INK}" stroke-width="6"/><circle cx="-16" cy="-10" r="6" fill="${INK}"/><circle cx="16" cy="-10" r="6" fill="${INK}"/><path d="M-22 14 q22 22 44 0" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`,
  'did-the-math': `<rect x="-40" y="-52" width="80" height="104" rx="10" fill="#21a366" stroke="${INK}" stroke-width="6"/><rect x="-30" y="-42" width="60" height="26" rx="4" fill="#cfe9d9" stroke="${INK}" stroke-width="4"/><text x="0" y="-22" text-anchor="middle" font-family="Arial" font-weight="700" font-size="20" fill="${INK}">€4.99</text><path d="M-22 10 h44 M-22 26 h44" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`,
  'infinite-loop': `<g fill="#2a1f4a" stroke="${INK}" stroke-width="4"><rect x="-56" y="-44" width="112" height="88" rx="8"/><rect x="-36" y="-28" width="72" height="56" rx="6" fill="#ff2fb0"/><rect x="-20" y="-16" width="40" height="32" rx="4" fill="#ffb020"/></g><text y="7" text-anchor="middle" font-family="Impact,sans-serif" font-size="18" fill="${INK}">AD</text>`,
  unchecked: `<rect x="-36" y="-36" width="72" height="72" rx="10" fill="#fff" stroke="${INK}" stroke-width="8"/><path d="M-60 60 l120 -120" stroke="#e63946" stroke-width="6" stroke-dasharray="10 8"/>`,
  installed: `<path d="M0 -50 v62 M-28 -10 l28 28 l28 -28" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M-46 30 v20 h92 v-20" fill="none" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/><text y="-30" x="38" font-family="Impact,sans-serif" font-size="30" fill="#e63946">?</text>`,
  'field-guide': `<path d="M-50 -40 q25 -10 50 0 q25 -10 50 0 v80 q-25 -10 -50 0 q-25 -10 -50 0z" fill="#fff" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="M0 -40 v80" stroke="${INK}" stroke-width="4"/><text x="-24" y="12" text-anchor="middle" font-family="Impact,sans-serif" font-size="30" fill="#18b3a0">10</text>`,
  naturalist: `<path d="M-50 -40 q25 -10 50 0 q25 -10 50 0 v80 q-25 -10 -50 0 q-25 -10 -50 0z" fill="#18b3a0" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="M0 -40 v80" stroke="${INK}" stroke-width="4"/><path d="M26 -18 l6 12 l13 2 l-10 9 l3 13 l-12 -7 l-12 7 l3 -13 l-10 -9 l13 -2z" fill="#ffd23f" stroke="${INK}" stroke-width="2.5"/>`,
  'all-kinds': `<g stroke="${INK}" stroke-width="4"><circle cx="-34" cy="-22" r="16" fill="#ffd23f"/><circle cx="0" cy="-22" r="16" fill="#4fd1ff"/><circle cx="34" cy="-22" r="16" fill="#ff7ab6"/><circle cx="-34" cy="22" r="16" fill="#ffe066"/><circle cx="0" cy="22" r="16" fill="#9dff6a"/><circle cx="34" cy="22" r="16" fill="#ff4d6d"/></g>`,
  'exactly-as-promised': `<rect x="-46" y="-46" width="92" height="92" rx="14" fill="#18b3a0" stroke="${INK}" stroke-width="7"/><path d="M-24 0 l16 18 l32 -38" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`,
  'honest-streak': `<path d="M0 54 q-44 -10 -38 -50 q6 -24 22 -34 q-2 22 12 26 q-6 -32 18 -50 q4 30 22 44 q16 14 6 38 q-10 24 -42 26z" fill="#ff8a1e" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><text y="34" text-anchor="middle" font-family="Impact,sans-serif" font-size="34" fill="#fff" stroke="${INK}" stroke-width="1.5">10</text>`,
};
function badge(glyph, size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 200 200" width="${size}" height="${size}">
  <circle r="96" fill="${INK}"/><circle r="86" fill="#fff6e5"/>
  <path d="M-86 0 a86 86 0 0 0 172 0z" fill="#ffe2b3"/>
  ${glyph}
  <circle r="86" fill="none" stroke="#ff2fb0" stroke-width="7"/></svg>`;
}

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(svg, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
  await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
mkdirSync('icons/achievements', { recursive: true });
await render(appIcon(512), 512, 'icons/icon-512.png');
await render(appIcon(192), 192, 'icons/icon-192.png');
await render(appIcon(180), 180, 'icons/apple-touch-icon.png');
await render(appIcon(32), 32, 'icons/favicon-32.png');
await render(appIcon(512, 56), 512, 'icons/maskable-512.png');
const ach = JSON.parse(readFileSync('achievements.json', 'utf8'));
for (const a of ach.achievements) {
  const id = a.icon.replace(/^icons\/achievements\/|\.png$/g, '');
  if (!G[id]) throw new Error(`no badge drawn for ${id}`);
  await render(badge(G[id], 128), 128, a.icon);
}
await browser.close();
writeFileSync('icons/README.md', 'Drawn by tools/build-icons.mjs (SVG in code, rendered with Chromium; the hero is game/art/hero.svg). GPL-3.0-or-later, like the game.\n');
console.log('icons written');
