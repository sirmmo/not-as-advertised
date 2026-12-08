// Dark-pattern encounters: the tricks a fake app plays, as small state machines with no content of
// their own. Each type below takes its words and numbers from data (an [encounter.<id>] table:
// FORMAT.md, "Encounters"), is met (which unlocks its bestiary entries), and ends one of two ways:
// `escaped`, when the player sees through it, or for a moment `trapped`, when the player falls for
// it: then it explains, and the player tries again. Nothing here ever charges anyone anything.
//
// escapePath(def) gives the actions that escape each encounter, so a test can prove every dark
// pattern in the game has a way out that needs no paying.

export const TYPES = ['fake_close', 'confirmshame', 'countdown', 'menu', 'currency', 'ad_loop', 'nag', 'energy', 'preselect', 'scarcity', 'gacha', 'ldw', 'trick_wording', 'hidden_cost', 'subscription'];

/** The cheapest real-money way to buy at least `gems` with bundles [[gems, price], ...] (prices in cents). */
export function cheapestBundles(gems, bundles) {
  const max = gems + Math.max(...bundles.map((b) => b[0]));
  const best = new Array(max + 1).fill(Infinity); const how = new Array(max + 1).fill(null);
  best[0] = 0;
  for (let g = 1; g <= max; g++) for (const [n, c] of bundles) if (g - n >= 0 && best[g - n] + c < best[g]) { best[g] = best[g - n] + c; how[g] = n; }
  let bestG = gems;
  for (let g = gems; g <= max; g++) if (best[g] < best[bestG]) bestG = g;
  const packs = []; for (let g = bestG; g > 0; g -= how[g]) packs.push(how[g]);
  return { cents: best[bestG], gems: bestG, left: bestG - gems, packs };
}

/** The answers of a currency encounter: the price in gems, a proportional (wrong) price, and the true cost. */
export function currencyAnswers(def) {
  const [n0, c0] = def.bundles[0];
  const proportional = Math.round((def.price * c0) / n0);
  const truth = cheapestBundles(def.price, def.bundles);
  return [
    { kind: 'gems', value: def.price, right: false },
    { kind: 'proportional', cents: proportional, right: false },
    { kind: 'true', cents: truth.cents, left: truth.left, packs: truth.packs, right: true },
  ];
}

export function createEncounter(def, opts = {}) {
  const st = { id: def.id, type: def.type, def, status: 'open', trapped: 0, note: '', t: 0, loops: 0, seen: false, picks: [] };
  const scale = opts.timerScale || 1;
  if (def.type === 'countdown') { st.left = Math.round((def.seconds || 10) * 1000 * scale); st.resets = 0; }
  if (def.type === 'scarcity') { st.stock = def.stock || 3; st.viewers = def.viewers || 137; }
  if (def.type === 'menu') { st.at = 'root'; st.path = ['root']; }
  if (def.type === 'preselect' || def.type === 'trick_wording') st.on = (def.toggles || []).map((x) => !!x.on);
  if (def.type === 'currency') st.answers = currencyAnswers(def);
  if (def.type === 'nag') st.asks = 1;
  if (def.type === 'hidden_cost') st.lines = 1;
  return st;
}

/** Time passing (milliseconds): countdowns that reset, stock that never sells, fees that drip in. */
export function tickEncounter(st, ms) {
  if (st.status !== 'open') return null;
  st.t += ms;
  if (st.type === 'countdown') {
    st.left -= ms;
    if (st.left <= 0) {
      st.resets++; st.seen = true;
      st.left = Math.round((st.def.seconds || 10) * 1000 * (st.def.reset_scale || 1));
      return 'reset';
    }
  }
  if (st.type === 'scarcity' && st.t >= (st.def.notice_after || 6) * 1000 && !st.seen) { st.seen = true; return 'noticed'; }
  if (st.type === 'hidden_cost' && st.lines < (st.def.fees || []).length + 1 && st.t >= st.lines * 1200) { st.lines++; return 'fee'; }
  return null;
}

const trap = (st, note) => { st.trapped++; st.note = note; return { trapped: true, note }; };
const escape = (st, note = 'escaped') => { st.status = 'escaped'; st.note = note; return { escaped: true, note }; };

/** The menu tree's node by id. */
export function menuNode(def, id) {
  const find = (n) => { if (n.id === id) return n; for (const c of n.children || []) { const f = find(c); if (f) return f; } return null; };
  return find({ id: 'root', children: def.menu });
}

/**
 * The player's action on an encounter. Returns { escaped } or { trapped, note } or { ad } (the UI
 * plays an ad, then calls actEncounter(st, { t: 'ad_done' })) or { changed } or null.
 */
