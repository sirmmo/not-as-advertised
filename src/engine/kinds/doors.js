// The doors mechanic: a row of doors, a sign on each, and a rule about how many signs tell the
// truth. Exactly one door is safe; the player reasons it out. A level is one or more rounds
// (FORMAT.md, "Doors levels"). solveRound() finds every safe door consistent with the signs and
// the rule, so a test can prove each round has exactly one answer.
//
// A sign is a table with one statement:
//   here = true            the safe door is this one         not_here = true
//   at = k                 the safe door is door k (1-based) not_at = k
//   true_sign = k          sign k tells the truth            false_sign = k
//   left = true            the safe door is left of this one right = true
//   one_of = [i, j, ...]   the safe door is one of these
// Rules: all_true, one_true, two_true, all_false, safe_true (only the safe door's sign is true),
// safe_false (only the safe door's sign lies).

export const STATEMENTS = ['here', 'not_here', 'at', 'not_at', 'true_sign', 'false_sign', 'left', 'right', 'one_of'];
export const RULES = ['all_true', 'one_true', 'two_true', 'all_false', 'safe_true', 'safe_false'];

/** The one statement of a sign: [kind, value]. */
export function statementOf(sign) {
  const k = Object.keys(sign).find((x) => STATEMENTS.includes(x));
  if (!k) throw new Error(`a sign needs one of ${STATEMENTS.join(', ')}`);
  return [k, sign[k]];
}

function holds(sign, door, safe, truth) {
  const [k, v] = statementOf(sign);
  switch (k) {
    case 'here': return safe === door;
    case 'not_here': return safe !== door;
    case 'at': return safe === v;
    case 'not_at': return safe !== v;
    case 'true_sign': return truth[v - 1];
    case 'false_sign': return !truth[v - 1];
    case 'left': return safe < door;
    case 'right': return safe > door;
    case 'one_of': return v.includes(safe);
    default: return false;
  }
}

function ruleHolds(rule, truth, safe) {
  const n = truth.filter(Boolean).length;
  switch (rule) {
    case 'all_true': return n === truth.length;
    case 'one_true': return n === 1;
    case 'two_true': return n === 2;
    case 'all_false': return n === 0;
    case 'safe_true': return truth.every((t, i) => t === (i + 1 === safe));
    case 'safe_false': return truth.every((t, i) => t === (i + 1 !== safe));
    default: return false;
  }
}

/** Every door that can be the safe one, given the signs and the rule (1-based). */
export function solveRound(round) {
  const n = round.doors.length;
  const out = [];
  for (let safe = 1; safe <= n; safe++) {
    for (let mask = 0; mask < 1 << n; mask++) {
      const truth = Array.from({ length: n }, (_, i) => !!(mask & (1 << i)));
      if (!ruleHolds(round.rule, truth, safe)) continue;
      if (round.doors.every((d, i) => holds(d.sign, i + 1, safe, truth) === truth[i])) { out.push(safe); break; }
    }
  }
  return out;
}

export function createDoors(level) {
  return { rounds: level.round, r: 0, status: 'playing', reason: '', opened: [], picks: [] };
}

/** { t: 'open', door } (1-based). A wrong door loses (the level restarts from its first round). */
export function actDoors(st, a) {
  if (st.status !== 'playing' || a.t !== 'open') return false;
  const round = st.rounds[st.r];
  st.picks.push(a.door);
  if (a.door === round.answer) {
    st.opened.push(a.door);
    st.r++;
    if (st.r >= st.rounds.length) { st.status = 'won'; st.reason = 'goal'; }
  } else {
    st.status = 'lost'; st.reason = round.doors[a.door - 1]?.danger || 'danger';
  }
  return true;
}
