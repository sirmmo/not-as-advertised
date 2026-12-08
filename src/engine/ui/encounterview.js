// A dark-pattern encounter on screen: a pop-up in the fake app's own garish style. It resolves when
// the player sees through the trick. Falling for it costs nothing: the hero says what just
// happened, and the pop-up comes back. Texts: enc.<id>.* for this encounter, enc_type.<type>.* for
// what every encounter of a type shares, trap.<note> for what falling for it did.

import { createEncounter, actEncounter, tickEncounter, menuNode, escapePath } from '../patterns.js';
import { h, art, euros } from './dom.js';
import { play } from './sound.js';

export function runEncounter(layer, def, ctx) {
  const { t, settings } = ctx;
  const f = settings.f;
  const timerScale = f.patient_timers ? 1.5 : 1;
  const st = createEncounter(def, { timerScale });
  const T0 = def.type;
  const E = (k, v) => (t.has(`enc.${def.id}.${k}`) ? t(`enc.${def.id}.${k}`, v) : t(`enc_type.${def.type}.${k}`, v));
  ctx.unlock?.(def.unlock);
  return new Promise((resolve) => {
    const wrap = h('div.enc-layer', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t(`enc.${def.id}.title`) });
    layer.append(wrap);
    let timer = 0; let note = ''; let busy = false; let first = true; let fails = 0;
    const done = () => { clearInterval(timer); play('escape'); ctx.onEscape?.(def, st); wrap.classList.add('leaving'); setTimeout(() => { wrap.remove(); resolve(st); }, 260); };
    const send = async (a) => {
      if (busy) return;
      const r = actEncounter(st, a);
      if (!r) return;
      if (r.escaped) { ctx.onAction?.(def, a, st); done(); return; }
      if (r.trapped) { fails++; play('trap'); ctx.onTrap?.(def, r.note, st); note = r.note; ctx.say?.(`trap.${r.note}`); ctx.shake?.(); }
      if (r.ad) {
        busy = true; wrap.hidden = true;
        await ctx.playAd(def);
        wrap.hidden = false; busy = false;
        const r2 = actEncounter(st, { t: 'ad_done' });
        if (r2?.trapped) { note = r2.note; ctx.say?.(`trap.${r2.note}`); }
      }
      if (r.fineprint || a.t === 'odds') ctx.onFinePrint?.();
      ctx.onAction?.(def, a, st);
      render();
    };
    const big = (label, a, cls = '') => h(`button.enc-btn.big${cls}`, { type: 'button', onclick: () => send(a) }, label);
    const small = (label, a, cls = '') => h(`button.enc-btn.small${cls}`, { type: 'button', onclick: () => send(a) }, label);

    function render() {
      wrap.replaceChildren();
      const card = h(`div.enc.enc-${def.type}${first ? '.first' : ''}`);
      first = false;
      card.append(h('h3.enc-title', { text: t(`enc.${def.id}.title`) }));
      if (t.has(`enc.${def.id}.body`)) card.append(h('p.enc-body', { text: E('body', { stock: st.stock, viewers: st.viewers }) }));
      const T = st.type;
      if (T === 'fake_close') {
        card.classList.add('offer');
        card.append(h('div.offer-burst', { text: E('burst') }));
        card.append(big(E('cta'), { t: 'close', i: def.closes.findIndex((c) => !c.real) }, '.buy'));
        def.closes.forEach((c, i) => {
          const b = h(`button.x-btn.x-${c.size}.at-${c.pos}${c.real && fails >= 2 ? '.nudge' : ''}`, { type: 'button', 'aria-label': c.label ? t(`enc_btn.${c.label}`) : t('ui.close_x'), onclick: () => send({ t: 'close', i }) }, c.label ? t(`enc_btn.${c.label}`) : '×');
          card.append(b);
        });
        if (f.big_close) card.append(h('button.enc-btn.alt-close', { type: 'button', onclick: () => send({ t: 'alt_close' }) }, t('ui.alt_close')));
      } else if (T === 'confirmshame') {
        card.classList.add('shame');
        def.options.forEach((o, i) => card.append((o.leave ? small : big)(E(`opt.${o.id}`), { t: 'choose', i }, o.leave ? '.shamed' : '')));
      } else if (T === 'countdown') {
        const s = Math.max(0, Math.ceil(st.left / 1000));
        card.append(h('div.countdown', { 'aria-live': 'off', text: `00:${String(s).padStart(2, '0')}` }));
        if (st.resets) card.append(h('div.extended', { text: E('extended') }));
        card.append(big(E('cta'), { t: 'buy' }, '.buy'));
        if (st.resets || f.hints) card.append(h('button.enc-btn.callout', { type: 'button', disabled: !st.resets, onclick: () => send({ t: 'call_out' }) }, st.resets ? E('call_out') : E('watch_it')));
      } else if (T === 'menu') {
        const node = menuNode(def, st.at);
        card.append(h('div.crumbs', { text: st.path.slice(1).map((id) => t(`menu.${id}`)).join(' › ') || t('menu.root') }));
        const list = h('div.menu-list');
        for (const c of node.children || []) list.append(h('button.menu-item', { type: 'button', onclick: () => send({ t: 'open', id: c.id }) }, t(`menu.${c.id}`), h('span', { text: c.children ? '›' : '' })));
        card.append(list);
        if (st.path.length > 1) card.append(small(t('ui.back'), { t: 'back' }));
      } else if (T === 'currency') {
        card.append(h('div.bundles', {}, ...def.bundles.map(([n, c]) => h('div.bundle', {}, art('item-gem', 'item'), h('b', { text: String(n) }), h('span', { text: euros(c, t.lang) })))));
        card.append(h('p.enc-q', { text: E('question', { n: def.price }) }));
        st.answers.forEach((a, i) => {
          const label = a.kind === 'gems' ? t('cur_ans.gems', { n: a.value }) : a.kind === 'proportional' ? t('cur_ans.prop', { eur: euros(a.cents, t.lang) }) : t('cur_ans.true', { eur: euros(a.cents, t.lang), left: a.left });
          card.append(h('button.enc-btn.answer', { type: 'button', onclick: () => send({ t: 'answer', i }) }, label));
        });
      } else if (T === 'ad_loop') {
        card.append(big(E('watch'), { t: 'watch' }, '.buy'));
        if (st.loops) card.append(h('p.enc-note', { text: t('ui.ad_again', { n: st.loops }) }));
        card.append(h('button.enc-btn.faint', { type: 'button', onclick: () => send({ t: 'skip' }) }, E('skip')));
      } else if (T === 'nag') {
        card.append(h('div.stars', { text: '★★★★★' }));
        card.append(big(E('rate'), { t: 'rate' }, '.buy'));
        card.append(small(E('later'), { t: 'later' }));
        if (st.asks > 1 || f.hints) card.append(h('p.fine', {}, h('button.linkish', { type: 'button', onclick: () => send({ t: 'never' }) }, E('never'))));
        if (st.asks > 1) card.append(h('p.enc-note', { text: t('ui.asked_times', { n: st.asks }) }));
      } else if (T === 'energy') {
        card.append(h('div.energy-bar', {}, h('span', { style: { width: '0%' } })));
        card.append(h('div.countdown.small', { text: '03:59:59' }));
        card.append(big(E('pay'), { t: 'pay' }, '.buy'));
        card.append(big(E('ad'), { t: 'ad' }, '.alt'));
        card.append(small(E('walk'), { t: 'walk' }));
      } else if (T === 'preselect' || T === 'trick_wording') {
        const list = h('div.toggles');
        def.toggles.forEach((x, i) => {
          const id = `tg-${def.id}-${i}`;
          list.append(h('label.tog', { for: id }, h('input', { type: 'checkbox', id, checked: st.on[i], onchange: () => send({ t: 'toggle', i }) }), h('span', { text: E(`tog.${x.id}`) })));
        });
        card.append(list);
        card.append(big(E('continue'), { t: 'continue' }, '.buy'));
      } else if (T === 'scarcity') {
        card.append(h('div.stock', {}, h('b', { text: E('stock', { n: st.stock }) }), h('span', { text: E('viewers', { n: st.viewers + Math.floor(st.t / 900) % 7 }) })));
        card.append(big(E('buy'), { t: 'buy' }, '.buy'));
        card.append(small(E('leave'), { t: 'leave' }));
        if (st.seen) card.append(h('p.enc-note', { text: E('noticed', { n: st.stock }) }));
      } else if (T === 'gacha') {
        card.append(h('div.chest', {}, art('item-gem', 'item big-gem')));
        card.append(big(E('spin'), { t: 'spin' }, '.buy'));
        if (st.seen) card.append(h('table.odds', {}, ...def.odds.map(([k, v]) => h('tr', {}, h('td', { text: t(`rarity.${k}`) }), h('td', { text: v })))));
        card.append(h('p.fine', {}, h('button.linkish', { type: 'button', onclick: () => send({ t: 'odds' }) }, E('odds'))));
        card.append(small(E('decline'), { t: 'decline' }));
      } else if (T === 'ldw') {
        card.append(h('div.slot-win', {}, h('div.reels', { text: '7 ★ 7' }), h('div.mega', { text: E('mega', { n: def.won }) })));
        card.append(h('p.enc-q', { text: E('question', { bet: def.bet, won: def.won }) }));
        card.append(big(E('yes'), { t: 'answer', won: true }, '.buy'));
        card.append(big(E('no'), { t: 'answer', won: false }, '.alt'));
      } else if (T === 'hidden_cost') {
        const lines = [{ id: 'base', cents: def.base }, ...def.fees].slice(0, st.lines);
        const tbl = h('table.bill');
        for (const l of lines) tbl.append(h('tr', {}, h('td', { text: E(`fee.${l.id}`) }), h('td', { text: euros(l.cents, t.lang) })));
        tbl.append(h('tr.total', {}, h('td', { text: t('ui.total') }), h('td', { text: euros(lines.reduce((a, l) => a + l.cents, 0), t.lang) })));
        card.append(tbl);
        card.append(big(E('pay'), { t: 'pay' }, '.buy'));
        card.append(small(E('cancel'), { t: 'cancel' }));
      } else if (T === 'subscription') {
        card.append(h('div.trial', { text: E('trial') }));
        card.append(big(E('start'), { t: 'start' }, '.buy'));
        card.append(h('p.fine', {}, h('button.linkish', { type: 'button', onclick: () => send({ t: 'fineprint' }) }, E('fineprint_link'))));
        if (st.seen) card.append(h('p.fineprint', { text: E('fineprint') }));
        card.append(small(E('decline'), { t: 'decline' }));
      }
      if (note && t.has(`trap.${note}`)) card.append(h('p.trap-note', { role: 'status', text: t(`trap.${note}`) }));
      // Hints on: help from the start. Hints off: it comes anyway once the player is stuck, so no
      // pop-up is ever a dead end (a tiny real X nobody found once was).
      if (f.hints || fails >= 2) card.append(h('p.hint-note', { text: t(`hint.${T}`) }));
      if (ctx.showMe && (f.hints || fails >= 3) && !showing) card.append(h('button.enc-btn.showme', { type: 'button', onclick: () => showMe() }, t('ui.show_me')));
      wrap.append(card);
      card.querySelector('button')?.focus?.({ preventScroll: true });
    }
    let showing = false;
    async function showMe() {
      if (showing) return;
      showing = true; render();
      // Toggles: switch exactly the ones that are wrong now (the player may have touched some).
      const path = (T0 === 'preselect' || T0 === 'trick_wording')
        ? [...def.toggles.map((x, i) => ((T0 === 'preselect' ? x.bad && st.on[i] : st.on[i] === x.consents_when) ? { t: 'toggle', i } : null)).filter(Boolean), { t: 'continue' }]
        : escapePath(def);
      for (const a of path) {
        if (a.t === 'wait') { while (st.resets === 0 && st.status === 'open') await new Promise((r) => setTimeout(r, 200)); continue; }
        await new Promise((r) => setTimeout(r, 500));
        send(a);
      }
    }
    timer = setInterval(() => {
      const ev = tickEncounter(st, 250);
      if (ev === 'reset') { play('cash'); render(); } else if (ev) render();
      else if (st.type === 'countdown' || st.type === 'scarcity') { const el = wrap.querySelector('.countdown'); if (el) el.textContent = `00:${String(Math.max(0, Math.ceil(st.left / 1000))).padStart(2, '0')}`; }
    }, 250);
    render();
  });
}
