// The doors, merge and quiz mechanics on screen: plain buttons, so they work with a finger, a
// mouse, a keyboard and a screen reader alike. Each mount returns the same controller as the grid
// view: perform(action), target(action), setInput, reset, destroy.

import { createDoors, actDoors, statementOf } from '../kinds/doors.js';
import { createMerge, actMerge, mergeOf } from '../kinds/merge.js';
import { createQuiz, actQuiz } from '../kinds/quiz.js';
import { h, art } from './dom.js';
import { play } from './sound.js';

function signText(t, sign, n) {
  const [k, v] = statementOf(sign);
  if (k === 'one_of') return t('doors.sign.one_of', { list: v.join(', ') });
  return t(`doors.sign.${k}`, { k: v, n });
}

export function mountDoors(box, ctx) {
  const { level, t } = ctx;
  let st = createDoors(level);
  let input = !ctx.scripted; let dead = false;
  const root = h('div.pz.pz-doors');
  box.append(root);
  let buttons = [];
  function render() {
    root.replaceChildren();
    const round = st.rounds[Math.min(st.r, st.rounds.length - 1)];
    root.append(h('div.pz-goal', { text: t(`kind.doors.goal`) }));
    root.append(h('div.pz-meter', { text: t('ui.round', { n: Math.min(st.r + 1, st.rounds.length), of: st.rounds.length }) }));
    root.append(h('div.rule-card', {}, h('b', { text: t('doors.rule_title') }), ' ', t(`doors.rule.${round.rule}`)));
    const row = h('div.doors-row', { style: { '--n': round.doors.length } });
    buttons = round.doors.map((d, i) => {
      const b = h('button.door', { type: 'button', 'aria-label': `${t('ui.door', { n: i + 1 })}: ${signText(t, d.sign, i + 1)}`, onclick: () => input && perform({ t: 'open', door: i + 1 }) },
        h('span.door-num', { text: String(i + 1) }),
        h('span.door-panel'),
        h('span.door-knob'),
        h('span.door-sign', { text: signText(t, d.sign, i + 1) }));
      row.append(b); return b;
    });
    root.append(row);
    root.append(h('div.hero-stand', {}, art('hero', 'hero f-worried')));
  }
  function perform(a) {
    if (st.status !== 'playing') return false;
    const round = st.rounds[st.r];
    const door = buttons[a.door - 1];
    actDoors(st, a);
    play('door');
    door.classList.add('open');
    const behind = h('span.behind'); behind.append(art(st.status === 'lost' ? `danger-${round.doors[a.door - 1].danger}` : 'danger-exit'));
    door.append(behind);
    input = false;
    const ok = st.status !== 'lost';
    setTimeout(() => {
      if (dead) return;
      if (st.status === 'won') { play('win'); ctx.onEnd('won', 'goal'); } else if (!ok) { play('fail'); ctx.shake?.(); ctx.onEnd('lost', 'door'); } else { play('ding'); render(); input = !ctx.scripted; }
    }, ok ? 900 : 1200);
    return true;
  }
  render();
  return {
    perform, setInput(v) { input = v; }, target: (a) => buttons[(a.door || 1) - 1],
    reset() { st = createDoors(level); input = !ctx.scripted; render(); },
    destroy() { dead = true; root.remove(); }, get state() { return st; },
  };
}

