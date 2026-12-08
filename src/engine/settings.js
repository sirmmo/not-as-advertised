// What the player has switched on. The toggles and presets are data (game/settings.toml): each
// toggle has a default, each preset sets some of them; a player's own change makes the preset
// "custom". Kept in this browser (localStorage, guarded: private windows and blocked storage just
// start fresh). The system's "reduce motion" wins over a preset, not over the player's choice.

export function freshSettings(def, reduced = false) {
  const s = { v: 1, preset: def.default_preset, f: {}, chose: {}, lang: null };
  for (const t of def.toggle) s.f[t.id] = !!t.default;
  Object.assign(s.f, def.preset[def.default_preset]?.set || {});
  if (reduced) applyReduced(s, def);
  return s;
}

function applyReduced(s, def) {
  for (const t of def.toggle) if (t.reduced_motion !== undefined && !s.chose[t.id]) s.f[t.id] = t.reduced_motion;
}

export function applyPreset(s, def, name, reduced = false) {
  const p = def.preset[name];
  if (!p) return s;
  const out = { ...s, preset: name, f: {}, chose: {} };
  for (const t of def.toggle) out.f[t.id] = !!t.default;
  Object.assign(out.f, p.set || {});
  if (reduced) applyReduced(out, def);
  return out;
}

export function toggle(s, def, id, on) {
  const out = { ...s, f: { ...s.f, [id]: !!on }, chose: { ...s.chose, [id]: true } };
  out.preset = Object.keys(def.preset).find((name) => {
    const p = applyPreset(s, def, name);
    return def.toggle.every((t) => !!p.f[t.id] === !!out.f[t.id]);
  }) || 'custom';
  return out;
}

export function loadSettings(def, key, reduced = false) {
  try {
    const s = JSON.parse(localStorage.getItem(key) || 'null');
    if (s && s.v === 1) {
      const out = { ...freshSettings(def), ...s, f: { ...freshSettings(def).f, ...s.f }, chose: s.chose || {} };
      if (reduced) applyReduced(out, def);
      return out;
    }
  } catch { /* no storage */ }
  return freshSettings(def, reduced);
}

export function saveSettings(s, key) {
  try { localStorage.setItem(key, JSON.stringify(s)); return true; } catch { return false; }
}
