export function answerFor(row) {
  return row.official_ssc_answer ?? row.independently_derived_answer;
}
export function isPractisable(row) {
  return row.content_publishable === true && row.scored_practice_eligible === true &&
    Boolean(row.question_text) && Array.isArray(row.options) && row.options.length === 4 &&
    row.options.every(option => typeof option === "string" && option.trim()) &&
    Number.isInteger(answerFor(row)) && answerFor(row) >= 1 && answerFor(row) <= 4;
}
export function selectQuestions(rows, count, {chapter = "", revision = null, random = Math.random} = {}) {
  const available = rows.filter(row => isPractisable(row) && (!chapter || row.chapter_id === chapter) &&
    (!revision || revision.has(row.question_id)));
  for (let i = available.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }
  return available.slice(0, Math.max(0, count));
}
export function scoreSession(rows, answers, correctPoints, penalty) {
  const results = rows.map(row => {
    const selected = answers[row.question_id] ?? null;
    const correct = answerFor(row);
    return {row, selected, correct, status: selected === null ? "unanswered" : selected === correct ? "correct" : "wrong"};
  });
  const correct = results.filter(r => r.status === "correct").length;
  const wrong = results.filter(r => r.status === "wrong").length;
  return {correct, wrong, unanswered: results.length - correct - wrong,
    accuracy: correct + wrong ? correct / (correct + wrong) : null,
    points: correct * correctPoints - wrong * penalty, results};
}
