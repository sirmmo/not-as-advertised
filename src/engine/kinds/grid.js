// The grid mechanic: a deterministic falling-particle world drawn from an ASCII map. It runs the
// "pull the pin", "save him from the flood" and "draw to protect him" kinds alike (and any new kind
// made of the same pieces): walls, pins the player pulls, slots where the player places blocks,
// ink the player draws, sources that pour, drains that swallow, and four materials that move
// (water, lava, sand, gold) plus stone (water meeting lava: it falls like sand, and sinks in liquids). A hero to keep alive and monsters to
// get rid of. No game content here: the level is data (FORMAT.md, "Grid levels").
//
// Determinism: integer cells, a fixed scan order that alternates with the tick's parity, no
// randomness and no floating point in the simulation, so the same level and the same actions at
// the same ticks always give the same world, bit for bit (tests/fingerprint.test.mjs).

export const MAT = { EMPTY: 0, WALL: 1, PIN: 2, WATER: 3, LAVA: 4, SAND: 5, GOLD: 6, STONE: 7, HERO: 8, MONSTER: 9, DRAIN: 10, INK: 11, BLOCK: 12 };
export const MAT_NAMES = ['empty', 'wall', 'pin', 'water', 'lava', 'sand', 'gold', 'stone', 'hero', 'monster', 'drain', 'ink', 'block'];
const NAMED = Object.fromEntries(MAT_NAMES.map((n, i) => [n, i]));
const { EMPTY, WALL, PIN, WATER, LAVA, SAND, GOLD, STONE, HERO, MONSTER, DRAIN, INK, BLOCK } = MAT;

/** The map's characters (one per tile). Letters a–h are pins, digits 1–9 sources. */
export const LEGEND = { '#': 'wall', '.': 'empty', '~': 'water', '^': 'lava', ':': 'sand', '$': 'gold', '=': 'stone', H: 'hero', M: 'monster', D: 'drain', '+': 'slot' };
const PIN_RE = /^[a-h]$/;
const SRC_RE = /^[1-9]$/;

const QUIET = 24;        // ticks without a change: the world has settled
const BURY = 10;        // sand cells against a monster that bury it
const CHASE = 24;        // ticks a monster takes to reach the hero once a way is open
const LAVA_EVERY = 3;
const DRAIN_EVERY = 2;   // a drain swallows one tick in two    // lava moves one tick in three: it is thick

const solid = (m) => m === WALL || m === PIN || m === STONE || m === HERO || m === MONSTER || m === DRAIN || m === INK || m === BLOCK || m === SAND || m === GOLD;
const liquid = (m) => m === WATER || m === LAVA;

/** The map's rows, mirrored left to right if asked. */
export function mapRows(level, mirror = false) {
  const rows = level.map.replace(/\r/g, '').split('\n').filter((r) => r.length);
  return mirror ? rows.map((r) => [...r].reverse().join('')) : rows;
}

