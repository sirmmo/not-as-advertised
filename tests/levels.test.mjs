// Every ad level can be won, its recorded solution wins, the ad's scripted failure does not, and
// the level is a puzzle: some moves lose. Grid levels with pins or slots are also solved by brute
// force, and the recorded solution must be one of the solver's wins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game } from './load.mjs';
import { createGrid, replay, solve } from '../src/engine/kinds/grid.js';
import { solveRound, createDoors, actDoors } from '../src/engine/kinds/doors.js';
import { solveMerge, replayMerge } from '../src/engine/kinds/merge.js';
import { createQuiz, actQuiz } from '../src/engine/kinds/quiz.js';

const G = await game();
const key = (acts) => acts.map((a) => (typeof a === 'string' ? a : a.t === 'slot' ? `+${a.i}` : a.t)).join(' ');

for (const lv of G.levels.filter((l) => l.mechanic === 'grid')) {
  test(`${lv.id}: the recorded solution wins`, () => {
    const st0 = createGrid(lv);
    assert.equal(st0.status, 'playing', 'the level starts in play');
    const st = replay(lv, lv.solution);
    assert.equal(st.status, 'won', `${st.status} (${st.reason})`);
  });
  test(`${lv.id}: the ad's failure does not win, and wrong moves lose`, () => {
    const f = replay(lv, lv.fail || []);
    assert.notEqual(f.status, 'won', 'the scripted failure must not win');
    const st0 = createGrid(lv);
    if (st0.pins.length || st0.slots.length) {
      const r = solve(lv);
      assert.ok(r.wins.length >= 1, 'the solver finds a way');
      assert.ok(r.losses >= 1, 'some ways lose: it is a puzzle');
      const wins = new Set(r.wins.map(key));
      const sol = st0.pins.length ? lv.solution : lv.solution.filter((a) => a.t === 'slot').sort((a, b) => a.i - b.i);
      assert.ok(wins.has(key(sol)), `the solution ${key(sol)} is among the solver's wins (${[...wins].join(' | ')})`);
    } else {
      assert.equal(replay(lv, []).status, 'lost', 'doing nothing loses');
    }
  });
}

for (const lv of G.levels.filter((l) => l.mechanic === 'doors')) {
  test(`${lv.id}: every round has exactly one safe door, the answer`, () => {
    for (const r of lv.round) assert.deepEqual(solveRound(r), [r.answer]);
    const st = createDoors(lv);
    for (const r of lv.round) actDoors(st, { t: 'open', door: r.answer });
    assert.equal(st.status, 'won');
    const bad = createDoors(lv); actDoors(bad, { t: 'open', door: lv.fail[0] });
    assert.equal(bad.status, 'lost', "the ad's door is wrong");
  });
}

for (const lv of G.levels.filter((l) => l.mechanic === 'merge')) {
  test(`${lv.id}: the solution makes the target, and some first merges lose`, () => {
    assert.equal(replayMerge(lv, G.recipes, lv.solution).status, 'won');
    const s = solveMerge(lv, G.recipes);
    assert.ok(s.path, 'the solver finds a way');
    assert.equal(s.path.length, lv.solution.length, 'the solution is as short as the shortest');
    assert.ok(s.losing >= 1, 'some first merges lose');
    assert.notEqual(replayMerge(lv, G.recipes, lv.fail).status, 'won');
  });
}

for (const lv of G.levels.filter((l) => l.mechanic === 'quiz')) {
  test(`${lv.id}: one right answer per question; the right answers win`, () => {
    const st = createQuiz(lv);
    for (const q of lv.question) {
      assert.equal(q.answers.filter((a) => a.right).length, 1, q.id);
      actQuiz(st, { t: 'answer', i: q.answers.findIndex((a) => a.right) });
    }
    assert.equal(st.status, 'won');
    const bad = createQuiz(lv); actQuiz(bad, { t: 'answer', i: lv.fail[0] });
    assert.equal(bad.status, 'lost');
  });
}

test('every chapter has 4 to 7 ad levels, and every ad kind has several levels', () => {
  for (const c of G.chapters) assert.ok(c.levels.length >= 4 && c.levels.length <= 7, c.id);
  for (const k of Object.keys(G.kinds)) assert.ok(G.levels.filter((l) => l.kind === k).length >= 4, k);
});
