import type { PrivateBenchmarkSuite, PrivateBenchmarkSuiteSummary } from './benchmark-private-suites.ts';
import type { parseLocalBenchmarkResult } from './benchmark-local-result.ts';

export const MAX_REPORT_BYTES = 1024 * 1024;
export const MAX_PORTABLE_BYTES = MAX_REPORT_BYTES + 512;

export function canonicalBenchmarkReport({ source, generatedAt, suites, packId }: ReturnType<typeof parseLocalBenchmarkResult>) {
  return { source, generatedAt, suites, ...(packId ? { pack: { id: packId } } : {}) };
}

export async function benchmarkReportHash(raw: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function privateSuiteExportJson(
  selected: PrivateBenchmarkSuiteSummary,
  saved: PrivateBenchmarkSuite,
): Promise<string> {
  const raw = JSON.stringify(saved.definition);
  if (
    saved.id !== selected.id || saved.sha256 !== selected.sha256 ||
    (await benchmarkReportHash(raw)) !== selected.sha256
  ) throw new Error("This suite changed. Reopen project suites and select it again.");
  return raw;
}
