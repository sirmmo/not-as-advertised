// Every feature can be switched on or off, and the presets set them: Gentle (few pop-ups, hints,
// unhurried timers, a big real close), Realistic (everything), Honest (the ad puzzles only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { game, root } from './load.mjs';
import { freshSettings, applyPreset, toggle } from '../src/engine/settings.js';

const G = await game();
const S = G.settings;

test('the three presets the game promises', () => {
  assert.deepEqual(Object.keys(S.preset).sort(), ['gentle', 'honest', 'realistic']);
  const honest = applyPreset(freshSettings(S), S, 'honest').f;
  for (const k of ['ad_chrome', 'fake_fail', 'store_pages', 'real_games']) assert.equal(honest[k], false, k);
  const gentle = applyPreset(freshSettings(S), S, 'gentle').f;
  assert.equal(gentle.all_popups, false); assert.equal(gentle.hints, true); assert.equal(gentle.big_close, true); assert.equal(gentle.patient_timers, true);
  const real = applyPreset(freshSettings(S), S, 'realistic').f;
  for (const k of ['ad_chrome', 'fake_fail', 'store_pages', 'real_games', 'all_popups', 'bestiary']) assert.equal(real[k], true, k);
});

test('a toggle by hand makes the preset custom; setting it back finds the preset again', () => {
  let s = applyPreset(freshSettings(S), S, 'realistic');
  s = toggle(s, S, 'shake', false); assert.equal(s.preset, 'custom');
  s = toggle(s, S, 'shake', true); assert.equal(s.preset, 'realistic');
});

test('reduced motion switches off the shake unless the player chose', () => {
  const s = freshSettings(S, true);
  assert.equal(s.f.shake, false); assert.equal(s.f.reduced_motion, true);
});

test('the toggles the user asked for exist, and the shell reads every toggle', () => {
  const ids = S.toggle.map((t) => t.id);
  for (const k of ['bestiary', 'bestiary_long', 'commentary', 'shake', 'sound', 'music', 'reduced_motion', 'colorblind', 'big_close']) assert.ok(ids.includes(k), k);
  const ui = ['shell.js', 'gridview.js', 'logicviews.js', 'encounterview.js'].map((f) => readFileSync(`${root}src/engine/ui/${f}`, 'utf8')).join('\n');
  for (const k of ids) assert.ok(new RegExp(`f\\.${k}\\b|f\\[?'${k}'`).test(ui), `${k} is read by the UI`);
});
