// Texts by key ("app.cluckberry.name"), in the player's language, falling back to the other one.
// Values may hold {name} placeholders. The tables are the game's i18n/<lang>.toml, flattened.

/** A nested table flattened to dotted keys. */
export function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

export function makeT(tables, lang, fallback) {
  const t = (key, vars) => {
    let s = tables[lang]?.[key] ?? tables[fallback]?.[key];
    if (s === undefined) return key;
    if (Array.isArray(s)) return s;
    if (vars) s = String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return s;
  };
  t.has = (key) => tables[lang]?.[key] !== undefined || tables[fallback]?.[key] !== undefined;
  t.lang = lang;
  return t;
}
