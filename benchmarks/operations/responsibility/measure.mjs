// Consent and redaction happen before local entry. Never combine this data with public receipts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function score(row) {
  assert.equal(row.consent, true);
  assert.ok(['complete', 'failed', 'abandoned'].includes(row.outcome));
  assert.ok(['copy', 'inventory', 'kit'].includes(row.method));
  assert.ok(['clean', 'stale'].includes(row.scenario));
  const totals = { active: 0, review: 0, rework: 0, work: 0, interruption: 0 };
  let cursor = 0;
  for (const [start, end, activity] of row.seconds) {
    assert.ok(['work', 'review', 'rework', 'interruption'].includes(activity));
    assert.ok(Number.isFinite(start) && start >= cursor && end > start && Number.isFinite(end));
    totals[activity] += end - start;
    totals.active += end - start;
    cursor = end;
  }
  if (row.outcome === 'complete') assert.ok(totals.active > 0);
  for (const field of ['switches', 'decisions', 'approvals', 'unresolved', 'costMicroUSD', 'wrongVersions', 'retries']) {
    assert.ok(Number.isSafeInteger(row[field]) && row[field] >= 0, field);
    totals[field] = row[field];
  }
  assert.ok(row.recoverySeconds === null || (Number.isFinite(row.recoverySeconds) && row.recoverySeconds >= 0));
  if (row.outcome === 'complete') assert.notEqual(row.recoverySeconds, null);
  return { ...totals, recoverySeconds: row.recoverySeconds, outcome: row.outcome };
}

// Each pair is one operator and one scenario. A missing or failed side stays visible.
export function compare(pairs) {
  return pairs.map(pair => {
    assert.ok(pair.length === 1 || pair.length === 2);
    assert.equal(new Set(pair.map(row => row.scenario)).size, 1);
    assert.equal(new Set(pair.map(row => row.method)).size, pair.length);
    const arms = Object.fromEntries(pair.map(row => [row.method, score(row)]));
    const comparator = arms.copy ?? arms.inventory;
    if (pair.length === 2) assert.ok(arms.kit);
    const paired = comparator?.outcome === 'complete' && arms.kit?.outcome === 'complete';
    return {
      scenario: pair[0].scenario,
      arms,
      kitMinusComparatorActiveSeconds: paired ? arms.kit.active - comparator.active : null,
    };
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(compare(JSON.parse(readFileSync(0, 'utf8'))), null, 2));
}
