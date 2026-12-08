// Every dark pattern in the game has an escape, and the escape never pays: its path, played on a
// fresh encounter, escapes, and none of its actions is a purchase. Falling for each trick traps
// without ending the encounter. Each fake app's script runs to its exit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './load.mjs';
import { TYPES, escapePath, runPath, createEncounter, actEncounter, cheapestBundles, currencyAnswers } from '../src/engine/patterns.js';
import { runApp } from '../src/engine/app.js';

const G = await game();
const PAYING = new Set(['buy', 'pay', 'spin', 'start', 'rate']);

for (const def of Object.values(G.encounters)) {
  test(`${def.app} / ${def.id} (${def.type}): has an escape that never pays`, () => {
    const path = escapePath(def);
    assert.ok(path && path.length, 'an escape path');
    for (const a of path) assert.ok(!PAYING.has(a.t), `the escape uses ${a.t}`);
    assert.equal(runPath(def, path).status, 'escaped');
    assert.equal(runPath(def, path, { timerScale: 1.5 }).status === 'escaped' || def.type === 'countdown', true);
  });
}

test('every encounter type in the engine is used by the game', () => {
  const used = new Set(Object.values(G.encounters).map((e) => e.type));
  for (const t of TYPES) assert.ok(used.has(t), t);
});

test('falling for a trick traps, and the encounter stays open', () => {
  const traps = { fake_close: (d) => ({ t: 'close', i: d.closes.findIndex((c) => !c.real) }), confirmshame: (d) => ({ t: 'choose', i: d.options.findIndex((o) => !o.leave) }), countdown: () => ({ t: 'buy' }), currency: () => ({ t: 'answer', i: 0 }), nag: () => ({ t: 'rate' }), energy: () => ({ t: 'pay' }), preselect: () => ({ t: 'continue' }), scarcity: () => ({ t: 'buy' }), gacha: () => ({ t: 'spin' }), ldw: () => ({ t: 'answer', won: true }), hidden_cost: () => ({ t: 'pay' }), subscription: () => ({ t: 'start' }) };
  for (const def of Object.values(G.encounters)) {
    const f = traps[def.type]; if (!f) continue;
    const st = createEncounter(def);
    const r = actEncounter(st, f(def));
    assert.ok(r?.trapped, `${def.id}: trapped`);
    assert.equal(st.status, 'open', `${def.id}: still open`);
  }
});

test('a fake countdown resets, and calling it out before the reset is too soon', () => {
  const def = Object.values(G.encounters).find((e) => e.type === 'countdown');
  const st = createEncounter(def);
  assert.ok(actEncounter(st, { t: 'call_out' }).trapped);
  const after = runPath(def, [{ t: 'wait', ms: def.seconds * 1000 + 100 }]);
  assert.equal(after.resets, 1);
});

test('the true price of gems: cheapest bundles and leftovers', () => {
  assert.deepEqual(cheapestBundles(340, [[100, 199], [500, 499], [1200, 999]]), { cents: 499, gems: 500, left: 160, packs: [500] });
  const a = currencyAnswers({ price: 750, bundles: [[500, 499], [1200, 999], [2500, 1999]] });
  assert.equal(a.find((x) => x.right).cents, 998);
});

for (const app of Object.values(G.apps)) {
  test(`${app.id}: its script runs to the exit`, () => {
    const { st, stuck } = runApp(app);
    assert.equal(stuck, null, JSON.stringify(stuck));
    assert.ok(st.b >= app.beat.length - 1);
  });
}
