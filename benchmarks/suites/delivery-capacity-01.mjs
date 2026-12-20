import fixture from '../delivery-capacity/events.json' with { type: 'json' };
import { readFile } from 'node:fs/promises';

export const id = 'delivery-capacity-01';
export const name = 'Workshop review evidence and tenant retries';
function project(key) {
  return fixture.cases.map(({ rows }) => {
    const seen = new Set();
    return rows.reduce((sum, [tenant, event, amount]) => {
      const value = key?.(tenant, event);
      if (key && seen.has(value)) return sum;
      seen.add(value);
      return sum + amount;
    }, 0);
  });
}
export async function run() {
  const expected = fixture.cases.map((test) => test.expected);
  const checks = [
    ['raw', 'Adding every event counts retries twice', undefined, 3],
    ['global', 'Using event IDs alone drops work from a second tenant', (_, event) => event, 3],
    [
      'scoped',
      'Each tenant keeps one copy of each event',
      (tenant, event) => JSON.stringify([tenant, event]),
      5,
    ],
  ].map(([id, name, key, count]) => {
    const totals = project(key);
    const matches = totals.filter((n, i) => n === expected[i]).length;
    return {
      id,
      name,
      status: matches === count && expected.join(',') === '60,120,120,0,180' ? 'pass' : 'fail',
      detail: matches + '/5 matched the expected totals. Observed ' + totals.join(', ') + '.',
    };
  });
  const records = JSON.parse(await readFile(new URL('../delivery-capacity/paired.json', import.meta.url)));
  const rows = records.attempts;
  const valid =
    rows.length === 4 &&
    rows.map((r) => r.arm).join('') === 'ABBA' &&
    rows.every(
      (row, i) =>
        row.status === 'scored' &&
        row.normal.length >= 3 &&
        row.totalMs >= row.normalMs &&
        row.normalMs > 0 &&
        row.revision ===
          (i < 2 ? '7c00aff209d2395ad2e56168dfcdb5ea24c70ead' : '337452e7790447ddc488c66c2d81a5f5246db313') &&
        row.probe.draft === i >= 2 &&
        row.probe.keyboard === i >= 2 &&
        row.accepted === (i !== 1),
    );
  checks.push({
    id: 'paired-review',
    name: 'The recorded comparison distinguishes both historical builds',
    status: valid ? 'pass' : 'fail',
    detail: valid
      ? 'The original check accepted both builds. The added checks rejected the build with the lost draft and missing keyboard cue.'
      : 'Check the four browser receipts and the two pinned revisions.',
  });
  return checks;
}
