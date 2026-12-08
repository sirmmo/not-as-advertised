// A fake app's "real game": currencies, actions that cost and give them (and take days), and a
// script of beats the player goes through looking for the way out. Beats (FORMAT.md, "Apps"):
//   { who, line }       someone speaks (the hero, the app's mascot); the player taps on
//   { tap = <action> }  the app insists the player tap that action (the forced tutorial hand)
//   { encounter = id }  a dark pattern (src/engine/patterns.js), to be seen through
//   { exit = true }     the way out: the chapter's app is over
// Other actions can be tapped at any time, for the joke; they never block the script.

export function createApp(app) {
  const cur = {};
  for (const c of app.currencies || []) cur[c.id] = c.start || 0;
  return { id: app.id, app, b: 0, cur, taps: {}, done: false, timers: [] };
}

export const beatOf = (st) => st.app.beat[st.b] || { exit: true };

/** What an action does to the currencies: { ok, missing: [ids] } (it applies only when ok). */
export function useAction(st, id) {
  const a = (st.app.action || []).find((x) => x.id === id);
  if (!a) return { ok: false, missing: [] };
  const missing = Object.entries(a.costs || {}).filter(([k, v]) => (st.cur[k] || 0) < v).map(([k]) => k);
  st.taps[id] = (st.taps[id] || 0) + 1;
  if (missing.length && !a.free_fail) return { ok: false, missing, action: a };
  for (const [k, v] of Object.entries(a.costs || {})) st.cur[k] = Math.max(0, (st.cur[k] || 0) - v);
  for (const [k, v] of Object.entries(a.gives || {})) st.cur[k] = (st.cur[k] || 0) + v;
  if (a.time) st.timers.push({ action: id, label: a.time });
  return { ok: true, missing, action: a };
}

/**
 * The player: { t: 'next' } past a line, { t: 'action', id } on an action button, { t: 'escaped' }
 * when the beat's encounter was seen through, { t: 'exit' } through the way out. Returns { advanced, used? }.
 */
export function actApp(st, x) {
  if (st.done) return { advanced: false };
  const beat = beatOf(st);
  let used = null;
  if (x.t === 'action') used = useAction(st, x.id);
  const advance = () => { st.b++; return { advanced: true, used }; };
  if (beat.line && x.t === 'next') return advance();
  if (beat.tap && x.t === 'action' && x.id === beat.tap && (used?.ok || beat.any_result)) return advance();
  if (beat.encounter && x.t === 'escaped') return advance();
  if (beat.exit && x.t === 'exit') { st.done = true; return { advanced: true, used }; }
  return { advanced: false, used };
}

/** Plays an app's script straight through (lines, the asked-for taps, each encounter escaped). */
export function runApp(app) {
  const st = createApp(app);
  for (let k = 0; k < 500 && !st.done; k++) {
    const b = beatOf(st);
    if (b.exit) { st.done = true; break; }
    if (b.line) actApp(st, { t: 'next' });
    else if (b.tap) { const r = actApp(st, { t: 'action', id: b.tap }); if (!r.advanced) return { st, stuck: b }; }
    else if (b.encounter) actApp(st, { t: 'escaped' });
  }
  return { st, stuck: null };
}

/** Big numbers the way idle games print them: 1.2K, 3.4M ... then the made-up names. */
const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'UDc', 'DDc', 'TDc', 'QaDc'];
export function bigNumber(n) {
  if (n < 1000) return String(Math.floor(n));
  let u = 0; let v = n;
  while (v >= 1000 && u < UNITS.length - 1) { v /= 1000; u++; }
  return `${v >= 100 ? Math.floor(v) : v.toFixed(1).replace(/\.0$/, '')}${UNITS[u]}`;
}
