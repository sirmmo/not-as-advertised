// Small DOM helpers, and the art: the game's SVG files hold <symbol>s, cloned inline wherever a
// drawing is needed (inline, so classes inside it, like the hero's faces, can be styled).

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** h('div.card#id', { onclick, text, html, style, aria-*: ... }, ...children) */
export function h(spec, attrs = {}, ...kids) {
  const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(spec.trim().replace(/\s+/g, '.')) || [];
  const el = document.createElement(m[1] || 'div');
  for (const p of (m[2] || '').match(/[.#][\w-]+/g) || []) {
    if (p[0] === '.') el.classList.add(p.slice(1)); else el.id = p.slice(1);
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = `${el.className} ${v}`.trim();
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}

const ART = new Map();
/** Reads every <symbol> of the game's art files (G.art: name -> SVG text). */
export function installArt(art) {
  for (const text of Object.values(art)) {
    const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${text}</svg>`, 'image/svg+xml');
    for (const s of doc.querySelectorAll('symbol')) ART.set(s.id, { viewBox: s.getAttribute('viewBox'), inner: s.innerHTML });
  }
}
export const hasArt = (id) => ART.has(id);

/** An inline <svg> of a symbol, with extra classes. */
export function art(id, cls = '', label = '') {
  const a = ART.get(id);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', a ? a.viewBox : '0 0 10 10');
  svg.setAttribute('class', `art ${cls}`.trim());
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
  if (a) svg.innerHTML = a.inner;
  return svg;
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const euros = (cents, lang) => new Intl.NumberFormat(lang === 'it' ? 'it-IT' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100);
