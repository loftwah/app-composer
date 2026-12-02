export const prioritySourceQueryLimit = 120;

export function normalizePrioritySourceQuery(value: string) {
  // Quotes, escapes and invisible control characters must not escape the
  // literal query or turn any part of it into a GitHub search qualifier.
  return value.normalize("NFKC").replace(/["\\\p{Cc}\p{Cf}]/gu, " ")
    .trim().replace(/\s+/gu, " ").slice(0, prioritySourceQueryLimit).trim();
}
