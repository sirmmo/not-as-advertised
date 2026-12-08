// A small JSON Schema validator: the subset format.schema.json uses (type, properties, required,
// additionalProperties, items, enum, const, pattern, minimum, maximum, minItems, minLength, oneOf,
// anyOf, $ref to #/$defs/...). validate(schema, value, '#/$defs/levelsFile') returns a list of
// messages ("level[3].map: ..."), empty when the value fits.

export function validate(root, value, ref = null) {
  const errs = [];
  const resolve = (r) => r.replace(/^#\//, '').split('/').reduce((o, k) => o?.[k], root);
  const typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : Number.isInteger(v) ? 'integer' : typeof v);
  const fits = (t, v) => t === typeOf(v) || (t === 'number' && typeof v === 'number');
  function check(s, v, path) {
    const before = errs.length;
    if (s.$ref) return check(resolve(s.$ref), v, path);
    if (s.type) {
      const ts = [].concat(s.type);
      if (!ts.some((t) => fits(t, v))) { errs.push(`${path}: expected ${ts.join(' or ')}, got ${typeOf(v)}`); return false; }
    }
    if (s.const !== undefined && v !== s.const) errs.push(`${path}: must be ${JSON.stringify(s.const)}`);
    if (s.enum && !s.enum.includes(v)) errs.push(`${path}: ${JSON.stringify(v)} is not one of ${s.enum.join(', ')}`);
    if (typeof v === 'string') {
      if (s.pattern && !new RegExp(s.pattern).test(v)) errs.push(`${path}: ${JSON.stringify(v)} does not match ${s.pattern}`);
      if (s.minLength !== undefined && v.length < s.minLength) errs.push(`${path}: shorter than ${s.minLength}`);
    }
    if (typeof v === 'number') {
      if (s.minimum !== undefined && v < s.minimum) errs.push(`${path}: below ${s.minimum}`);
      if (s.maximum !== undefined && v > s.maximum) errs.push(`${path}: above ${s.maximum}`);
    }
    if (Array.isArray(v)) {
      if (s.minItems !== undefined && v.length < s.minItems) errs.push(`${path}: fewer than ${s.minItems} items`);
      if (s.maxItems !== undefined && v.length > s.maxItems) errs.push(`${path}: more than ${s.maxItems} items`);
      if (s.items) v.forEach((x, i) => check(s.items, x, `${path}[${i}]`));
    }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const k of s.required || []) if (!(k in v)) errs.push(`${path}: missing ${k}`);
      for (const [k, x] of Object.entries(v)) {
        if (s.properties && k in s.properties) check(s.properties[k], x, `${path}.${k}`);
        else if (s.additionalProperties === false) errs.push(`${path}: unknown field ${k}`);
        else if (s.additionalProperties && typeof s.additionalProperties === 'object') check(s.additionalProperties, x, `${path}.${k}`);
      }
    }
    for (const key of ['oneOf', 'anyOf']) {
      if (!s[key]) continue;
      let ok = 0; let firstErrs = null;
      for (const alt of s[key]) {
        const mark = errs.length;
        check(alt, v, path);
        const these = errs.splice(mark);
        if (!these.length) ok++; else if (!firstErrs || these.length < firstErrs.length) firstErrs = these;
      }
      if (key === 'oneOf' && ok !== 1) errs.push(...(ok ? [`${path}: matches ${ok} alternatives, expected one`] : firstErrs));
      if (key === 'anyOf' && ok === 0) errs.push(...firstErrs);
    }
    return errs.length === before;
  }
  check(ref ? resolve(ref) : root, value, '');
  return errs;
}
