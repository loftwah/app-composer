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
