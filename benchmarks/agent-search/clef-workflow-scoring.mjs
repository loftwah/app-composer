export const armNames = ['llama-two-turn', 'clef-flash', 'clef', 'first-result', 'llama-one-turn'];

export function score(row, fixture) {
  const citation = row.source === fixture.source;
  const facts = fixture.source ? fixture.facts.every((pattern) => new RegExp(pattern, 'i').test(row.answer)) : row.answer === '';
  return { citation, facts, correct: !row.failed && citation && facts };
}
