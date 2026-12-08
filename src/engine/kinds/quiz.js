// The quiz mechanic: the "only a genius can answer" choice quiz. A level is a few questions, each
// with two to four answers of which exactly one is right, and an explanation. A wrong answer loses
// the level (it restarts); the explanation is shown either way (FORMAT.md, "Quiz levels").

export function createQuiz(level) {
  return { questions: level.question, q: 0, status: 'playing', reason: '', answers: [] };
}

/** { t: 'answer', i } (0-based answer index). */
export function actQuiz(st, a) {
  if (st.status !== 'playing' || a.t !== 'answer') return false;
  const q = st.questions[st.q];
  if (!q || a.i < 0 || a.i >= q.answers.length) return false;
  st.answers.push(a.i);
  if (q.answers[a.i].right) {
    st.q++;
    if (st.q >= st.questions.length) { st.status = 'won'; st.reason = 'goal'; }
  } else { st.status = 'lost'; st.reason = 'wrong'; }
  return true;
}
