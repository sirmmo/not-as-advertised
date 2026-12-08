// Determinism: the fluids are integer cellular automata with a fixed scan order, so a level and
// the same actions give the same world, bit for bit, every time and on every machine. The
// fingerprints of every grid level after its solution are kept in tests/fingerprints.json
// (regenerate with `npm run fingerprints` after a deliberate change to the physics or a level).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { game, root } from './load.mjs';
import { replay, createGrid, act, step, gridBytes } from '../src/engine/kinds/grid.js';
import { fingerprint, makeRng, rand, shuffled } from '../src/engine/rng.js';

const G = await game();
const golden = JSON.parse(readFileSync(`${root}tests/fingerprints.json`, 'utf8'));

test('the same level and actions give the same world, twice', () => {
  for (const lv of G.levels.filter((l) => l.mechanic === 'grid')) {
    const a = replay(lv, lv.solution); const b = replay(lv, lv.solution);
    assert.equal(fingerprint(gridBytes(a)), fingerprint(gridBytes(b)), lv.id);
    assert.equal(a.tick, b.tick, lv.id);
  }
});

test('the fluids replay to the recorded fingerprints', () => {
  for (const lv of G.levels.filter((l) => l.mechanic === 'grid')) {
    const st = replay(lv, lv.solution);
    assert.equal(`${fingerprint(gridBytes(st))}@${st.tick}`, golden[lv.id], `${lv.id} changed: run npm run fingerprints if that was meant`);
  }
});

test('water and lava make stone, and the stone count is reproducible tick by tick', () => {
  const lv = G.level['pins-2'];
  const prints = [];
  for (let run = 0; run < 2; run++) {
    const st = createGrid(lv);
    act(st, { t: 'pin', id: 'b' });
    const seq = [];
    for (let k = 0; k < 300; k++) { step(st); if (k % 30 === 0) seq.push(fingerprint(gridBytes(st))); }
    assert.ok(st.mat.includes(7), 'stone appeared');
    prints.push(seq.join(','));
  }
  assert.equal(prints[0], prints[1]);
});

test('the seeded generator replays', () => {
  const a = makeRng('pino'); const b = makeRng('pino');
  for (let i = 0; i < 100; i++) assert.equal(rand(a), rand(b));
  assert.deepEqual(shuffled(makeRng('x'), [1, 2, 3, 4, 5]), shuffled(makeRng('x'), [1, 2, 3, 4, 5]));
});

test('no Math.random in the engine', () => {
  for (const f of ['kinds/grid.js', 'kinds/doors.js', 'kinds/merge.js', 'kinds/quiz.js', 'patterns.js', 'app.js', 'rng.js']) {
    assert.ok(!/Math\.random/.test(readFileSync(`${root}src/engine/${f}`, 'utf8')), f);
  }
});