/** A world from a level: { map, scale?, goal?, deadly?, pins?, sources?, blocks?, ink? }. opts: { mirror }. */
export function createGrid(level, opts = {}) {
  const mirror = !!opts.mirror;
  const rows = mapRows(level, mirror);
  const tw = Math.max(...rows.map((r) => r.length));
  const th = rows.length;
  const s = level.scale || 3;
  const W = tw * s;
  const H = th * s;
  const st = {
    W, H, s, tw, th, mirror, tick: 0,
    mat: new Uint8Array(W * H), aux: new Uint8Array(W * H), stamp: new Uint16Array(W * H),
    pins: [], slots: [], sources: [], monsters: [], hero: { cells: [], alive: true }, heroRoom: new Uint8Array(W * H),
    goal: { kill: false, gold: 0, ...(level.goal || {}) },
    deadly: new Set((level.deadly || ['lava']).map((n) => NAMED[n])),
    blocks: level.blocks || 0, ink: level.ink || 0, inkUsed: 0,
    events: [], quiet: 0, acted: 0, status: 'playing', reason: '', drained: 0, endTick: 0,
  };
  const pinMap = {};
  const pinDefs = level.pins || {};
  const srcDefs = level.sources || {};
  for (let ty = 0; ty < th; ty++) {
    for (let tx = 0; tx < tw; tx++) {
      const ch = rows[ty][tx] || '#';
      let m = EMPTY;
      if (PIN_RE.test(ch)) m = PIN;
      else if (SRC_RE.test(ch)) m = EMPTY;
      else {
        const name = LEGEND[ch];
        if (name === undefined) throw new Error(`${level.id || 'level'}: unknown map character '${ch}'`);
        m = name === 'slot' ? EMPTY : NAMED[name];
      }
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
        const x = tx * s + dx; const y = ty * s + dy; const i = x + y * W;
        // A pin is a rod one cell thick through the middle of its tiles.
        if (m === PIN) continue;
        st.mat[i] = m;
        if (m === HERO) st.hero.cells.push(i);
      }
      if (m === PIN) (pinMap[ch] ||= { id: ch, tiles: [], cells: [] }).tiles.push([tx, ty]);
      if (ch === '+') st.slots.push({ tx, ty, placed: false });
      if (SRC_RE.test(ch)) {
        const d = srcDefs[ch];
        if (!d) throw new Error(`${level.id || 'level'}: source '${ch}' has no definition`);
        st.sources.push({ id: ch, tx, ty, mat: NAMED[d.mat || 'water'], from: d.from || 0, to: d.to ?? 120, every: d.every || 1 });
      }
    }
  }
  // Pins: a rod one cell thick through the middle cell row (or column) of their tiles.
  for (const id of Object.keys(pinMap).sort()) {
    const p = pinMap[id];
    // Horizontal if its tiles share a row; a pin of one tile is vertical when walls hold it above and below.
    const sameRow = p.tiles.every((t) => t[1] === p.tiles[0][1]);
    const [ox, oy] = p.tiles[0];
    const wallAt = (x, y) => (rows[y]?.[x] ?? '#') === '#';
    const dir = pinDefs[id]?.dir;
    const horiz = dir ? dir === 'h' : sameRow && (p.tiles.length > 1 || !(wallAt(ox, oy - 1) && wallAt(ox, oy + 1)));
    const xs = p.tiles.map((t) => t[0]); const ys = p.tiles.map((t) => t[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    for (const [tx, ty] of p.tiles) {
      for (let k = 0; k < s; k++) {
        const x = horiz ? tx * s + k : tx * s + (s >> 1);
        const y = horiz ? ty * s + (s >> 1) : ty * s + k;
        const i = x + y * W;
        st.mat[i] = PIN; st.aux[i] = st.pins.length + 1; p.cells.push(i);
      }
    }
    let handle = pinDefs[id]?.handle || (horiz ? 'right' : 'top');
    if (mirror) handle = handle === 'left' ? 'right' : handle === 'right' ? 'left' : handle;
    st.pins.push({ id, horiz, box, cells: p.cells, handle, pulled: false });
  }
  // Monsters: each connected group of M tiles.
  const seen = new Set();
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    if (rows[ty][tx] !== 'M' || seen.has(`${tx},${ty}`)) continue;
    const stack = [[tx, ty]]; const tiles = []; seen.add(`${tx},${ty}`);
    while (stack.length) {
      const [a, b] = stack.pop(); tiles.push([a, b]);
      for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
        if (rows[d]?.[c] === 'M' && !seen.has(`${c},${d}`)) { seen.add(`${c},${d}`); stack.push([c, d]); }
      }
    }
    const cells = [];
    for (const [a, b] of tiles) for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) cells.push(a * s + dx + (b * s + dy) * W);
    const xs = tiles.map((t) => t[0]); const ys = tiles.map((t) => t[1]);
    st.monsters.push({ cells, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], alive: true, chase: 0 });
  }
  if (st.hero.cells.length) {
    const xs = st.hero.cells.map((i) => i % W); const ys = st.hero.cells.map((i) => (i / W) | 0);
    st.hero.box = [Math.min(...xs) / s, Math.min(...ys) / s, (Math.max(...xs) + 1) / s - 1, (Math.max(...ys) + 1) / s - 1];
  }
  st.phase = st.slots.length || st.ink ? 'plan' : 'run';
  // Let the map settle before play (a map is drawn by hand: loose sand finds its rest), then count from 0.
  const ph = st.phase; st.phase = 'settle';
  for (let k = 0; k < 4000 && st.quiet < QUIET; k++) simulate(st, false);
  st.phase = ph; st.tick = 0; st.quiet = 0; st.events = []; st.stamp.fill(0);
  st.gold0 = count(st, GOLD);
  st.endTick = st.sources.reduce((a, x) => Math.max(a, x.to), 0);
  if (!st.hero.alive) { st.status = 'lost'; st.reason = st.hero.reason; }
  return st;
}

