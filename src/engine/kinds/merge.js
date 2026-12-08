// The merge mechanic: items on a board, recipes that turn two items into one, a target to make
// before the moves run out (each merge is a move: the threat comes one step closer). A breadth-first
// solver over the board as a multiset proves a level can be won, and counts how many first moves
// lose, so a test can check a level is a puzzle and not a formality (FORMAT.md, "Merge levels").

/** The recipe book as a lookup: "a+b" (sorted) -> result. */
export function recipeBook(recipes) {
  const book = new Map();
  for (const r of recipes) book.set([r.a, r.b].sort().join('+'), r.out);
  return book;
}
export const mergeOf = (book, a, b) => book.get([a, b].sort().join('+')) || null;

export function createMerge(level, recipes) {
  return { board: level.board.slice(), target: level.target, movesLeft: level.moves, book: recipeBook(recipes), status: 'playing', reason: '', log: [] };
}

/** { t: 'merge', a, b } (board indexes): the item at b becomes the result, a empties. */
export function actMerge(st, x) {
  if (st.status !== 'playing' || x.t !== 'merge' || x.a === x.b) return false;
  const A = st.board[x.a]; const B = st.board[x.b];
  if (!A || !B) return false;
  const out = mergeOf(st.book, A, B);
  if (!out) { st.log.push({ t: 'nope', a: A, b: B }); return false; }
  st.board[x.b] = out; st.board[x.a] = null;
  st.movesLeft--;
  st.log.push({ t: 'made', out });
  if (st.board.includes(st.target)) { st.status = 'won'; st.reason = 'goal'; }
  else if (st.movesLeft <= 0 || !anyMerge(st)) { st.status = 'lost'; st.reason = st.movesLeft <= 0 ? 'time' : 'stuck'; }
  return true;
}

function anyMerge(st) {
  const items = st.board.filter(Boolean);
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (mergeOf(st.book, items[i], items[j])) return true;
  return false;
}

/** Breadth-first: the shortest list of merges (as item pairs) that makes the target, or null; and how many first merges cannot win. */
export function solveMerge(level, recipes) {
  const book = recipeBook(recipes);
  const key = (bag) => bag.slice().sort().join(',');
  const start = level.board.slice();
  const win = (bag) => bag.includes(level.target);
  const canWin = (bag, moves) => {
    const seen = new Set([key(bag)]);
    let frontier = [{ bag, path: [] }];
    for (let d = 0; d <= moves; d++) {
      const next = [];
      for (const { bag: b, path } of frontier) {
        if (win(b)) return path;
        if (d === moves) continue;
        for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
          const out = mergeOf(book, b[i], b[j]);
          if (!out) continue;
          const nb = b.filter((_, k) => k !== i && k !== j).concat(out);
          const k = key(nb);
          if (seen.has(k)) continue;
          seen.add(k); next.push({ bag: nb, path: [...path, [b[i], b[j]]] });
        }
      }
      frontier = next;
    }
    return null;
  };
  const path = canWin(start, level.moves);
  // First merges that lose: every distinct first merge after which the target can no longer be made.
  let losing = 0; let firsts = 0; const tried = new Set();
  for (let i = 0; i < start.length; i++) for (let j = i + 1; j < start.length; j++) {
    const out = mergeOf(book, start[i], start[j]);
    const id = [start[i], start[j]].sort().join('+');
    if (!out || tried.has(id)) continue;
    tried.add(id); firsts++;
    const nb = start.filter((_, k) => k !== i && k !== j).concat(out);
    if (!canWin(nb, level.moves - 1)) losing++;
  }
  return { path, firsts, losing };
}

/** Plays a solution written as item pairs ([["stick","stick"], ...]) on a fresh board. */
export function replayMerge(level, recipes, pairs) {
  const st = createMerge(level, recipes);
  for (const [a, b] of pairs) {
    const i = st.board.indexOf(a);
    const j = st.board.findIndex((x, k) => x === b && k !== i);
    if (i < 0 || j < 0) break;
    actMerge(st, { t: 'merge', a: i, b: j });
  }
  return st;
}
