import { openSpinMode } from './spin-protocol.mjs';

export const historyFormat = 'open-rows-v1';

// Only the open tally shares one eligibility list across every round.
// Keep legacy clients, fixed series and small responses on the original wire format.
/**
 * @typedef {import('./spin-protocol.mjs').SpinRound & {at: string}} PlayedRound
 * @typedef {{config: import('./spin-protocol.mjs').SpinConfig, status: string, revision: number}} History
 * @typedef {{format: string, eligible: number[], rows: [number, number, string][]}} PackedRounds
 */
/**
 * @template {History & {rounds: PlayedRound[]}} T
 * @param {T} session
 * @param {string | null} requested
 */
export function encodeSpinHistory(session, requested) {
  const { config, rounds } = session;
  if (requested !== historyFormat || config.bestOf !== openSpinMode || rounds.length < 64) return session;
  const { eligible } = rounds[0];
  if (!rounds.every(round => round.eligible === eligible && round.tieBreak === false)) return session;
  /** @type {PackedRounds["rows"]} */
  const rows = rounds.map(({ index, winner, at }) => [index, winner, at]);
  return { ...session, rounds: { format: historyFormat, eligible, rows } };
}

// Restore the receipt before display, verification or download. Keep the original
// indices and eligibility values so verification still sees any discrepancies.
/** @template {History & {rounds: PlayedRound[] | PackedRounds}} T
 * @param {T} session
 */
export function decodeSpinHistory(session) {
  const { rounds } = session;
  if (Array.isArray(rounds)) return session;
  const invalid = () => new Error('Invalid spin history.');
  if (session.config.bestOf !== openSpinMode || rounds?.format !== historyFormat ||
      !Array.isArray(rounds.eligible) || rounds.eligible.length !== session.config.entries.length ||
      !Array.isArray(rounds.rows) || rounds.rows.length + Number(session.status !== 'open') !== session.revision)
    throw invalid();
  return {
    ...session,
    rounds: rounds.rows.map(row => {
      if (!Array.isArray(row) || row.length !== 3) throw invalid();
      const [index, winner, at] = row;
      if (!Number.isSafeInteger(index) || !Number.isSafeInteger(winner) ||
          winner < 0 || winner >= rounds.eligible.length || typeof at !== 'string') throw invalid();
      return { index, winner, eligible: rounds.eligible, tieBreak: false, at };
    }),
  };
}
