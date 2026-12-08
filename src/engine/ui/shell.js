// The game's shell: screens, the chapter flow (ad → levels → install → store → download → app, and
// the finale's reveal → build → credits), the hero's commentary, the bestiary, the settings, the
// honest mode, progress kept in this browser, achievements. Everything it shows comes from the
// game folder (G) and its texts: no content is written here.

import { h, $, art, installArt, wait, euros } from './dom.js';
import { play, jingle, setSound, unlockAudio } from './sound.js';
import { mountGrid } from './gridview.js';
import { mountDoors, mountMerge, mountQuiz } from './logicviews.js';
import { runEncounter } from './encounterview.js';
import { makeT } from '../i18n.js';
import { makeRng, pick, shuffled, randInt } from '../rng.js';
import { loadSettings, saveSettings, applyPreset, toggle } from '../settings.js';
import { createApp, beatOf, actApp, bigNumber } from '../app.js';
import { trackAchievements } from './achievements.js';

const SAVE = 'naa.save.v1';
const SETTINGS = 'naa.settings.v1';
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

export function startShell(G, root) {
  installArt(G.art);
  const app = { G, settings: loadSettings(G.settings, SETTINGS, reduced()), save: loadSave(), rng: makeRng(G.game.seed), view: null };
  const langOf = () => app.settings.lang || ((navigator.language || '').toLowerCase().startsWith('it') ? 'it' : G.game.default_language);
  const setLang = () => { app.t = makeT(G.i18n, langOf(), G.game.default_language); document.documentElement.lang = app.t.lang; };
  setLang();
  const t = (k, v) => app.t(k, v);
  const ach = trackAchievements(() => window.openachievements);
  window.achText = (v) => (app.t.has(`ach.${v.id}.title`) ? { title: t(`ach.${v.id}.title`), description: t(`ach.${v.id}.desc`) } : null);

  // ---- Frame ------------------------------------------------------------------------------------
  const phone = h('div.phone#phone');
  const screen = h('div.screen#screen');
  const layer = h('div.layer#layer');
  const strip = h('div.note-strip', { 'aria-live': 'polite' });
  const side = h('div.side-notes', { 'aria-live': 'polite' });
  const bubble = h('div.bubble-wrap', { hidden: true });
  phone.append(screen, layer, bubble, strip);
  root.append(phone);
  document.body.append(side);
  function applyFlags() {
    const f = app.settings.f;
    document.body.classList.toggle('reduced', !!f.reduced_motion);
    document.body.classList.toggle('large-text', !!f.large_text);
    document.body.classList.toggle('cb', !!f.colorblind);
    setSound(f.sound, f.music);
  }
  applyFlags();
  document.addEventListener('pointerdown', unlockAudio, { once: false });
  document.addEventListener('keydown', unlockAudio);

  function shake() { if (!app.settings.f.shake || app.settings.f.reduced_motion) return; phone.classList.remove('shake'); void phone.offsetWidth; phone.classList.add('shake'); }
  // ---- Notifications (new bestiary entries, achievements) -------------------------------------------
  // They never cover a control or the hero's bubble. With room beside the phone (a desktop), they
  // stack at the page's top right, outside the frame. Otherwise one at a time, in a thin strip at
  // the very top of the phone, shown only while nothing interactive is under the strip (else it
  // waits); bestiary entries waiting together merge into one note. Only their own "Read" link takes taps.
  const notes = { queue: [], busy: false };
  function notify(item) {
    const waiting = item.kind === 'best' && notes.queue.find((x) => x.kind === 'best');
    if (waiting) waiting.ids.push(...item.ids); else notes.queue.push(item);
    pump();
  }
  const roomBeside = () => { const r = phone.getBoundingClientRect(); return innerWidth - r.right >= 300; };
  function noteEl(item) {
    const best = item.kind === 'best';
    const text = best ? (item.ids.length > 1 ? t('ui.new_entries', { n: item.ids.length }) : t('ui.new_entry', { name: t(`best.${item.ids[0]}.name`) })) : `${t('ui.achievement')}: ${t(`ach.${item.id}.title`)}`;
    const el = h('div.note', {}, art(best ? 'item-phone' : 'item-coin', 'note-icon'), h('span', { text }));
    if (best) el.append(h('button.linkish.note-read', { type: 'button', onclick: () => { el.remove(); openEntry(item.ids[item.ids.length - 1], true); } }, t('ui.read')));
    return el;
  }
  /** Is anything a player can use (or the hero's bubble) under this rectangle? */
  function blocked(r) {
    const hit = (e) => { const b = e.getBoundingClientRect(); return b.width && b.height && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top; };
    const els = [...document.querySelectorAll('button, a, input, select, .bubble-wrap:not([hidden]), .pz-over, .cur-bar')].filter((e) => !strip.contains(e) && !side.contains(e) && e.offsetParent !== null);
    return els.some(hit);
  }
  function pump() {
    if (!notes.queue.length) return;
    if (roomBeside()) {
      while (notes.queue.length) {
        const el = noteEl(notes.queue.shift());
        side.append(el);
        while (side.children.length > 3) side.firstChild.remove();
        setTimeout(() => el.classList.add('out'), 3800); setTimeout(() => el.remove(), 4200);
      }
      return;
    }
    if (notes.busy) return;
    const pr = phone.getBoundingClientRect();
    if (blocked({ left: pr.left, right: pr.right, top: pr.top, bottom: pr.top + 34 })) { setTimeout(pump, 400); return; }
    notes.busy = true;
    const el = noteEl(notes.queue.shift());
    strip.replaceChildren(el);
    const area = () => { const r = phone.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.top + 34 }; };
    // If something to use slides under it (a new screen, a pop-up), it goes at once.
    const watch = setInterval(() => { if (blocked(area())) done(); }, 100);
    const timer = setTimeout(() => el.classList.add('out'), 2200);
    const end = setTimeout(() => done(), 2500);
    function done() { clearInterval(watch); clearTimeout(timer); clearTimeout(end); el.remove(); notes.busy = false; setTimeout(pump, 300); }
    notes.clear = done;
  }
  addEventListener('resize', pump);
  // Achievements: the library's own toasts are off (index.html); its unlocks come here.
  let achHooked = false;
  function hookAchievements() {
    const oa = window.openachievements;
    if (achHooked || !oa?.on) return;
    achHooked = true;
    oa.on('unlock', (v) => { if (v?.id) notify({ kind: 'ach', id: v.id }); });
  }
  hookAchievements();

  // ---- The hero's commentary ----------------------------------------------------------------------
  let bubbleTimer = 0;
  function line(key, vars) {
    if (!app.t.has(key)) return '';
    const v = t(key, vars);
    return Array.isArray(v) ? pick(app.rng, v) : v;
  }
  /** The hero (or a mascot) says something. tap: wait for a tap (returns a promise). */
  function say(key, opts = {}) {
    const essential = opts.essential;
    if (!essential && !app.settings.f.commentary) return Promise.resolve();
    const text = opts.text || line(key, opts.vars);
    if (!text) return Promise.resolve();
    clearTimeout(bubbleTimer);
    bubble.replaceChildren();
    const who = opts.who || 'hero';
    const face = h('div.bubble-face'); face.append(art(who === 'hero' ? 'hero' : who, `${who === 'hero' ? `hero f-${opts.face || 'fed'}` : 'mascot'}`));
    const b = h(`div.bubble.${who === 'hero' ? 'from-hero' : 'from-mascot'}`, { role: 'status' }, h('p', { text }));
    bubble.append(face, b);
    bubble.hidden = false;
    if (!opts.tap) { bubbleTimer = setTimeout(() => { bubble.hidden = true; }, Math.max(2600, text.length * 60)); return Promise.resolve(); }
    return new Promise((res) => {
      const next = h('button.btn.next', { type: 'button', text: t('ui.next') });
      const go = () => { bubble.hidden = true; document.removeEventListener('keydown', key2); res(); };
      const key2 = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
      next.onclick = go; b.append(next); next.focus({ preventScroll: true });
      document.addEventListener('keydown', key2);
    });
  }
  const quiet = () => { clearTimeout(bubbleTimer); bubble.hidden = true; };

  // ---- Bestiary and achievements ----------------------------------------------------------------
  function unlock(ids) {
    for (const id of [].concat(ids || [])) {
      if (!G.entry[id] || app.save.bestiary.includes(id)) continue;
      app.save.bestiary.push(id); persist();
      if (app.settings.f.bestiary) notify({ kind: 'best', ids: [id] });
      play('ding');
    }
    const n = app.save.bestiary.length;
    report({ set: { bestiary: n } });
    if (n >= 10) report({ unlock: 'FIELD_GUIDE' });
    if (n >= G.bestiary.length) report({ unlock: 'NATURALIST' });
  }
  function report(r) {
    hookAchievements();
    if (r.unlock) ach.unlock(r.unlock);
    for (const [k, v] of Object.entries(r.add || {})) ach.add(k, v);
    for (const [k, v] of Object.entries(r.set || {})) ach.set(k, v);
  }

  // ---- Save -----------------------------------------------------------------------------------------
  function loadSave() {
    const fresh = { v: 1, chapter: 0, done: [], won: [], bestiary: [], honest: false, best: 0, kinds: [] };
    try { const s = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (s && s.v === 1) return { ...fresh, ...s }; } catch { /* */ }
    return fresh;
  }
  function persist() { try { localStorage.setItem(SAVE, JSON.stringify(app.save)); } catch { /* */ } }

  // ---- Screens ------------------------------------------------------------------------------------
  function show(cls, ...kids) {
    app.view?.destroy?.(); app.view = null;
    if (notes.busy) notes.clear?.();
    layer.replaceChildren(); quiet(); jingle(false);
    screen.replaceChildren();
    const s = h('div.scr', { class: cls }, ...kids);
    screen.append(s); screen.scrollTop = 0;
    return s;
  }
  const back = (fn = title) => h('button.btn.ghost.back', { type: 'button', onclick: fn, text: t('ui.back') });

  function title() {
    const s = show('title');
    const logo = h('div.logo', {}, h('span.l1', { text: t('ui.title_1') }), h('span.l2', { text: t('ui.title_2') }));
    const heroBox = h('div.title-hero'); heroBox.append(h('div.title-spot', {}, h('span.spot-pill', { text: 'AD' }), h('span', { text: t('kind.pins.headline') })), art('hero', 'hero f-fed'));
    const started = app.save.chapter > 0 || app.save.won.length > 0;
    const menu = h('div.menu');
    menu.append(h('button.btn.primary.big', { type: 'button', text: t(started ? 'ui.continue' : 'ui.play'), onclick: () => runChapter(Math.min(app.save.chapter, G.chapters.length - 1)) }));
    if (started) menu.append(h('button.btn', { type: 'button', text: t('ui.chapters'), onclick: chapters }));
    menu.append(h('button.btn', { type: 'button', text: app.save.honest ? t('ui.honest') : `${t('ui.honest')} 🔒`, disabled: !app.save.honest && app.settings.preset !== 'honest', onclick: honest }));
    const row = h('div.row');
    if (app.settings.f.bestiary) row.append(h('button.btn', { type: 'button', text: t('ui.bestiary'), onclick: () => bestiary() }));
    row.append(h('button.btn', { type: 'button', text: t('ui.settings'), onclick: settingsScreen }));
    menu.append(row);
    const row2 = h('div.row');
    row2.append(h('button.btn.ghost', { type: 'button', text: t('ui.achievements'), onclick: () => window.openachievements?.showList?.() ?? window.openachievements?.toggleList?.() }));
    row2.append(h('button.btn.ghost', { type: 'button', text: t('ui.lang'), onclick: () => { app.settings = { ...app.settings, lang: app.t.lang === 'it' ? 'en' : 'it' }; saveSettings(app.settings, SETTINGS); setLang(); title(); } }));
    row2.append(h('button.btn.ghost', { type: 'button', text: t('ui.credits'), onclick: credits }));
    menu.append(row2, h('div.install-slot', { 'data-button': 'btn ghost' }));
    s.append(logo, h('p.tagline', { text: t('ui.tagline') }), heroBox, menu, h('p.promise', { text: t('ui.promise') }));
    window.renderInstall?.();
  }

  function chapters() {
    const s = show('chapters', h('header.bar', {}, back(), h('h2', { text: t('ui.chapters') })));
    const list = h('div.list');
    G.chapters.forEach((c, i) => {
      const open = i <= app.save.chapter;
      const b = h('button.chapter-card', { type: 'button', disabled: !open, onclick: () => runChapter(i) });
      b.append(art(`app-${c.app}`, 'app-icon'), h('span', {}, h('b', { text: `${i + 1}. ${t(`chapter.${c.id}.title`)}` }), h('small', { text: open ? t(`app.${c.app}.name`) : '???' })));
      if (app.save.done.includes(c.id)) b.append(h('span.tick', { text: '✓' }));
      list.append(b);
    });
    s.append(list);
  }

  // ---- A chapter --------------------------------------------------------------------------------------
  function phasesOf(c) {
    const f = app.settings.f;
    return c.phases.filter((p) => {
      if (p === 'ad') return f.ad_chrome;
      if (['install', 'store', 'download'].includes(p)) return f.store_pages;
      if (p === 'app') return f.real_games;
      if (p === 'reveal') return f.ad_chrome && f.store_pages;
      return true;
    });
  }

  async function runChapter(ci) {
    const c = G.chapters[ci];
    app.chapter = ci;
    const token = (app.run = {});
    const alive = () => app.run === token;
    await chapterCard(c, ci);
    for (const p of phasesOf(c)) {
      if (!alive()) return;
      if (p === 'ad') await adPhase(c);
      else if (p === 'levels') { const ok = await levelsPhase(c, alive); if (!ok) return; }
      else if (p === 'install') await installPhase(c);
      else if (p === 'store') await storePhase(c);
      else if (p === 'download') await downloadPhase(c);
      else if (p === 'app') await appPhase(c);
      else if (p === 'reveal') await revealPhase(c);
      else if (p === 'build') await buildPhase();
      else if (p === 'credits') { await creditsPhase(); }
    }
    if (!alive()) return;
    if (!app.save.done.includes(c.id)) app.save.done.push(c.id);
    app.save.chapter = Math.max(app.save.chapter, Math.min(ci + 1, G.chapters.length - 1));
    persist();
    if (c.finale) { title(); return; }
    await exitCard(c);
    if (alive()) runChapter(ci + 1);
  }

  function chapterCard(c, ci) {
    return new Promise((res) => {
      const s = show('card chapter-intro');
      s.append(h('p.kicker', { text: t('ui.chapter_n', { n: ci + 1 }) }), h('h2', { text: t(`chapter.${c.id}.title`) }), h('p', { text: t(`chapter.${c.id}.intro`) }));
      const go = h('button.btn.primary.big', { type: 'button', text: t('ui.start'), onclick: res });
      s.append(go, back()); go.focus();
    });
  }
  function exitCard(c) {
    return new Promise((res) => {
      const s = show('card exit-card');
      const door = h('div.exit-door'); door.append(art('hero', 'hero f-happy walking'));
      s.append(door, h('h2', { text: t('ui.he_walked_out') }), h('p', { text: line(`app.${c.app}.outro`) || t('ui.next_ad') }));
      const go = h('button.btn.primary.big', { type: 'button', text: t('ui.next_ad'), onclick: res });
      s.append(go); go.focus();
    });
  }

  // ---- Puzzles ---------------------------------------------------------------------------------------
  /** Mounts a level's view in `box`. ctx extras: scripted, adMode, onEnd. */
  function mountLevel(box, level, extra) {
    const kind = G.kinds[level.kind];
    const ctx = { G, t: app.t, level, kind, settings: app.settings, shake, say: (k) => say(`hero.${k}`), ...extra };
    if (kind.mechanic === 'grid') { if (app.settings.f.hints && level.hint_stroke) ctx.hintStroke = level.hint_stroke; return mountGrid(box, ctx); }
    if (kind.mechanic === 'doors') return mountDoors(box, ctx);
    if (kind.mechanic === 'merge') return mountMerge(box, ctx);
    return mountQuiz(box, ctx);
  }
  /** The ad's dressing around a puzzle: the AD pill, the screaming headline, the INSTALL bar. */
  function adFrame(level, { full = true, onInstall } = {}) {
    const frame = h(`div.spot-frame${full ? '.full' : '.light'}`);
    const top = h('div.spot-top', {}, h('span.spot-pill', { text: 'AD' }), h('span.spot-level', { text: t('ui.fake_level', { n: 4871 + G.levels.indexOf(level) * 37 }) }));
    if (full) top.append(h('span.spot-skip', { text: t('ui.skip_in', { n: 5 }) }));
    const head = h('div.spot-headline', { text: t(`kind.${level.kind}.headline`) });
    const body = h('div.spot-body');
    const bar = h('div.spot-bottom', {}, art(`app-${G.chapters[app.chapter]?.app || 'exactly'}`, 'app-icon tiny'), h('span', { text: t(`app.${G.chapters[app.chapter]?.app || 'exactly'}.name`) }),
      h('button.btn.install', { type: 'button', text: t('ui.install_now'), onclick: () => onInstall?.() }));
    frame.append(top, head, body, bar);
    return { frame, body, top };
  }

  /** The ad: the hero fails on purpose (the fake hand pulls the wrong pin), then walks out of the loop. */
  async function adPhase(c) {
    const level = G.level[c.levels[0]];
    const s = show('spot-screen');
    const { frame, body, top } = adFrame(level, { full: true });
    s.append(frame);
    if (app.settings.f.music) jingle(true);
    let ended = null;
    const endP = new Promise((r) => { ended = r; });
    const view = mountLevel(body, level, { scripted: true, adMode: true, focus: false, onEnd: (st) => ended(st) });
    app.view = view;
    const skip = top.querySelector('.spot-skip');
    for (let n = 5; n > 0; n--) { if (skip) skip.textContent = t('ui.skip_in', { n }); await wait(350); }
    if (skip) skip.textContent = t('ui.skip_fake');
    if (app.settings.f.fake_fail) {
      const hand = h('div.fake-hand'); hand.append(art('ui-hand'));
      const arrow = h('div.red-arrow');
      frame.append(arrow, hand);
      for (const a0 of level.fail || []) {
        const a = typeof a0 === 'string' ? { t: 'pin', id: a0 } : typeof a0 === 'number' ? (level.mechanic === 'doors' ? { t: 'open', door: a0 } : { t: 'answer', i: a0 }) : Array.isArray(a0) ? view.pair?.(a0[0], a0[1]) : a0;
        if (!a) continue;
        const el = view.target(a);
        await pointAt(frame, hand, arrow, el);
        view.perform(a);
        await wait(500);
      }
      if (level.mechanic === 'grid' && view.state.phase === 'plan') { await pointAt(frame, hand, arrow, view.target({ t: 'go' })); view.perform({ t: 'go' }); }
      const st = await Promise.race([endP, wait(level.mechanic === 'merge' ? 1600 : 9000)]);
      hand.remove(); arrow.remove();
      const stamp = h('div.fail-stamp', { text: t('ui.fail') }); frame.append(stamp);
      report({ unlock: 'FAILED_ON_PURPOSE' });
      play('fail'); shake();
      await wait(900);
      void st;
    }
    jingle(false);
    await say('hero.ad_fail', { tap: true, essential: true, face: 'fed' });
    frame.classList.add('cracked');
    play('whoosh');
    await wait(600);
    await say('hero.breakout', { tap: true, essential: true, face: 'fed' });
    await say('hero.your_turn', { tap: true, essential: true, face: 'calm' });
  }

  async function pointAt(frame, hand, arrow, el) {
    if (!el) return;
    const fr = frame.getBoundingClientRect(); const r = el.getBoundingClientRect();
    const x = r.left - fr.left + r.width / 2; const y = r.top - fr.top + r.height / 2;
    Object.assign(arrow.style, { left: `${x - 20}px`, top: `${y - 70}px` });
    arrow.classList.add('on');
    Object.assign(hand.style, { left: `${x - 10}px`, top: `${y - 4}px` });
    hand.classList.add('on');
    await wait(app.settings.f.reduced_motion ? 300 : 900);
    hand.classList.add('tap'); play('click');
    await wait(250); hand.classList.remove('tap');
  }

  /** Plays one level until it is won. Returns true when won; resolves false if abandoned. */
  function playLevel(level, { ad = false, label = '', endless = null } = {}) {
    return new Promise((resolve) => {
      let losses = 0;
      const start = () => {
        const s = show(`level-screen${ad ? ' spot-screen' : ''}`);
        let body = s;
        if (ad) { const fr = adFrame(level, { full: false, onInstall: () => { app.view?.destroy?.(); resolve('install'); } }); s.append(fr.frame); body = fr.body; }
        else s.append(h('header.bar', {}, back(() => { resolve(false); title(); }), h('h2', { text: label || t(`kind.${level.kind}.name`) })));
        const tools = h('div.level-tools');
        tools.append(h('button.btn.ghost.small', { type: 'button', text: t('ui.retry'), onclick: () => { app.view?.destroy?.(); start(); } }));
        if (losses >= 2 || app.settings.f.hints) tools.append(h('button.btn.ghost.small', { type: 'button', text: t('ui.show_solution'), onclick: () => showSolution(level) }));
        if (endless) tools.append(h('span.streak', { text: t('ui.streak', { n: endless.streak, best: app.save.best }) }));
        body.append(tools);
        const holder = h('div.pz-holder'); body.append(holder);
        app.view = mountLevel(holder, level, {
          adMode: ad,
          onEnd: async (status, reason) => {
            if (status === 'won') {
              if (!app.save.won.includes(level.id)) app.save.won.push(level.id);
              if (!app.save.kinds.includes(level.kind)) app.save.kinds.push(level.kind);
              persist();
              report({ unlock: 'BETTER_THAN_THE_AD', add: { levels_won: 1 } });
              if (G.kinds && Object.keys(G.kinds).every((k) => app.save.kinds.includes(k))) report({ unlock: 'ALL_KINDS' });
              const stamp = h('div.win-stamp', { text: line('ui.win_stamps') || 'WOW!' }); s.append(stamp);
              say('hero.win', { face: 'happy' });
              await wait(1200);
              resolve(true);
            } else {
              losses++;
              const map = { burnt: 'lose_burnt', wet: 'lose_wet', caught: 'lose_caught', nogold: 'lose_nogold', buried: 'lose_buried', door: 'lose_door', merge: 'lose_merge', quiz: 'lose_quiz' };
              if (endless) endless.streak = 0;
              await say(`hero.${map[reason] || 'lose_stuck'}`, { tap: true, face: 'fed' });
              start();
            }
          },
        });
      };
      start();
    });
  }

  /** Plays the recorded solution on a fresh copy of the level (an honest hint). */
  async function showSolution(level) {
    const v = app.view; if (!v) return;
    v.reset(); v.setInput(false);
    const kind = G.kinds[level.kind];
    let acts = [];
    if (kind.mechanic === 'grid') acts = (level.solution || []).map((a) => (typeof a === 'string' ? { t: 'pin', id: a } : a));
    else if (kind.mechanic === 'doors') acts = level.round.map((r) => ({ t: 'open', door: r.answer }));
    else if (kind.mechanic === 'quiz') acts = level.question.map((q) => ({ t: 'answer', i: q.answers.findIndex((a) => a.right) }));
    for (const a of kind.mechanic === 'merge' ? level.solution : acts) {
      await wait(kind.mechanic === 'quiz' ? 2200 : kind.mechanic === 'doors' ? 1300 : 700);
      if (kind.mechanic === 'merge') { const x = v.pair(a[0], a[1]); if (x) v.perform(x); continue; }
      if (a.t === 'ink') { v.perform(a); continue; }
      v.perform(a);
      if (kind.mechanic === 'grid' && a.t === 'pin') { for (let k = 0; k < 40 && v.state.quiet < 20; k++) await wait(100); }
    }
    if (kind.mechanic === 'grid' && v.state.phase === 'plan') v.perform({ t: 'go' });
  }

  async function levelsPhase(c, alive) {
    for (let i = 0; i < c.levels.length; i++) {
      if (!alive()) return false;
      const r = await playLevel(G.level[c.levels[i]], { ad: app.settings.f.ad_chrome, label: t(app.settings.f.ad_chrome ? 'ui.level_n' : 'ui.level_plain', { n: i + 1, of: c.levels.length }) });
      if (r === 'install') return true;
      if (!r) return false;
    }
    return true;
  }

  function installPhase(c) {
    return new Promise((res) => {
      const s = show('install-screen');
      const card = h('div.endcard');
      card.append(art(`app-${c.app}`, 'app-icon big'), h('h2', { text: t(`app.${c.app}.name`) }), h('p', { text: t('ui.endcard_line') }));
      const btn = h('button.btn.install.huge', { type: 'button', text: t('ui.install_now'), onclick: () => { play('cash'); res(); } });
      card.append(btn);
      s.append(card);
      if (app.settings.f.music) jingle(true);
      say('hero.install', { face: 'calm' });
      btn.focus();
    });
  }

  // The store page: 4.9 stars, reviews that all sound the same, a pre-ticked add-on.
  function storePhase(c) {
    return new Promise((res) => {
      const a = G.apps[c.app]; const S = a.store;
      const s = show('store-screen');
      unlock(S.unlock?.filter((u) => u !== 'misleading-ads'));
      const head = h('div.store-head', {}, art(`app-${a.id}`, 'app-icon big'), h('div', {}, h('h2', { text: t(`app.${a.id}.name`) }), h('p.dev', { text: t(`app.${a.id}.developer`) }), h('p.tags', { text: t('store.tags') })));
      const stats = h('div.store-stats', {}, h('div', {}, h('b', { text: `${S.stars} ★` }), h('small', { text: t('store.ratings', { n: S.ratings }) })), h('div', {}, h('b', { text: S.downloads }), h('small', { text: t('store.downloads') })), h('div', {}, h('b', { text: S.age }), h('small', { text: t('store.age') })), h('div', {}, h('b', { text: S.size }), h('small', { text: t('store.size') })));
      const shots = h('div.shots');
      for (const k of S.shots) { const sh = h('div.shot', {}, h('span.spot-pill', { text: t(`kind.${k}.name`) }), h('b', { text: t(`kind.${k}.headline`) })); sh.append(art(k === 'pins' || k === 'flood' || k === 'draw' ? 'hero' : 'monster', 'hero f-worried')); shots.append(sh); }
      const install = h('button.btn.install.big', { type: 'button', text: t('store.install') });
      let addon = !!S.addon;
      const addonBox = S.addon ? h('label.addon', {}, h('input', { type: 'checkbox', checked: true, onchange: (e) => { addon = e.target.checked; if (!addon) { report({ unlock: 'UNCHECKED' }); say('hero.unchecked', { face: 'happy' }); } } }), h('span', { text: t('store.addon') })) : null;
      const reviews = h('div.reviews');
      let recent = false;
      const sorter = h('button.linkish.sort', { type: 'button', onclick: () => { recent = !recent; renderReviews(); if (recent) { report({ unlock: 'FINE_PRINT' }); say('hero.honest_reviews', { face: 'fed' }); } } });
      function renderReviews() {
        sorter.textContent = recent ? t('store.sort_recent') : t('store.sort_helpful');
        reviews.replaceChildren();
        const texts = [].concat(t(`app.${a.id}.${recent ? 'honest' : 'review'}`));
        const list = texts.slice(0, recent ? S.honest_reviews : S.reviews).map((text, i) => (recent ? { stars: 1, text, who: t('store.reviewer_honest', { n: i + 1 }) } : { stars: 5, text, who: t('store.reviewer', { n: 1000 + i * 137 }) }));
        for (const r of list) reviews.append(h('div.review', {}, h('div.rstars', { text: '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars) }), h('p', { text: r.text }), h('small', { text: r.who })));
      }
      renderReviews();
      install.onclick = () => { app.addon = addon; play('click'); res(); };
      s.append(h('div.store-bar', {}, h('span.store-name', { text: t('store.name') }), h('span', { text: t('store.search') })), head, stats, install, addonBox || '', h('h3', { text: t('store.screenshots') }), shots,
        h('h3', { text: t('store.about') }), h('p.about', { text: t(`app.${a.id}.store_text`) }), h('p.small', { text: t('store.contains') }),
        h('div.reviews-head', {}, h('h3', { text: t('store.reviews') }), sorter), reviews);
      say('hero.store', { face: 'fed' });
      install.focus({ preventScroll: true });
    });
  }

  function downloadPhase(c) {
    return new Promise((res) => {
      const s = show('download-screen');
      const a = G.apps[c.app];
      const bar = h('div.dl-bar', {}, h('span'));
      const label = h('p.dl-label', { text: t('download.getting', { app: t(`app.${a.id}.name`) }) });
      s.append(art(`app-${a.id}`, 'app-icon big'), label, bar);
      if (app.addon) s.append(h('p.small', { text: t('download.addon') }));
      say('hero.download', { face: 'fed' });
      let p = 0; const fill = bar.firstChild;
      const iv = setInterval(() => {
        p += p < 90 ? 7 : p < 99 ? 0.6 : 0.05;
        fill.style.width = `${Math.min(100, p)}%`;
        if (p > 92 && !s.dataset.slow) { s.dataset.slow = 1; label.textContent = t('download.slow'); }
        if (p >= 99.3) {
          clearInterval(iv); fill.style.width = '100%';
          const open = h('button.btn.primary.big', { type: 'button', text: t('download.open'), onclick: res });
          s.append(open); open.focus();
        }
      }, app.settings.f.reduced_motion ? 40 : 60);
    });
  }

  // ---- The fake app -----------------------------------------------------------------------------
  async function appPhase(c) {
    const a = G.apps[c.app];
    const st = createApp(a);
    const s = show(`app-screen app-${a.style}`);
    const curBar = h('div.cur-bar', { role: 'list' });
    const scene = h(`div.scene.scene-${a.scene}`);
    const mascot = h('div.mascot'); mascot.append(art(a.mascot, 'mascot'));
    const heroBox = h('div.app-hero'); heroBox.append(art('hero', 'hero f-fed'));
    const timers = h('div.app-timers');
    scene.append(h('div.app-title', { text: t(`app.${a.id}.name`) }), mascot, heroBox, timers);
    const actions = h('div.app-actions');
    const buttons = {};
    let traps = 0;
    const renderCur = () => {
      curBar.replaceChildren();
      a.currencies.forEach((cu, i) => curBar.append(h('div.cur', { role: 'listitem', title: t(`cur.${cu.id}`) }, h('i', { class: `cur-ico cur-${cu.id}`, style: { '--hue': (i * 47 + 40) % 360 }, text: t(`cur.${cu.id}`).slice(0, 1) }), h('b', { text: bigNumber(st.cur[cu.id] || 0) }), h('small', { text: t(`cur.${cu.id}`) }))));
      timers.replaceChildren(...st.timers.map((x) => h('div.timer', {}, h('b', { text: t(`app.${a.id}.action.${x.action}`) }), h('span', { text: `⏳ ${x.label}` }))));
    };
    for (const x of a.action || []) {
      const b = h('button.app-btn', { type: 'button', text: t(`app.${a.id}.action.${x.id}`) });
      b.onclick = () => onAction(x.id);
      buttons[x.id] = b; actions.append(b);
    }
    s.append(curBar, scene, actions);
    renderCur();
    unlock('misleading-ads');
    report({ unlock: 'INSTALLED' });
    await say('hero.opened', { tap: true, essential: true, face: 'fed', vars: { app: t(`app.${a.id}.name`) } });
    let waiting = null;
    const handIcon = h('div.fake-hand.pointing'); handIcon.append(art('ui-hand'));
    function onAction(id) {
      const r = actApp(st, { t: 'action', id });
      play(r.used?.ok ? 'coin' : 'wrong');
      renderCur();
      if (!r.used?.ok && r.used?.missing?.length) say(`app.${a.id}.missing`, { text: t('ui.not_enough', { what: r.used.missing.map((m) => t(`cur.${m}`)).join(', ') }) });
      else if (!r.advanced && t.has?.(`app.${a.id}.flavor.${id}`)) say(`app.${a.id}.flavor.${id}`, { who: a.mascot });
      if (r.advanced && waiting) { const w = waiting; waiting = null; w(); }
    }
    const ectx = {
      t: app.t, settings: app.settings, unlock, shake, say: (k) => say(k, { face: 'fed' }),
      showMe: true, // the view offers it at once with hints on, and after three wrong moves without
      playAd: (def) => adBreak(def, s),
      onTrap: (def, note) => { if (['bought', 'paid', 'spun', 'subscribed', 'no_gems', 'agreed', 'rated'].includes(note)) traps++; },
      onEscape: (def, est) => {
        say('hero.escaped', { face: 'happy' });
        if (def.type === 'fake_close') report({ unlock: 'FOUND_REAL_X' });
        if (def.type === 'countdown') report({ unlock: 'CLOCK_WAS_LYING' });
        if (def.type === 'menu') report({ unlock: 'CHECKED_OUT' });
        if (def.type === 'confirmshame') report({ unlock: 'NOT_ASHAMED' });
        if (def.type === 'currency' && est.trapped === 0) report({ unlock: 'DID_THE_MATH' });
      },
      onFinePrint: () => report({ unlock: 'FINE_PRINT' }),
    };
    while (!st.done) {
      const b = beatOf(st);
      if (b.exit) break;
      if (b.line) {
        const who = b.who === 'mascot' ? a.mascot : 'hero';
        if (who === 'hero' && !app.settings.f.commentary) { actApp(st, { t: 'next' }); continue; }
        await say(`app.${a.id}.line.${b.line}`, { tap: true, who, essential: true, face: 'fed' });
        actApp(st, { t: 'next' });
      } else if (b.tap) {
        const btn = buttons[b.tap];
        btn.classList.add('forced'); btn.append(handIcon);
        say('app.tap_here', { who: a.mascot, essential: true, text: t('ui.tap_here', { what: t(`app.${a.id}.action.${b.tap}`) }) });
        btn.focus({ preventScroll: true });
        await new Promise((r) => { waiting = r; });
        btn.classList.remove('forced'); handIcon.remove();
        await wait(500);
      } else if (b.encounter) {
        const def = G.encounters[b.encounter];
        if (def.optional && !app.settings.f.all_popups) { actApp(st, { t: 'escaped' }); continue; }
        await wait(400);
        await runEncounter(layer, def, ectx);
        actApp(st, { t: 'escaped' });
        renderCur();
      }
    }
    actApp(st, { t: 'exit' });
    if (traps === 0) report({ unlock: 'NO_GEMS' });
    await say('hero.exit', { tap: true, essential: true, face: 'happy' });
  }

  /** An ad inside the app ("watch an ad to continue"): one of the ad levels, in full ad dress. */
  async function adBreak(def, appScreen) {
    report({ unlock: 'AD_INFINITUM' });
    const lv = G.level[pick(app.rng, def.ad_levels || G.chapters[app.chapter].levels)];
    const keep = [...screen.childNodes];
    screen.replaceChildren();
    const s = h('div.scr.spot-screen');
    screen.append(s);
    const { frame, body } = adFrame(lv, { full: true });
    s.append(frame);
    if (app.settings.f.music) jingle(true);
    await say('hero.ad_again', { face: 'fed' });
    await new Promise((res) => {
      const v = mountLevel(body, lv, { adMode: true, onEnd: (status) => { if (status === 'won') { v.destroy(); res(); } else { v.reset(); } } });
      const skip = h('button.btn.ghost.small.spot-x', { type: 'button', text: '×', 'aria-label': t('ui.close_ad'), onclick: () => { v.destroy(); res(); } });
      frame.append(skip);
      setTimeout(() => { skip.classList.add('on'); }, 3000);
    });
    jingle(false);
    screen.replaceChildren(...keep);
    void appScreen;
  }

  // ---- The finale ---------------------------------------------------------------------------------
  async function revealPhase(c) {
    const s = show('spot-screen reveal');
    const level = G.level[c.levels[0]];
    const { frame, body } = adFrame(level, { full: true });
    s.append(frame);
    // The promised app opens on its own ad: the same level, the same fake hand, the same failure.
    const view = mountLevel(body, level, { scripted: true, adMode: true, focus: false, onEnd: () => {} });
    app.view = view;
    body.append(h('div.reveal-card', {}, art(`app-${c.app}`, 'app-icon big'), h('h2', { text: t('finale.its_an_ad') })));
    if (app.settings.f.music) jingle(true);
    const a0 = (level.fail || [])[0];
    if (typeof a0 === 'string') setTimeout(() => view.perform({ t: 'pin', id: a0 }), 1200);
    await say('hero.reveal_1', { tap: true, essential: true, face: 'worried' });
    await say('hero.reveal_2', { tap: true, essential: true, face: 'fed' });
    jingle(false);
    await say('hero.reveal_3', { tap: true, essential: true, face: 'calm' });
  }

  function buildPhase() {
    return new Promise((res) => {
      const s = show('build-screen');
      s.append(h('h2', { text: t('finale.build_title') }), h('p', { text: t('finale.build_intro') }));
      const feats = ['pins', 'water', 'lava', 'doors', 'merge', 'quiz', 'ads', 'gems', 'timers', 'popups', 'fake_x', 'lootbox'];
      const good = new Set(['pins', 'water', 'lava', 'doors', 'merge', 'quiz']);
      const list = h('div.toggles.build');
      for (const id of feats) {
        const cb = h('input', { type: 'checkbox', id: `b-${id}`, checked: good.has(id) });
        cb.onchange = () => { if (!good.has(id) && cb.checked) { cb.checked = false; play('wrong'); say(`finale.refuse.${id}`, { essential: true, face: 'fed' }); } else if (good.has(id) && !cb.checked) { say('finale.keep', { essential: true, face: 'calm' }); } };
        list.append(h('label.tog', { for: `b-${id}` }, cb, h('span', { text: t(`finale.feat.${id}`) })));
      }
      s.append(list);
      const go = h('button.btn.primary.big', { type: 'button', text: t('finale.build_go'), onclick: async () => {
        go.disabled = true;
        const bar = h('div.dl-bar', {}, h('span')); s.append(bar);
        for (let p = 0; p <= 100; p += 4) { bar.firstChild.style.width = `${p}%`; await wait(app.settings.f.reduced_motion ? 10 : 40); }
        play('win');
        app.save.honest = true; persist();
        report({ unlock: 'EXACTLY_AS_PROMISED' });
        unlock([]);
        res();
      } });
      s.append(go);
      say('hero.build', { essential: true, face: 'happy' });
    });
  }

  function creditsPhase() {
    return new Promise((res) => {
      const s = credits(true);
      const go = h('button.btn.primary.big', { type: 'button', text: t('ui.play_honest'), onclick: () => { res(); setTimeout(honest, 0); } });
      s.append(go);
    });
  }

  function credits(final = false) {
    const s = show('credits-screen', h('header.bar', {}, back(), h('h2', { text: t('ui.credits') })));
    if (final) s.append(h('div.final-title', {}, h('span.l1', { text: t('ui.title_1') }), h('span.l2', { text: t('ui.title_2') })));
    s.append(h('p.promise.big', { text: t('ui.promise') }));
    for (const k of ['credits.made', 'credits.no_ads', 'credits.art', 'credits.fonts', 'credits.sound', 'credits.sources', 'credits.fiction', 'credits.code']) s.append(h('p', { text: t(k) }));
    return s;
  }

  // ---- Honest mode ----------------------------------------------------------------------------------
  function honest() {
    const s = show('honest-screen', h('header.bar', {}, back(), h('h2', { text: t('ui.honest') })));
    s.append(h('p', { text: t('honest.intro') }));
    const go = h('button.btn.primary.big', { type: 'button', text: t('honest.endless'), onclick: endless });
    s.append(go);
    for (const k of Object.keys(G.kinds)) {
      s.append(h('h3', { text: t(`kind.${k}.name`) }));
      const row = h('div.level-grid');
      G.levels.filter((l) => l.kind === k).forEach((l, i) => {
        row.append(h('button.lv', { type: 'button', class: app.save.won.includes(l.id) ? 'won' : '', onclick: async () => { const r = await playLevel(l, { label: `${t(`kind.${k}.name`)} ${i + 1}` }); if (r) honest(); } }, String(i + 1)));
      });
      s.append(row);
    }
  }
  async function endless() {
    const run = { streak: 0 };
    const token = (app.run = {});
    let round = 0;
    for (;;) {
      const r = makeRng(`endless-${app.save.endlessRuns || 0}-${round++}`);
      const order = shuffled(r, G.levels);
      for (const l of order) {
        if (app.run !== token) return;
        const ok = await playLevel(l, { label: t('honest.endless_n', { n: run.streak + 1 }), endless: run });
        if (!ok) return;
        run.streak++;
        if (run.streak > app.save.best) { app.save.best = run.streak; persist(); }
        report({ set: { endless_best: app.save.best } });
        if (run.streak >= 10) report({ unlock: 'HONEST_STREAK' });
      }
      app.save.endlessRuns = (app.save.endlessRuns || 0) + 1; persist();
      void randInt;
    }
  }

  // ---- Bestiary -------------------------------------------------------------------------------------
  function bestiary() {
    const s = show('bestiary-screen', h('header.bar', {}, back(), h('h2', { text: t('ui.bestiary') })));
    s.append(h('p', { text: t('best.intro', { n: app.save.bestiary.length, of: G.bestiary.length }) }));
    const list = h('div.list');
    for (const e of G.bestiary) {
      const known = app.save.bestiary.includes(e.id);
      const b = h('button.entry-card', { type: 'button', disabled: !known, onclick: () => openEntry(e.id) }, h('b', { text: known ? t(`best.${e.id}.name`) : t('best.locked') }), h('small', { text: known ? t(`best.${e.id}.short`) : t('best.locked_hint') }));
      list.append(b);
    }
    s.append(list);
  }
  function openEntry(id, overlay = false) {
    const e = G.entry[id];
    const card = h('article.entry');
    card.append(h('h2', { text: t(`best.${id}.name`) }), h('p.type', { text: t('best.also_called', { name: e.type }) }), h('p.lead', { text: t(`best.${id}.short`) }));
    card.append(h('h3', { text: t('best.where') }), h('p', { text: t(`best.${id}.met`) }));
    card.append(h('h3', { text: t('best.spot') }), h('p', { text: t(`best.${id}.spot`) }));
    if (app.settings.f.bestiary_long) card.append(h('h3', { text: t('best.more') }), h('p', { text: t(`best.${id}.long`) }));
    card.append(h('h3', { text: t('best.sources') }));
    const ul = h('ul.sources');
    for (const sid of e.sources) {
      const src = G.files['bestiary.toml'].source[sid];
      const title = app.t.has(`source.${sid}`) ? t(`source.${sid}`) : src.title;
      ul.append(h('li', {}, h('a', { href: src.url, target: '_blank', rel: 'noopener noreferrer', text: title }), h('small', { text: ` · ${src.by}${src.year ? `, ${src.year}` : ''} · ${src.where}` })));
    }
    card.append(ul, h('p.small', { text: t('best.cite_note') }));
    if (overlay) {
      const wrap = h('div.enc-layer.entry-layer', { role: 'dialog', 'aria-modal': 'true' });
      const close = h('button.btn.primary', { type: 'button', text: t('ui.close'), onclick: () => wrap.remove() });
      card.append(close); wrap.append(card); layer.append(wrap); close.focus();
      return;
    }
    const s = show('entry-screen', h('header.bar', {}, back(bestiary), h('h2', { text: t('ui.bestiary') })));
    s.append(card);
  }

  // ---- Settings -------------------------------------------------------------------------------------
  function settingsScreen() {
    const s = show('settings-screen', h('header.bar', {}, back(), h('h2', { text: t('ui.settings') })));
    const def = G.settings;
    const presets = h('div.presets', { role: 'radiogroup', 'aria-label': t('set.presets') });
    for (const name of [...Object.keys(def.preset), 'custom']) {
      const b = h('button.btn.preset', { type: 'button', role: 'radio', 'aria-checked': String(app.settings.preset === name), class: app.settings.preset === name ? 'on' : '', disabled: name === 'custom', text: t(`set.preset_${name}`) });
      b.onclick = () => { app.settings = applyPreset(app.settings, def, name, reduced()); saveSettings(app.settings, SETTINGS); applyFlags(); settingsScreen(); };
      presets.append(b);
    }
    s.append(h('h3', { text: t('set.presets') }), presets, h('p.small', { text: t(`set.preset_${app.settings.preset}_d`) }));
    for (const grp of def.groups) {
      s.append(h('h3', { text: t(`set.group_${grp}`) }));
      for (const tg of def.toggle.filter((x) => x.group === grp)) {
        const id = `set-${tg.id}`;
        const cb = h('input', { type: 'checkbox', id, checked: !!app.settings.f[tg.id] });
        cb.onchange = () => { app.settings = toggle(app.settings, def, tg.id, cb.checked); saveSettings(app.settings, SETTINGS); applyFlags(); settingsScreen(); document.getElementById(id)?.focus(); };
        s.append(h('label.tog.setting', { for: id }, cb, h('span', {}, h('b', { text: t(`set.${tg.id}`) }), h('small', { text: t(`set.${tg.id}_d`) }))));
      }
    }
    s.append(h('h3', { text: t('set.data') }), h('button.btn.ghost', { type: 'button', text: t('set.reset'), onclick: () => { if (confirm(t('set.reset_confirm'))) { try { localStorage.removeItem(SAVE); } catch { /* */ } app.save = loadSave(); title(); } } }));
  }

  // A hook for tests and the store art: drive the game without the pointer.
  window.__naa = { app, G, title, runChapter, playLevel, bestiary, openEntry, settingsScreen, honest, credits, storePhase, downloadPhase, appPhase, adPhase, installPhase, revealPhase, buildPhase, unlock, chapters, setPreset: (n) => { app.settings = applyPreset(app.settings, G.settings, n); applyFlags(); } };
  title();
  window.WavedashHook?.ready();
  return app;
}
