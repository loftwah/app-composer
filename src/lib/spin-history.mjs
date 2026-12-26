import { openSpinMode } from './spin-protocol.mjs';

export const historyFormat = 'open-rows-v1';

// Only the open tally shares one eligibility list across every round.
// Keep legacy clients, fixed series and small responses on the original wire format.
export function encodeSpinHistory(session, requested) {
  const { config, rounds } = session;
  if (requested !== historyFormat || config.bestOf !== openSpinMode || rounds.length < 64) return session;
  const { eligible } = rounds[0];
  if (!rounds.every(round => round.eligible === eligible && round.tieBreak === false)) return session;
  const rows = rounds.map(({ index, winner, at }) => [index, winner, at]);
  return { ...session, rounds: { format: historyFormat, eligible, rows } };
}

// Restore the receipt before display, verification or download. Keep the original
// indices and eligibility values so verification still sees any discrepancies.
export function decodeSpinHistory(session) {
  const { rounds } = session;
  if (Array.isArray(rounds)) return session;
  if (session.config.bestOf !== openSpinMode || rounds?.format !== historyFormat ||
      !Array.isArray(rounds.eligible) || !Array.isArray(rounds.rows)) throw new Error('Invalid spin history.');
  return {
    ...session,
    rounds: rounds.rows.map(([index, winner, at]) => ({
      index, winner, eligible: rounds.eligible, tieBreak: false, at,
    })),
  };
}