export function count(st, m) { let n = 0; for (let i = 0; i < st.mat.length; i++) if (st.mat[i] === m) n++; return n; }
/**
 * Gold the hero can reach (through open space, water or other gold: not through walls, pins,
 * stone, sand or lava), as a share of the gold at the start. Marks those cells in st.heroRoom.
 */
export function goldShare(st) {
  if (!st.gold0) return 0;
  const { W, H, mat } = st;
  const room = st.heroRoom; room.fill(0);
  const q = [];
  for (const i of st.hero.cells) { room[i] = 1; q.push(i); }
  let n = 0; let h = 0;
  while (h < q.length) {
    const i = q[h++]; const x = i % W; const y = (i / W) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = nx + ny * W;
      if (room[j]) continue;
      const m = mat[j];
      if (m !== EMPTY && m !== WATER && m !== GOLD) continue;
      room[j] = 1; q.push(j);
      if (m === GOLD) n++;
    }
  }
  return n / st.gold0;
}

/** What the player can still do. */
export function moves(st) {
  if (st.status !== 'playing') return [];
  const out = st.pins.filter((p) => !p.pulled).map((p) => ({ t: 'pin', id: p.id }));
  if (st.phase === 'plan') {
    if (st.blocks > 0) st.slots.forEach((sl, i) => out.push({ t: 'slot', i }));
    out.push({ t: 'go' });
  }
  return out;
}

/**
 * A player's action: { t: 'pin', id }, { t: 'slot', i } (place or take back a block, while
 * planning), { t: 'ink', pts: [[x, y], ...] } (a stroke in cell coordinates, while planning),
 * { t: 'undo_ink' }, { t: 'go' } (start the flow). Returns true if it changed anything.
 */
export function act(st, a) {
  if (st.status !== 'playing') return false;
  const W = st.W; const s = st.s;
  if (a.t === 'pin') {
    const p = st.pins.find((x) => x.id === a.id);
    if (!p || p.pulled) return false;
    p.pulled = true;
    for (const i of p.cells) if (st.mat[i] === PIN) st.mat[i] = EMPTY;
    st.acted++; st.quiet = 0; st.events.push({ t: 'pull', id: p.id, tick: st.tick });
    return true;
  }
  if (st.phase !== 'plan') return false;
  if (a.t === 'slot') {
    const sl = st.slots[a.i];
    if (!sl) return false;
    const used = st.slots.filter((x) => x.placed).length;
    if (!sl.placed && used >= st.blocks) return false;
    sl.placed = !sl.placed;
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
      const i = sl.tx * s + dx + (sl.ty * s + dy) * W;
      if (sl.placed && st.mat[i] === EMPTY) st.mat[i] = BLOCK;
      else if (!sl.placed && st.mat[i] === BLOCK) st.mat[i] = EMPTY;
    }
    return true;
  }
  if (a.t === 'ink') {
    const pts = a.pts;
    const placed = [];
    const put = (x, y) => {
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const cx = x + ox; const cy = y + oy;
        if (cx < 0 || cy < 0 || cx >= W || cy >= st.H) continue;
        const i = cx + cy * W;
        if (st.mat[i] !== EMPTY || st.inkUsed >= st.ink) continue;
        st.mat[i] = INK; st.inkUsed++; placed.push(i);
      }
    };
    for (let k = 0; k < pts.length; k++) {
      const [x0, y0] = pts[Math.max(0, k - 1)]; const [x1, y1] = pts[k];
      line(x0, y0, x1, y1, put);
    }
    if (placed.length) { (st.strokes ||= []).push(placed); return true; }
    return false;
  }
  if (a.t === 'undo_ink') {
    const last = st.strokes?.pop(); if (!last) return false;
    for (const i of last) if (st.mat[i] === INK) { st.mat[i] = EMPTY; st.inkUsed--; }
    return true;
  }
  if (a.t === 'go') {
    st.phase = 'run'; st.acted++; st.quiet = 0; st.events.push({ t: 'go', tick: st.tick });
    return true;
  }
  return false;
}