export function mountMerge(box, ctx) {
  const { level, t, G } = ctx;
  let st = createMerge(level, G.recipes);
  let input = !ctx.scripted; let dead = false; let sel = -1; let tiles = []; let drag = null;
  const root = h('div.pz.pz-merge');
  box.append(root);
  const threat = h('div.threat');
  function render() {
    root.replaceChildren();
    root.append(h('div.pz-goal', { text: t('kind.merge.goal') }));
    const target = h('div.merge-target'); target.append(art(`item-${st.target}`, 'item'), h('span', { text: t('ui.make', { item: t(`item.${st.target}`) }) }));
    root.append(target);
    threat.textContent = t(`merge.threat.${level.threat}`, { n: st.movesLeft });
    threat.style.setProperty('--left', st.movesLeft / level.moves);
    root.append(threat);
    const grid = h('div.merge-grid');
    tiles = st.board.map((it, i) => {
      const b = h('button.tile', { type: 'button', disabled: !it, 'aria-label': it ? t(`item.${it}`) : t('ui.empty'), 'aria-pressed': String(sel === i), 'data-i': i,
        onclick: () => { if (!input || !it) return; if (sel < 0) { sel = i; play('click'); render(); } else if (sel === i) { sel = -1; render(); } else perform({ t: 'merge', a: sel, b: i }); } });
      if (it) { b.append(art(`item-${it}`, 'item'), h('span.tile-name', { text: t(`item.${it}`) })); if (sel >= 0 && sel !== i && st.board[sel] && mergeOf(st.book, st.board[sel], it) && ctx.settings.f.hints) b.classList.add('can'); }
      if (sel === i) b.classList.add('sel');
      // Dragging one onto another (mouse or finger).
      b.addEventListener('pointerdown', (ev) => { if (!input || !it) return; drag = { i, x: ev.clientX, y: ev.clientY, moved: false }; });
      grid.append(b); return b;
    });
    root.append(grid);
    root.append(h('p.small', { text: t('ui.merge_how') }));
  }
  const onMove = (ev) => { if (drag && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 12) drag.moved = true; };
  const onUp = (ev) => {
    if (!drag) return; const d = drag; drag = null;
    if (!d.moved) return;
    const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.tile');
    const j = el ? Number(el.dataset.i) : -1;
    if (j >= 0 && j !== d.i) { sel = -1; perform({ t: 'merge', a: d.i, b: j }); }
  };
  document.addEventListener('pointermove', onMove); document.addEventListener('pointerup', onUp);
  function perform(a) {
    if (st.status !== 'playing') return false;
    const ok = actMerge(st, a);
    sel = -1;
    if (!ok) { play('wrong'); tiles[a.b]?.classList.add('shake'); setTimeout(() => !dead && render(), 350); return false; }
    play('merge');
    render();
    tiles[a.b]?.classList.add('made');
    if (st.status !== 'playing') {
      input = false;
      setTimeout(() => { if (dead) return; if (st.status === 'won') play('win'); else { play('fail'); ctx.shake?.(); } ctx.onEnd(st.status, st.status === 'won' ? 'goal' : 'merge'); }, 900);
    }
    return true;
  }
  render();
  return {
    perform, setInput(v) { input = v; },
    target: (a) => tiles[a.b ?? 0],
    /** For scripts: merge by item names. */
    pair(a, b) { const i = st.board.indexOf(a); const j = st.board.findIndex((x, k) => x === b && k !== i); return i >= 0 && j >= 0 ? { t: 'merge', a: i, b: j } : null; },
    reset() { st = createMerge(level, G.recipes); sel = -1; input = !ctx.scripted; render(); },
    destroy() { dead = true; document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerup', onUp); root.remove(); },
    get state() { return st; },
  };
}

export function mountQuiz(box, ctx) {
  const { level, t } = ctx;
  let st = createQuiz(level);
  let input = !ctx.scripted; let dead = false; let buttons = [];
  const root = h('div.pz.pz-quiz');
  box.append(root);
  function render(reveal = -1) {
    root.replaceChildren();
    const q = st.questions[Math.min(st.q, st.questions.length - 1)];
    root.append(h('div.pz-meter', { text: t('ui.question', { n: Math.min(st.q + 1, st.questions.length), of: st.questions.length }) }));
    const card = h('div.quiz-card');
    if (q.picture) card.append(art(`item-${q.picture}`, 'item quiz-pic'));
    card.append(h('p.quiz-q', { text: t(`quiz.${q.id}.q`) }));
    root.append(card);
    const list = h('div.quiz-answers');
    buttons = q.answers.map((a, i) => {
      const b = h('button.answer', { type: 'button', onclick: () => input && perform({ t: 'answer', i }) });
      if (a.icon) b.append(art(`item-${a.icon}`, 'item'));
      b.append(h('span.answer-text', { text: t(`quiz.${q.id}.a${i + 1}`) }));
      if (ctx.adMode) b.append(h('span.iq', { text: `IQ ${a.iq}` }));
      if (reveal >= 0) b.classList.add(a.right ? 'right' : i === reveal ? 'wrong' : 'dim');
      list.append(b); return b;
    });
    root.append(list);
    if (reveal >= 0) root.append(h('p.quiz-why', { text: t(`quiz.${q.id}.why`) }));
  }
  function perform(a) {
    if (st.status !== 'playing') return false;
    const q = st.questions[st.q];
    actQuiz(st, a);
    input = false;
    const right = q.answers[a.i].right;
    play(right ? 'ding' : 'wrong');
    render(a.i);
    setTimeout(() => {
      if (dead) return;
      if (st.status === 'won') { play('win'); ctx.onEnd('won', 'goal'); } else if (st.status === 'lost') { play('fail'); ctx.onEnd('lost', 'quiz'); } else { input = !ctx.scripted; render(); }
    }, right ? 1700 : 2600);
    return true;
  }
  render();
  return {
    perform, setInput(v) { input = v; }, target: (a) => buttons[a.i],
    reset() { st = createQuiz(level); input = !ctx.scripted; render(); },
    destroy() { dead = true; root.remove(); }, get state() { return st; },
  };
}
