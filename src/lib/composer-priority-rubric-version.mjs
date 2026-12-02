export const rubricVersion = "mission-2026-11-28.1-priorities-2026-12-02.2";

const maximumAgeMs = 14 * 86_400_000;

/**
 * @param {string} evaluatedAt
 * @param {string} now
 */
export function priorityEvaluationAge(evaluatedAt, now) {
  const age = Date.parse(now) - Date.parse(evaluatedAt);
  if (!Number.isFinite(age) || age < 0) return "invalid-date";
  return age > maximumAgeMs ? "expired" : "current";
}
