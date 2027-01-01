import { canonicalBenchmarkReport, MAX_PORTABLE_BYTES, MAX_REPORT_BYTES } from './benchmark-report.ts';
import type { parseLocalBenchmarkResult } from './benchmark-local-result.ts';

type LocalResult = ReturnType<typeof parseLocalBenchmarkResult>;
export const LOCAL_BENCHMARK_STORAGE_KEY = 'composer:benchmarks:local-result:v1';
export const MAX_LOCAL_BENCHMARK_BYTES = MAX_REPORT_BYTES;

function checkSize(raw: string, limit = MAX_LOCAL_BENCHMARK_BYTES) {
  if (raw.length > limit ||
      new TextEncoder().encode(raw).length > limit) {
    throw new RangeError('The saved result exceeds the local file limit.');
  }
}

export async function readSavedLocalBenchmark(storage: Storage) {
  const raw = storage.getItem(LOCAL_BENCHMARK_STORAGE_KEY);
  if (raw === null) return null;
  checkSize(raw, MAX_PORTABLE_BYTES);
  const { readPortableBenchmark } = await import('./benchmark-local-result.ts');
  const result = await readPortableBenchmark(JSON.parse(raw));
  if (!result.privateRun) checkSize(raw);
  return result;
}

export function saveLocalBenchmark(storage: Storage, result: LocalResult) {
  const raw = JSON.stringify({ ...canonicalBenchmarkReport(result), privateRun: result.privateRun });
  checkSize(raw, result.privateRun ? MAX_PORTABLE_BYTES : MAX_REPORT_BYTES);
  storage.setItem(LOCAL_BENCHMARK_STORAGE_KEY, raw);
}