/** Bresenham between two cells, integer only. */
function line(x0, y0, x1, y1, put) {
  x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
  const dx = Math.abs(x1 - x0); const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1; const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    put(x0, y0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/** One tick of the world (does nothing while planning or once decided). */
export function step(st) {
  if (st.status !== 'playing' || st.phase === 'plan') return;
  simulate(st, true);
}

function simulate(st, judge) {
  const { W, H, mat, stamp } = st;
  st.tick++;
  const mark = (st.tick & 0x7fff) + 1;
  let changes = 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? WALL : mat[x + y * W]);
  const move = (i, j) => { const m = mat[i]; mat[i] = mat[j]; mat[j] = m; stamp[j] = mark; stamp[i] = mat[i] === EMPTY ? 0 : mark; changes++; };

  // Sources pour while running.
  if (st.phase === 'run') {
    for (const src of st.sources) {
      if (st.tick < src.from || st.tick > src.to || (st.tick - src.from) % src.every) continue;
      const y = src.ty * st.s + (st.s >> 1);
      for (let k = 0; k < st.s; k++) {
        const i = src.tx * st.s + k + y * W;
        if (mat[i] === EMPTY) { mat[i] = src.mat; stamp[i] = mark; changes++; }
      }
    }
  }
  const lavaTurn = st.tick % LAVA_EVERY === 0;
  const ltr = (st.tick & 1) === 0;
  for (let y = H - 2; y >= 0; y--) {
    for (let n = 0; n < W; n++) {
      const x = ltr ? n : W - 1 - n;
      const i = x + y * W;
      const m = mat[i];
      if (m !== WATER && m !== LAVA && m !== SAND && m !== GOLD && m !== STONE) continue;
      if (stamp[i] === mark) continue;
      if (m === LAVA && !lavaTurn) continue;
      const d = ((x + y + st.tick) & 1) ? 1 : -1;
      const below = mat[i + W];
      if (m === SAND || m === GOLD || m === STONE) {
        if (below === EMPTY || liquid(below)) { move(i, i + W); continue; }
        let done = false;
        for (const e of [d, -d]) {
          const side = at(x + e, y); const diag = at(x + e, y + 1);
          if ((side === EMPTY || liquid(side)) && (diag === EMPTY || liquid(diag))) { move(i, i + e + W); done = true; break; }
        }
        if (done) continue;
        continue;
      }
      // Liquids.
      if (below === EMPTY) { move(i, i + W); continue; }
      let done = false;
      for (const e of [d, -d]) {
        if (at(x + e, y) === EMPTY && at(x + e, y + 1) === EMPTY) { move(i, i + e + W); done = true; break; }
      }
      if (done) continue;
      const reach = W; // a liquid looks along its row, as far as it is open, for somewhere lower
      let best = 0; let bestK = reach + 1;
      for (const e of [d, -d]) {
        for (let k = 1; k <= reach && k < bestK; k++) {
          if (at(x + e * k, y) !== EMPTY) break;
          if (at(x + e * k, y + 1) === EMPTY) { if (k < bestK) { bestK = k; best = e; } break; }
        }
      }
      if (best) move(i, i + best);
    }
  }

  // What meets what: lava and water make stone (and steam), lava melts gold, drains swallow liquids.
  const ev = st.events;
  const drainTurn = st.tick % DRAIN_EVERY === 0;
  for (let i = 0; i < mat.length; i++) {
    const m = mat[i];
    if (m !== LAVA && m !== DRAIN) continue;
    const x = i % W;
    const nb = [x + 1 < W ? i + 1 : -1, x > 0 ? i - 1 : -1, i + W < mat.length ? i + W : -1, i - W >= 0 ? i - W : -1];
    for (const j of nb) {
      if (j < 0) continue;
      if (m === LAVA && mat[i] === LAVA && mat[j] === WATER) { mat[i] = STONE; mat[j] = EMPTY; changes++; if (ev.length < 400) ev.push({ t: 'steam', i: j, tick: st.tick }); }
      else if (m === LAVA && mat[i] === LAVA && mat[j] === GOLD) { mat[j] = EMPTY; changes++; if (ev.length < 400) ev.push({ t: 'melt', i: j, tick: st.tick }); }
      else if (m === DRAIN && drainTurn && liquid(mat[j])) { mat[j] = EMPTY; st.drained++; changes++; }
    }
  }
  // Monsters burn in lava, or are buried under enough sand.
  for (const mo of st.monsters) {
    if (!mo.alive) continue;
    let sand = 0;
    const burnt = touches(st, mo.cells, (n) => { if (n === SAND) sand++; return n === LAVA; });
    if (burnt || sand >= BURY) {
      mo.alive = false;
      for (const i of mo.cells) mat[i] = EMPTY;
      ev.push({ t: burnt ? 'burn' : 'bury', box: mo.box, tick: st.tick }); changes++;
    }
  }
  // The hero: anything deadly touching him.
  if (st.hero.alive && st.hero.cells.length) {
    let hit = 0;
    if (touches(st, st.hero.cells, (n) => { if (st.deadly.has(n)) { hit = n; return true; } return false; })) {
      st.hero.alive = false; st.hero.reason = { [LAVA]: 'burnt', [WATER]: 'wet', [SAND]: 'buried', [GOLD]: 'bonked' }[hit] || 'hit';
      ev.push({ t: 'dead', reason: st.hero.reason, tick: st.tick });
    }
  }
  // Monsters find a way to the hero (every 4 ticks; a few ticks' run before they reach him).
  if (st.tick % 4 === 0 && st.hero.alive) {
    for (const mo of st.monsters) {
      if (!mo.alive) continue;
      if (reaches(st, mo)) { mo.chase += 4; if (mo.chase === 4) ev.push({ t: 'chase', box: mo.box, tick: st.tick }); }
      else mo.chase = 0;
      if (mo.chase >= CHASE) { st.hero.alive = false; st.hero.reason = 'caught'; ev.push({ t: 'dead', reason: 'caught', tick: st.tick }); }
    }
  }
  if (changes) st.quiet = 0; else st.quiet++;
  if (judge) judgeWorld(st);
}

function touches(st, cells, f) {
  const { W, mat } = st;
  for (const i of cells) {
    const x = i % W;
    if (x + 1 < W && f(mat[i + 1])) return true;
    if (x > 0 && f(mat[i - 1])) return true;
    if (i + W < mat.length && f(mat[i + W])) return true;
    if (i - W >= 0 && f(mat[i - W])) return true;
  }
  return false;
}

/** Can a monster walk (or swim) to the hero, through open space, water or loose gold? */
function reaches(st, mo) {
  const { W, H, mat } = st;
  const seen = new Uint8Array(W * H);
  const q = [];
  for (const i of mo.cells) { seen[i] = 1; q.push(i); }
  let h = 0;
  while (h < q.length) {
    const i = q[h++]; const x = i % W; const y = (i / W) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = nx + ny * W;
      if (seen[j]) continue;
      seen[j] = 1;
      const m = mat[j];
      if (m === HERO) return true;
      if (m === EMPTY || m === WATER || m === GOLD) q.push(j);
    }
  }
  return false;
}

