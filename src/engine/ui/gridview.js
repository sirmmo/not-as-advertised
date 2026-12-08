// The grid mechanic on screen: the world on a canvas (walls, pins, particles), the hero and the
// monsters as inline SVG over it, and real buttons over every pin and slot so a keyboard or a
// screen reader can play (Tab, Enter; or the keys 1-8 for the pins). Strokes are drawn with a
// finger or mouse, or with the arrow keys and Space. The level's own colours come from its kind.

import { createGrid, act, step, MAT, goldShare } from '../kinds/grid.js';
import { h, art } from './dom.js';
import { play } from './sound.js';

const COLORS = {
  normal: { [MAT.WATER]: ['#3fa9f5', '#9fe0ff', '#1f6fd0'], [MAT.LAVA]: ['#ff5a1e', '#ffd04a', '#c8240f'], [MAT.SAND]: ['#e6c07b', '#f3d9a4', '#c99a55'], [MAT.GOLD]: ['#ffd23f', '#fff3a8', '#e0a810'], [MAT.STONE]: ['#6b6f7a', '#8d919c', '#4f525b'], [MAT.INK]: ['#1b1b2f', '#3b3b55', '#1b1b2f'], [MAT.BLOCK]: ['#b5542c', '#d9774a', '#8a3a1a'] },
  colorblind: { [MAT.WATER]: ['#0072b2', '#56b4e9', '#004d7a'], [MAT.LAVA]: ['#d55e00', '#e69f00', '#9a4300'], [MAT.SAND]: ['#cc79a7', '#e3a8c8', '#a85a88'], [MAT.GOLD]: ['#f0e442', '#fff8a0', '#c8bc20'], [MAT.STONE]: ['#5f5f5f', '#8a8a8a', '#444444'], [MAT.INK]: ['#000000', '#333333', '#000000'], [MAT.BLOCK]: ['#8a5a00', '#b07a10', '#5a3a00'] },
};

