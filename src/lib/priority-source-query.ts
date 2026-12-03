export const prioritySourceQueryLimit = 120;
export const prioritySourceMaxPage = 1000;

export function normalizePrioritySourceQuery(value: string) {
  // Quotes, escapes and invisible control characters must not escape the
  // literal query or turn any part of it into a GitHub search qualifier.
  return value.normalize("NFKC").replace(/["\\\p{Cc}\p{Cf}]/gu, " ")
    .trim().replace(/\s+/gu, " ").slice(0, prioritySourceQueryLimit).trim();
}

export function prioritySourceIssueNumber(query: string) {
  return /^#?([1-9]\d{0,7})$/.exec(query)?.[1];
}

export function linkedPrioritySourceQuery(params: URLSearchParams, repository: string) {
  const repositories = params.getAll("repo");
  const issues = params.getAll("issue");
  if (repositories.length !== 1 || repositories[0] !== repository || issues.length !== 1) return "";
  const number = prioritySourceIssueNumber(issues[0]);
  return number ? "#" + number : "";
}
