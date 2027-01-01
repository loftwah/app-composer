import { openSpinMode, spinProgress, spinSecretPattern, spinVersion, verifySpin } from './spin-protocol.mjs';

/** @param {Pick<Blob, 'size' | 'text'>} file @param {string} [original] @param {AbortSignal} [signal] */
export async function inspectRecord(file, original = '', signal) {
  const code = original.trim().toLowerCase();
  if (code && !spinSecretPattern.test(code)) return { state: 'code' };
  if (file.size > 8 * 1024 * 1024) return { state: 'size' };
  let record;
  try {
    record = JSON.parse(await file.text());
  } catch {
    return { state: 'file' };
  }
  if (record?.version !== spinVersion || !Array.isArray(record.rounds)) return { state: 'file' };
  if (record.status === 'open') return { state: 'open' };
  if (code && code !== record.commitment) return { state: 'different' };
  const rounds = record.rounds.length;
  const extra = record.status === 'abandoned' || record.config?.bestOf === openSpinMode;
  if (rounds > 10000) return { state: 'size' };
  if (record.revision !== rounds + Number(extra) || !await verifySpin(record, signal) ||
      record.tieBreak !== spinProgress(record.config, record.rounds).tieBreak) return { state: 'invalid' };
  return { state: code ? 'matched' : 'consistent', record };
}

/**
 * @param {string | undefined} build
 * @param {Pick<import('./spin-protocol.mjs').SpinReceipt, 'config' | 'rounds' | 'status' | 'totals'> & {revision: number, winner: number | null}} session
 * @param {unknown} animation
 * @param {unknown} example
 * @param {unknown} verification
 */
export function spinDiagnostics(build, session, animation, example, verification) {
  const { config, rounds, status, revision, winner, totals } = session;
  return {
    build, rules: spinVersion, example: Boolean(example), animation, verification,
    status, revision, bestOf: config.bestOf, entries: config.entries.length,
    equalWeights: true, spins: rounds.length, lastEligible: rounds.at(-1)?.eligible ?? [],
    winner, totals,
  };
}