/** Decides the world once it has settled: won, lost, or the player's turn again. */
function judgeWorld(st) {
  if (!st.hero.alive) { st.status = 'lost'; st.reason = st.hero.reason; return; }
  // Too much gold lost (melted) to ever reach the goal.
  if (st.goal.gold && st.gold0 && count(st, GOLD) / st.gold0 + 1e-9 < st.goal.gold) { st.status = 'lost'; st.reason = 'nogold'; return; }
  if (st.quiet < QUIET || st.phase !== 'run' || st.tick <= st.endTick) return;
  if (st.monsters.some((m) => m.alive && m.chase > 0)) return;
  if (goalMet(st) && st.acted > 0) { st.status = 'won'; st.reason = 'goal'; return; }
  if (!st.pins.some((p) => !p.pulled)) {
    st.status = 'lost';
    st.reason = st.goal.kill && st.monsters.some((m) => m.alive) ? 'monster' : st.goal.gold && goldShare(st) < st.goal.gold ? 'nogold' : 'stuck';
  }
}

export function goalMet(st) {
  if (!st.hero.alive) return false;
  if (st.goal.kill && st.monsters.some((m) => m.alive)) return false;
  if (st.goal.gold && goldShare(st) + 1e-9 < st.goal.gold) return false;
  return true;
}