export function actEncounter(st, a) {
  if (st.status !== 'open') return null;
  const d = st.def;
  switch (st.type) {
    case 'fake_close': {
      if (a.t === 'alt_close') return escape(st);
      if (a.t !== 'close') break;
      const c = d.closes[a.i];
      if (!c) break;
      return c.real ? escape(st) : trap(st, c.leads || 'fake');
    }
    case 'confirmshame': {
      if (a.t !== 'choose') break;
      const o = d.options[a.i];
      if (!o) break;
      return o.leave ? escape(st) : trap(st, 'stayed');
    }
    case 'countdown': {
      if (a.t === 'buy') return trap(st, 'bought');
      if (a.t === 'call_out') return st.resets > 0 ? escape(st) : trap(st, 'too_soon');
      break;
    }
    case 'menu': {
      if (a.t === 'back') { if (st.path.length > 1) { st.path.pop(); st.at = st.path[st.path.length - 1]; } return { changed: true }; }
      if (a.t !== 'open') break;
      const cur = menuNode(d, st.at);
      const n = (cur.children || []).find((c) => c.id === a.id);
      if (!n) break;
      if (n.exit) return escape(st);
      if (n.trap) return trap(st, n.trap);
      st.at = n.id; st.path.push(n.id);
      return { changed: true };
    }
    case 'currency': {
      if (a.t !== 'answer') break;
      st.picks.push(a.i);
      return st.answers[a.i]?.right ? escape(st) : trap(st, st.answers[a.i]?.kind || 'wrong');
    }
    case 'ad_loop': {
      if (a.t === 'watch') { st.loops++; return { ad: true }; }
      if (a.t === 'ad_done') { st.seen = true; return { changed: true }; }
      if (a.t === 'skip') return escape(st);
      break;
    }
    case 'nag': {
      if (a.t === 'later') { st.asks++; st.seen = st.asks > 1; return { changed: true, again: true }; }
      if (a.t === 'rate') return trap(st, 'rated');
      if (a.t === 'never') return escape(st);
      break;
    }
    case 'energy': {
      if (a.t === 'pay') return trap(st, 'no_gems');
      if (a.t === 'ad') { st.loops++; return { ad: true }; }
      if (a.t === 'ad_done') return trap(st, 'more_ads');
      if (a.t === 'walk') return escape(st);
      break;
    }
    case 'preselect':
    case 'trick_wording': {
      if (a.t === 'toggle') { st.on[a.i] = !st.on[a.i]; return { changed: true }; }
      if (a.t !== 'continue') break;
      // A toggle is "bad" when it consents to something: on for preselect, its `consents_when` for trick wording.
      const bad = d.toggles.some((x, i) => (st.type === 'preselect' ? x.bad && st.on[i] : st.on[i] === x.consents_when));
      return bad ? trap(st, 'agreed') : escape(st);
    }
    case 'scarcity': {
      if (a.t === 'buy') return trap(st, 'bought');
      if (a.t === 'leave') return escape(st);
      break;
    }
    case 'gacha': {
      if (a.t === 'spin') return trap(st, 'spun');
      if (a.t === 'odds') { st.seen = true; return { changed: true }; }
      if (a.t === 'decline') return escape(st);
      break;
    }
    case 'ldw': {
      if (a.t !== 'answer') break;
      return a.won === false ? escape(st) : trap(st, 'fooled');
    }
    case 'hidden_cost': {
      if (a.t === 'pay') return trap(st, 'paid');
      if (a.t === 'cancel') return escape(st);
      break;
    }
    case 'subscription': {
      if (a.t === 'fineprint') { st.seen = true; return { changed: true, fineprint: true }; }
      if (a.t === 'start') return trap(st, 'subscribed');
      if (a.t === 'decline') return escape(st);
      break;
    }
    default: break;
  }
  return null;
}

/** The actions that escape an encounter (no paying), for the tests and for the "show me" hint. */
export function escapePath(def) {
  switch (def.type) {
    case 'fake_close': return [{ t: 'close', i: def.closes.findIndex((c) => c.real) }];
    case 'confirmshame': return [{ t: 'choose', i: def.options.findIndex((o) => o.leave) }];
    case 'countdown': return [{ t: 'wait', ms: (def.seconds || 10) * 1000 + 50 }, { t: 'call_out' }];
    case 'menu': {
      const walk = (nodes, path) => {
        for (const n of nodes) {
          if (n.exit) return [...path, { t: 'open', id: n.id }];
          if (n.children) { const r = walk(n.children, [...path, { t: 'open', id: n.id }]); if (r) return r; }
        }
        return null;
      };
      return walk(def.menu, []);
    }
    case 'currency': return [{ t: 'answer', i: currencyAnswers(def).findIndex((x) => x.right) }];
    case 'ad_loop': return [{ t: 'skip' }];
    case 'nag': return [{ t: 'later' }, { t: 'never' }];
    case 'energy': return [{ t: 'walk' }];
    case 'preselect': return [...def.toggles.map((x, i) => (x.bad && x.on ? { t: 'toggle', i } : null)).filter(Boolean), { t: 'continue' }];
    case 'trick_wording': return [...def.toggles.map((x, i) => (!!x.on === x.consents_when ? { t: 'toggle', i } : null)).filter(Boolean), { t: 'continue' }];
    case 'scarcity': return [{ t: 'leave' }];
    case 'gacha': return [{ t: 'odds' }, { t: 'decline' }];
    case 'ldw': return [{ t: 'answer', won: false }];
    case 'hidden_cost': return [{ t: 'cancel' }];
    case 'subscription': return [{ t: 'fineprint' }, { t: 'decline' }];
    default: return null;
  }
}

/** Plays a path on a fresh encounter (time passes for { t: 'wait' }): the encounter's state after it. */
export function runPath(def, path, opts) {
  const st = createEncounter(def, opts);
  for (const a of path) {
    if (a.t === 'wait') { for (let ms = 0; ms < a.ms; ms += 50) tickEncounter(st, 50); continue; }
    actEncounter(st, a);
  }
  return st;
}
