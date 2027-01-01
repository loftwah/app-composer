import { canonicalBenchmarkReport, benchmarkReportHash, MAX_REPORT_BYTES } from './benchmark-report.ts';
export { canonicalBenchmarkReport, benchmarkReportHash } from './benchmark-report.ts';
import { z } from 'zod';

const MAX_CHECKS = 1000;
const id = z.string().min(1).max(200);
const name = z.string().min(1).max(300);
const check = z.object({
  id,
  name,
  module: id.optional(),
  status: z.enum(['pass', 'fail', 'blocked']),
  detail: z.string().max(8000),
});
const receipt = z.strictObject({
  id: z.uuid(),
  verification: z.literal('owner-imported'),
  importedAt: z.iso.datetime(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
const nativeResult = z.object({
  source: z.string().regex(/^(?:[a-f0-9]{40}|unknown)$/),
  generatedAt: z.iso.datetime(),
  suites: z.array(z.object({
    id,
    name,
    durationMs: z.number().finite().nonnegative().optional(),
    checks: z.array(check).min(1).max(MAX_CHECKS),
  })).min(1).max(100),
  pack: z.object({ id }).optional(),
});

/** Inspect the native runner's data without trusting file totals or running a suite. */
export function parseLocalBenchmarkResult(data: unknown) {
  const { source, generatedAt, suites, pack } = nativeResult.parse(data);
  const totals = { checks: 0, pass: 0, fail: 0, blocked: 0 };
  for (const suite of suites) {
    totals.checks += suite.checks.length;
    for (const check of suite.checks) totals[check.status] += 1;
  }
  if (totals.checks > MAX_CHECKS) throw new RangeError('Too many benchmark checks');
  const result: {
    source: string; generatedAt: string; packId?: string;
    suites: typeof suites; totals: typeof totals; privateRun?: z.infer<typeof receipt>;
  } = { source, generatedAt, packId: pack?.id, suites, totals };
  return result;
}

export async function readPortableBenchmark(data: unknown) {
  const result = parseLocalBenchmarkResult(data);
  if (data && typeof data === 'object' && 'privateRun' in data) {
    const record = receipt.parse(data.privateRun);
    const raw = JSON.stringify(canonicalBenchmarkReport(result));
    if (new TextEncoder().encode(raw).length > MAX_REPORT_BYTES || record.sha256 !== await benchmarkReportHash(raw))
      throw new Error('The report does not match its saved receipt.');
    result.privateRun = record;
  }
  return result;
}