/** Runs until the world decides or settles waiting for the player (or `max` ticks). */
export function settle(st, max = 6000) {
  for (let k = 0; k < max && st.status === 'playing'; k++) {
    step(st);
    if (st.phase === 'run' && st.quiet >= QUIET && st.tick > st.endTick && !st.monsters.some((m) => m.alive && m.chase > 0)) break;
  }
  return st;
}

/** A level played with `actions`, the world settling after each (as a solution is written). */
export function replay(level, actions, opts = {}) {
  const st = createGrid(level, opts);
  for (const a of actions) {
    if (st.status !== 'playing') break;
    let x = typeof a === 'string' ? { t: 'pin', id: a } : a;
    // A drawn stroke is written for the unmirrored level: mirror its points (the brush is 2 cells wide).
    if (x.t === 'ink' && st.mirror) x = { ...x, pts: x.pts.map(([px, py]) => [st.W - 2 - px, py]) };
    act(st, x);
    if (x.t === 'pin' || x.t === 'go') settle(st);
  }
  if (st.status === 'playing' && st.phase === 'plan') { act(st, { t: 'go' }); settle(st); }
  else if (st.status === 'playing') settle(st);
  return st;
}

/**
 * Every way to win a pins or slots level, by brute force: each order of pins (the world settling
 * between pulls; orders stop at the first decision), or each set of at most `blocks` slots.
 * Returns { wins: [[...actions]], losses: n, tried: n }.
 */
export function solve(level, opts = {}) {
  const probe = createGrid(level, opts);
  const wins = []; let losses = 0; let tried = 0;
  if (probe.pins.length) {
    const ids = probe.pins.map((p) => p.id);
    const go = (prefix) => {
      const st = replay(level, prefix, opts);
      if (prefix.length) tried++;
      if (st.status === 'won') { wins.push(prefix); return; }
      if (st.status === 'lost') { losses++; return; }
      for (const id of ids) if (!prefix.includes(id)) go([...prefix, id]);
    };
    go([]);
  } else if (probe.slots.length) {
    const n = probe.slots.length;
    for (let mask = 0; mask < 1 << n; mask++) {
      const set = []; for (let k = 0; k < n; k++) if (mask & (1 << k)) set.push(k);
      if (set.length > probe.blocks) continue;
      tried++;
      const st = replay(level, [...set.map((i) => ({ t: 'slot', i })), { t: 'go' }], opts);
      if (st.status === 'won') wins.push(set.map((i) => ({ t: 'slot', i }))); else losses++;
    }
  }
  return { wins, losses, tried };
}

/** The world's fingerprint: its cells and tick. */
export function gridBytes(st) {
  const out = new Uint8Array(st.mat.length + 4);
  out.set(st.mat);
  out[st.mat.length] = st.tick & 255; out[st.mat.length + 1] = (st.tick >> 8) & 255;
  out[st.mat.length + 2] = st.hero.alive ? 1 : 0; out[st.mat.length + 3] = st.monsters.filter((m) => m.alive).length;
  return out;
}
