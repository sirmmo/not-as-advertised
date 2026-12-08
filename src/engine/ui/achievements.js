// Achievements: the shell reports what happened (unlock an id, add to or set a stat); the
// openachievements library (vendor/openachievements) keeps the progress in this browser and tells
// Wavedash when the game runs there. Missing library, or an error in it: the game carries on.

export function trackAchievements(sink) {
  const done = new Set();
  const call = (fn) => { const oa = sink(); if (!oa) return; try { fn(oa); } catch (e) { console.warn('achievements:', e); } };
  return {
    unlock(id) { if (done.has(id)) return; done.add(id); call((oa) => oa.unlock(id)); },
    add(stat, n) { if (n) call((oa) => oa.add(stat, n)); },
    set(stat, v) { call((oa) => oa.set(stat, v)); },
  };
}
