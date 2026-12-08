// A small seeded random number generator (mulberry32) whose whole state is one number, so it can
// live in a state object and be saved with it. Every random draw in the engine comes from here:
// nothing uses the platform's random numbers, so a seed replays identically.

/** A 32-bit seed from any string or number (FNV-1a). */
export function seedFrom(x) {
  const s = String(x);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** A generator object: { s } holds the state. */
export const makeRng = (seed) => ({ s: seedFrom(seed) });

/** The next number in [0, 1) (advances `r.s`). */
export function rand(r) {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randInt = (r, n) => Math.floor(rand(r) * n);
export const pick = (r, list) => list[randInt(r, list.length)];

/** A copy of `list` shuffled (Fisher–Yates). */
export function shuffled(r, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(r, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A 32-bit hash of bytes or a string, as 8 hex digits (FNV-1a): the fingerprint of a state. */
export function fingerprint(data) {
  let h = 2166136261 >>> 0;
  if (typeof data === 'string') {
    for (let i = 0; i < data.length; i++) { h ^= data.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  } else {
    for (let i = 0; i < data.length; i++) { h ^= data[i]; h = Math.imul(h, 16777619) >>> 0; }
  }
  return h.toString(16).padStart(8, '0');
}