export function mountGrid(box, ctx) {
  const { level, kind, settings } = ctx;
  const f = settings.f;
  let st = createGrid(level);
  const pal = kind.palette;
  const root = h('div.pz.pz-grid');
  const board = h('div.pz-board');
  const canvas = h('canvas.pz-canvas', { 'aria-hidden': 'true' });
  const over = h('div.pz-over', { role: 'group', 'aria-label': ctx.t(`kind.${level.kind}.goal`) });
  board.append(canvas, over);
  const meter = h('div.pz-meter');
  const goBtn = h('button.btn.go', { type: 'button', text: ctx.t(level.kind === 'draw' ? 'ui.go_draw' : 'ui.go_flood'), onclick: () => perform({ t: 'go' }) });
  const undoBtn = h('button.btn.ghost', { type: 'button', text: ctx.t('ui.undo'), onclick: () => { if (act(st, { t: 'undo_ink' })) { play('click'); refresh(); } } });
  const controls = h('div.pz-controls');
  if (st.phase === 'plan') { if (st.ink) controls.append(undoBtn); controls.append(goBtn); }
  root.append(h('div.pz-goal', { text: ctx.t(`kind.${level.kind}.goal`) }), meter, board, controls);
  box.append(root);
  const g = canvas.getContext('2d');
  let cell = 8; let dpr = 1; let raf = 0; let dead = false; let ended = false; let input = !ctx.scripted;
  const fx = []; const pulled = {}; const sprites = {};
  let cursor = null; let pen = false; let drawing = null;

  // The hero and the monsters, and buttons over pins and slots.
  function build() {
    over.replaceChildren();
    if (st.hero.box) {
      const w = h('div.sprite.hero-wrap'); w.append(art('hero', `hero f-calm${level.kind === 'flood' ? ' with-crown' : ''}`));
      sprites.hero = w; over.append(w);
    }
    sprites.monsters = st.monsters.map(() => { const w = h('div.sprite.monster-wrap'); w.append(art('monster', 'monster')); over.append(w); return w; });
    sprites.pins = st.pins.map((p, i) => {
      const b = h('button.pin-btn', { type: 'button', 'aria-label': ctx.t('ui.pull_pin', { n: i + 1 }), 'data-pin': p.id, onclick: () => input && perform({ t: 'pin', id: p.id }) });
      b.append(h('span.pin-key', { text: String(i + 1) }));
      over.append(b); return b;
    });
    sprites.slots = st.slots.map((s, i) => {
      const b = h('button.slot-btn', { type: 'button', 'aria-label': ctx.t('ui.place_block', { n: i + 1 }), 'aria-pressed': 'false', onclick: () => input && perform({ t: 'slot', i }) });
      over.append(b); return b;
    });
    if (st.ink) {
      sprites.cursor = h('div.ink-cursor', { hidden: true }); over.append(sprites.cursor);
      over.classList.add('inkable');
      over.tabIndex = 0;
      over.setAttribute('aria-label', ctx.t('ui.draw_keys'));
    }
  }

  function layout() {
    const r = board.getBoundingClientRect();
    if (!r.width || !r.height) return;
    cell = Math.max(2, Math.min(r.width / st.W, r.height / st.H));
    const w = Math.floor(cell * st.W); const hh = Math.floor(cell * st.H);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(hh * dpr);
    for (const el of [canvas, over]) { el.style.width = `${w}px`; el.style.height = `${hh}px`; }
    const tile = cell * st.s;
    const place = (el, x0, y0, x1, y1) => { if (!el) return; Object.assign(el.style, { left: `${x0 * tile}px`, top: `${y0 * tile}px`, width: `${(x1 - x0 + 1) * tile}px`, height: `${(y1 - y0 + 1) * tile}px` }); };
    if (st.hero.box) { const [a, b, c, d] = st.hero.box; place(sprites.hero, a - 0.15, b - 0.25, c + 0.15, d); }
    st.monsters.forEach((m, i) => { const [a, b, c, d] = m.box; place(sprites.monsters[i], a - 0.1, b - 0.2, c + 0.1, d); });
    st.pins.forEach((p, i) => { const [a, b, c, d] = p.box; place(sprites.pins[i], a - (p.horiz ? 0 : 0.3), b - (p.horiz ? 0.3 : 0), c + (p.horiz ? 0 : 0.3), d + (p.horiz ? 0.3 : 0)); });
    st.slots.forEach((s, i) => place(sprites.slots[i], s.tx, s.ty, s.tx, s.ty));
    draw();
  }

  function face(name) {
    const svg = sprites.hero?.firstChild; if (!svg) return;
    svg.classList.remove('f-calm', 'f-worried', 'f-fed', 'f-happy', 'f-dead');
    svg.classList.add(`f-${name}`);
  }

  function refresh() {
    const parts = [];
    if (st.ink) parts.push(ctx.t('ui.ink_left', { n: Math.max(0, st.ink - st.inkUsed), max: st.ink }));
    if (st.blocks) parts.push(ctx.t('ui.blocks_left', { n: st.blocks - st.slots.filter((s) => s.placed).length }));
    if (st.goal.gold) parts.push(ctx.t('ui.gold_goal', { p: Math.round(goldShare(st) * 100), need: Math.round(st.goal.gold * 100) }));
    if (st.goal.kill) parts.push(st.monsters.some((m) => m.alive) ? ctx.t('ui.monster_alive') : ctx.t('ui.monster_gone'));
    meter.textContent = parts.join(' · ');
    st.slots.forEach((s, i) => { sprites.slots[i].classList.toggle('placed', s.placed); sprites.slots[i].setAttribute('aria-pressed', String(s.placed)); });
    st.pins.forEach((p, i) => { sprites.pins[i].disabled = p.pulled; sprites.pins[i].classList.toggle('gone', p.pulled); });
    const planning = st.phase === 'plan' && st.status === 'playing';
    goBtn.hidden = !planning; undoBtn.hidden = !planning;
    if (st.ink) goBtn.disabled = st.inkUsed === 0 && !ctx.scripted;
  }

  /** One action (also the ad's scripted ones). */
  function perform(a) {
    if (st.status !== 'playing') return false;
    const ok = act(st, a);
    if (!ok) return false;
    if (a.t === 'pin') { pulled[a.id] = performance.now(); play('pull'); }
    else if (a.t === 'slot') play('pop');
    else if (a.t === 'go') { play('whoosh'); ctx.onStart?.(); }
    else play('click');
    refresh();
    return true;
  }

  // Drawing a stroke.
  const toCell = (ev) => { const r = over.getBoundingClientRect(); return [Math.floor((ev.clientX - r.left) / cell), Math.floor((ev.clientY - r.top) / cell)]; };
  function strokeStart(p) { drawing = { first: (st.strokes || []).length, last: p }; act(st, { t: 'ink', pts: [p, p] }); }
  function strokeTo(p) { if (!drawing) return; act(st, { t: 'ink', pts: [drawing.last, p] }); drawing.last = p; }
  function strokeEnd() {
    if (!drawing) return;
    const parts = (st.strokes || []).splice(drawing.first);
    if (parts.length) st.strokes.push(parts.flat());
    drawing = null; refresh();
    if (st.inkUsed >= st.ink && !ctx.scripted) setTimeout(() => perform({ t: 'go' }), 400);
  }
  if (st.ink) {
    over.addEventListener('pointerdown', (ev) => {
      if (!input || st.phase !== 'plan' || ev.target.closest('button')) return;
      over.setPointerCapture?.(ev.pointerId); strokeStart(toCell(ev)); ev.preventDefault();
    });
    over.addEventListener('pointermove', (ev) => { if (drawing) { strokeTo(toCell(ev)); ev.preventDefault(); } });
    for (const e of ['pointerup', 'pointercancel']) over.addEventListener(e, strokeEnd);
  }
  function onKey(ev) {
    if (!input || st.status !== 'playing' || ev.target.closest('input, select, textarea, .modal, dialog')) return;
    if (/^[1-8]$/.test(ev.key) && st.pins[Number(ev.key) - 1]) { perform({ t: 'pin', id: st.pins[Number(ev.key) - 1].id }); ev.preventDefault(); return; }
    if (st.ink && st.phase === 'plan' && document.activeElement === over) {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
      if (!cursor) cursor = [st.W >> 1, st.H >> 2];
      if (d) {
        const n = ev.shiftKey ? 3 : 1;
        const next = [Math.max(0, Math.min(st.W - 2, cursor[0] + d[0] * n)), Math.max(0, Math.min(st.H - 2, cursor[1] + d[1] * n))];
        if (pen) strokeTo(next);
        cursor = next; ev.preventDefault();
      } else if (ev.key === ' ') {
        pen = !pen; if (pen) strokeStart(cursor); else strokeEnd(); ev.preventDefault();
      } else if (ev.key === 'Enter') { if (pen) { pen = false; strokeEnd(); } perform({ t: 'go' }); ev.preventDefault(); }
      else if (ev.key === 'Backspace') { act(st, { t: 'undo_ink' }); refresh(); ev.preventDefault(); }
      sprites.cursor.hidden = false;
      Object.assign(sprites.cursor.style, { left: `${cursor[0] * cell}px`, top: `${cursor[1] * cell}px`, width: `${cell * 2}px`, height: `${cell * 2}px` });
      sprites.cursor.classList.toggle('pen', pen);
    }
  }
  document.addEventListener('keydown', onKey);

  // Drawing the world.
  function shade(i) { return ((i * 2654435761) >>> 28) / 16; }
  function draw() {
    const C = COLORS[f.colorblind ? 'colorblind' : 'normal'];
    const W = st.W; const H = st.H; const c = cell * dpr; const s = st.s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const grd = g.createLinearGradient(0, 0, 0, canvas.height);
    grd.addColorStop(0, pal.sky); grd.addColorStop(1, '#000');
    g.fillStyle = grd; g.fillRect(0, 0, canvas.width, canvas.height);
    // Walls, by tile, with a lit top edge and a dark bottom edge.
    const mat = st.mat;
    const wallAt = (tx, ty) => tx < 0 || ty < 0 || tx >= st.tw || ty >= st.th || mat[(tx * s + 1) + (ty * s + 1) * W] === MAT.WALL || (mat[tx * s + ty * s * W] === MAT.WALL);
    const T = c * s;
    for (let ty = 0; ty < st.th; ty++) for (let tx = 0; tx < st.tw; tx++) {
      if (mat[tx * s + ty * s * W] !== MAT.WALL) continue;
      g.fillStyle = pal.wall; g.fillRect(tx * T, ty * T, T + 0.5, T + 0.5);
      g.fillStyle = 'rgba(255,255,255,0.10)'; if ((tx + ty) % 2 === 0) g.fillRect(tx * T, ty * T, T, T);
      if (!wallAt(tx, ty - 1)) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(tx * T, ty * T, T, Math.max(2, T * 0.12)); }
      if (!wallAt(tx, ty + 1)) { g.fillStyle = pal.wall_dark; g.fillRect(tx * T, ty * T + T * 0.86, T, T * 0.14); }
      if (!wallAt(tx - 1, ty)) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(tx * T, ty * T, Math.max(1.5, T * 0.08), T); }
      if (!wallAt(tx + 1, ty)) { g.fillStyle = pal.wall_dark; g.fillRect(tx * T + T * 0.92, ty * T, T * 0.08, T); }
    }
    // Particles and solids, cell by cell; liquids lighter at the surface and darker deep down.
    const depth = new Uint8Array(W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = x + y * W; const m = mat[i];
      depth[x] = y > 0 && mat[i - W] === m ? Math.min(255, depth[x] + 1) : 0;
      if (m === MAT.EMPTY || m === MAT.WALL || m === MAT.PIN || m === MAT.HERO || m === MAT.MONSTER) continue;
      if (m === MAT.DRAIN) { g.fillStyle = '#1b1b2f'; g.fillRect(x * c, y * c, c + 0.5, c + 0.5); g.fillStyle = '#555a66'; if ((x + y) % 2) g.fillRect(x * c + c * 0.2, y * c + c * 0.2, c * 0.6, c * 0.6); continue; }
      const col = C[m]; if (!col) continue;
      const top = y > 0 && mat[i - W] === MAT.EMPTY;
      if (m === MAT.GOLD) {
        g.fillStyle = col[0]; g.beginPath(); g.arc(x * c + c / 2, y * c + c / 2, c * 0.62, 0, 6.283); g.fill();
        if (shade(i) > 0.8) { g.fillStyle = col[1]; g.fillRect(x * c + c * 0.25, y * c + c * 0.2, c * 0.3, c * 0.3); }
        continue;
      }
      const liquidCell = m === MAT.WATER || m === MAT.LAVA;
      const flick = m === MAT.LAVA ? ((i * 7 + (st.tick >> 3)) % 11 === 0) : false;
      g.fillStyle = top || flick || shade(i) > 0.9 ? col[1] : liquidCell && depth[x] > 5 ? col[2] : col[0];
      g.fillRect(x * c, y * c, c + 0.6, c + 0.6);
      if (top && liquidCell) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x * c, y * c, c + 0.6, c * 0.35); }
      if (f.colorblind && m === MAT.LAVA && (x + y) % 3 === 0) { g.fillStyle = '#000'; g.fillRect(x * c + c * 0.35, y * c + c * 0.35, c * 0.3, c * 0.3); }
      if (f.colorblind && m === MAT.WATER && y % 3 === 0) { g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x * c, y * c + c * 0.4, c, c * 0.2); }
    }
    // Sources: a pipe in the ceiling, dripping its material.
    for (const src of st.sources) {
      const x0 = src.tx * T; const y0 = src.ty * T;
      g.fillStyle = '#3a3f4a'; g.fillRect(x0 + T * 0.1, y0, T * 0.8, T * 0.45);
      g.fillStyle = '#1b1b2f'; g.fillRect(x0 + T * 0.1, y0 + T * 0.4, T * 0.8, T * 0.1);
      const col = C[src.mat]; if (col) { g.fillStyle = col[0]; g.fillRect(x0 + T * 0.3, y0 + T * 0.5, T * 0.4, T * 0.2); }
    }
    // Pins: golden rods with a ring at the handle end, sliding out when pulled.
    const now = performance.now();
    st.pins.forEach((p) => {
      const t0 = pulled[p.id]; const slide = t0 ? Math.min(1, (now - t0) / 260) : 0;
      if (slide >= 1) return;
      const xs = p.cells.map((k) => k % W); const ys = p.cells.map((k) => (k / W) | 0);
      let x0 = Math.min(...xs) * c; let x1 = (Math.max(...xs) + 1) * c; let y0 = Math.min(...ys) * c; let y1 = (Math.max(...ys) + 1) * c;
      const len = p.horiz ? x1 - x0 : y1 - y0; const off = slide * (len + T);
      const dir = { right: [1, 0], left: [-1, 0], top: [0, -1], bottom: [0, 1] }[p.handle] || [1, 0];
      x0 += dir[0] * off; x1 += dir[0] * off; y0 += dir[1] * off; y1 += dir[1] * off;
      const th = c * 1.5;
      g.fillStyle = '#1b1b2f';
      if (p.horiz) { const cy = (y0 + y1) / 2; g.fillRect(x0 - 1, cy - th / 2 - 1, x1 - x0 + 2, th + 2); g.fillStyle = '#ffd23f'; g.fillRect(x0, cy - th / 2, x1 - x0, th); g.fillStyle = '#fff3a8'; g.fillRect(x0, cy - th / 2, x1 - x0, th * 0.3); }
      else { const cx = (x0 + x1) / 2; g.fillRect(cx - th / 2 - 1, y0 - 1, th + 2, y1 - y0 + 2); g.fillStyle = '#ffd23f'; g.fillRect(cx - th / 2, y0, th, y1 - y0); g.fillStyle = '#fff3a8'; g.fillRect(cx - th / 2, y0, th * 0.3, y1 - y0); }
      const hx = p.horiz ? (dir[0] > 0 ? x1 + c * 1.2 : x0 - c * 1.2) : (x0 + x1) / 2;
      const hy = p.horiz ? (y0 + y1) / 2 : (dir[1] < 0 ? y0 - c * 1.2 : y1 + c * 1.2);
      g.lineWidth = c * 0.9; g.strokeStyle = '#1b1b2f'; g.beginPath(); g.arc(hx, hy, c * 1.3, 0, 6.283); g.stroke();
      g.lineWidth = c * 0.5; g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(hx, hy, c * 1.3, 0, 6.283); g.stroke();
    });
    // Effects: steam, sparks.
    for (let k = fx.length - 1; k >= 0; k--) {
      const e = fx[k]; const age = (now - e.t) / e.life;
      if (age >= 1) { fx.splice(k, 1); continue; }
      g.globalAlpha = 1 - age; g.fillStyle = e.color;
      g.beginPath(); g.arc(e.x * c, (e.y - age * e.rise) * c, c * (0.6 + age * e.grow), 0, 6.283); g.fill();
      g.globalAlpha = 1;
    }
    // A hint: the dotted stroke of a draw level.
    if (ctx.hintStroke && st.phase === 'plan') {
      g.setLineDash([c * 1.2, c]); g.lineWidth = c * 0.8; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.beginPath();
      ctx.hintStroke.forEach(([x, y], k) => (k ? g.lineTo((x + 1) * c, (y + 1) * c) : g.moveTo((x + 1) * c, (y + 1) * c)));
      g.stroke(); g.setLineDash([]);
    }
  }

  function events() {
    for (const e of st.events.splice(0)) {
      if (e.t === 'steam') { if (fx.length < 120) fx.push({ x: (e.i % st.W) + 0.5, y: ((e.i / st.W) | 0), t: performance.now(), life: 700, rise: 4, grow: 1.4, color: 'rgba(240,240,255,0.8)' }); if (e.i % 23 === 0) play('sizzle'); }
      else if (e.t === 'melt') { if (fx.length < 120) fx.push({ x: (e.i % st.W) + 0.5, y: ((e.i / st.W) | 0), t: performance.now(), life: 400, rise: 2, grow: 0.6, color: '#ffb020' }); }
      else if (e.t === 'burn' || e.t === 'bury') {
        const i = st.monsters.findIndex((m) => m.box === e.box);
        sprites.monsters[i]?.classList.add(e.t === 'burn' ? 'burnt' : 'buried'); play('burn'); ctx.say?.('monster_gone');
      } else if (e.t === 'chase') { st.monsters.forEach((m, i) => m.chase > 0 && sprites.monsters[i]?.classList.add('chasing')); face('worried'); }
      else if (e.t === 'dead') {
        face('dead'); const svg = sprites.hero?.firstChild;
        if (svg) { svg.classList.toggle('with-soot', e.reason === 'burnt'); svg.classList.toggle('with-wet', e.reason === 'wet'); }
        if (e.reason === 'caught') sprites.monsters.forEach((m) => m.classList.add('lunge'));
        ctx.shake?.();
      }
    }
  }

  let last = performance.now();
  function frame(now) {
    if (dead) return;
    const n = (f.fast_sim ? 6 : 3) * (st.endTick && st.tick > st.endTick + 30 ? 3 : 1);
    if (now - last > 8) {
      last = now;
      for (let k = 0; k < n && st.status === 'playing'; k++) step(st);
      events();
      if (st.status === 'playing' && st.hero.alive) {
        const danger = st.monsters.some((m) => m.alive && m.chase > 0);
        if (danger) face('worried');
      }
      refresh();
    }
    draw();
    if (st.status !== 'playing' && !ended) {
      ended = true;
      if (st.status === 'won') { face('happy'); play('win'); } else { play('fail'); }
      setTimeout(() => !dead && ctx.onEnd(st.status, st.reason), st.status === 'won' ? 900 : 1300);
    }
    raf = requestAnimationFrame(frame);
  }

  build();
  const ro = new ResizeObserver(() => layout());
  ro.observe(board);
  layout(); refresh();
  raf = requestAnimationFrame(frame);
  if (ctx.focus !== false) setTimeout(() => (over.querySelector('button:not([disabled])') || over).focus?.({ preventScroll: true }), 50);

  return {
    perform,
    setInput(v) { input = v; },
    /** Where an action happens on screen (for the ad's fake hand and the hint arrow). */
    target(a) {
      if (a.t === 'pin') { const i = st.pins.findIndex((p) => p.id === a.id); return sprites.pins[i]; }
      if (a.t === 'slot') return sprites.slots[a.i];
      if (a.t === 'go') return goBtn;
      return over;
    },
    reset() { st = createGrid(level); ended = false; for (const k of Object.keys(pulled)) delete pulled[k]; build(); layout(); refresh(); },
    destroy() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('keydown', onKey); root.remove(); },
    get state() { return st; },
  };
}
