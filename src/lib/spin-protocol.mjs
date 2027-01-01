/**
 * @typedef {{question:string, entries:string[], bestOf:number}} SpinConfig
 * @typedef {{winner:number, index:number, eligible:number[], tieBreak:boolean}} SpinRound
 * @typedef {{version:string, id:string, status:string, seed:string, config:SpinConfig,
 *   rounds:SpinRound[], configHash:string, commitment:string, winner:number, totals:number[]}} SpinReceipt
 */
const bytes = new TextEncoder();
export const spinVersion = 'composer.spin/1';
export const spinLifetimeDays = 30;
export const spinChoiceLimit = 160;
export const openSpinMode = 0;
/** @param {number} bestOf */
export const spinModeLabel = bestOf => bestOf === openSpinMode ? 'Open tally' : bestOf === 1 ? 'Single spin' : `Best of ${bestOf}`;
export const spinIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const spinSecretPattern = /^[a-f0-9]{64}$/;
/** @param {ArrayBuffer|Uint8Array} buffer */
const hex = buffer => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
/** @param {string} value */
const digest = value => crypto.subtle.digest('SHA-256', bytes.encode(value)).then(hex);
export const randomSecret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
/** @param {string} value @param {string} id */
export const secretHash = (value, id) => digest(JSON.stringify(['spin-control-v1', id, value]));
/** @param {string} id @param {SpinConfig} config */
export const configHash = (id, config) => digest(JSON.stringify(
  [spinVersion, id, config.question, config.entries, config.bestOf],
));
/** @param {string} hash @param {string} seed */
export const seedCommitment = (hash, seed) => digest(JSON.stringify(['spin-commit-v1', hash, seed]));

/** @param {unknown} input */
export function validateSpinConfig(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { question, entries, bestOf } = /** @type {Record<string, unknown>} */ (input);
  /** @param {unknown} value */
  const clean = value => typeof value === 'string' ? value.normalize('NFC').trim() : '';
  /** @param {string} value */
  const plain = value => !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value);
  if (!Array.isArray(entries) || entries.length < 2 || entries.length > spinChoiceLimit ||
      typeof bestOf !== 'number' || !Number.isInteger(bestOf) || bestOf < 0 || bestOf > 21 || (bestOf !== openSpinMode && bestOf % 2 !== 1)) return null;
  const title = clean(question);
  const labels = Array.from(entries, clean);
  if (!title || title.length > 100 || !plain(title) ||
      labels.some(label => !label || label.length > 56 || !plain(label)) ||
      new Set(labels.map(label => label.toLocaleLowerCase('en-AU'))).size !== labels.length) return null;
  return { question: title, entries: labels, bestOf };
}

/** @param {SpinConfig} config @param {ReadonlyArray<{winner:number}>} rounds */
export function spinProgress(config, rounds, finished = false) {
  const totals = config.entries.map(() => 0);
  for (const round of rounds) totals[round.winner]++;
  const high = Math.max(...totals);
  const leaders = totals.map((_, index) => index).filter(index => totals[index] === high);
  const eligible = config.entries.map((_, index) => index);
  if (config.bestOf === openSpinMode) {
    return { totals, eligible, winner: finished && rounds.length && leaders.length === 1 ? leaders[0] : -1, tieBreak: false };
  }
  if (eligible.length === 2) {
    const winner = totals.findIndex(score => score > config.bestOf / 2);
    return { totals, eligible, winner, tieBreak: false };
  }
  const counted = rounds.length >= config.bestOf;
  return {
    totals,
    eligible: counted ? leaders : eligible,
    winner: counted && leaders.length === 1 ? leaders[0] : -1,
    tieBreak: counted && leaders.length > 1,
  };
}

/** @param {number} word @param {number} length */
export function unbiasedIndex(word, length) {
  const bound = 2 ** 32 - (2 ** 32 % length);
  return word < bound ? word % length : -1;
}

/** @param {string} seed */
const signingKey = seed => crypto.subtle.importKey('raw', bytes.encode(seed), {
  name: 'HMAC', hash: 'SHA-256',
}, false, ['sign']);

/** @param {CryptoKey} key @param {string} hash @param {number} index @param {number[]} eligible @param {boolean} tieBreak */
async function deriveRound(key, hash, index, eligible, tieBreak) {
  for (let retry = 0; retry < 64; retry++) {
    const message = bytes.encode(JSON.stringify(['spin-round-v1', hash, index, retry]));
    const word = new DataView(await crypto.subtle.sign('HMAC', key, message)).getUint32(0);
    const selected = unbiasedIndex(word, eligible.length);
    if (selected >= 0) return { index, winner: eligible[selected], eligible, tieBreak };
  }
  throw new Error('The draw could not be derived.');
}

/** @param {string} seed @param {string} hash @param {SpinConfig} config @param {SpinRound[]} rounds */
export async function spinRound(seed, hash, config, rounds) {
  const { winner, eligible, tieBreak } = spinProgress(config, rounds);
  if (winner >= 0) throw new Error('The series is complete.');
  return deriveRound(await signingKey(seed), hash, rounds.length, eligible, tieBreak);
}

/** @param {string} seed @param {string} hash @param {string[]} entries @param {number} index */
export async function spinOpenRound(seed, hash, entries, index) {
  return deriveRound(await signingKey(seed), hash, index, entries.map((_, choice) => choice), false);
}

/** @param {SpinReceipt} receipt @param {AbortSignal} [signal] */
export async function verifySpin(receipt, signal) {
  if (receipt?.version !== spinVersion || typeof receipt.id !== 'string' || !spinIdPattern.test(receipt.id) ||
      !['completed', 'abandoned'].includes(receipt.status) ||
      typeof receipt.seed !== 'string' || !spinSecretPattern.test(receipt.seed) || !Array.isArray(receipt.rounds)) return false;
  const config = validateSpinConfig(receipt.config);
  if (!config || JSON.stringify(config) !== JSON.stringify(receipt.config)) return false;
  const open = config.bestOf === openSpinMode;
  if (!open && receipt.rounds.length > 22) return false;
  if (receipt.status === 'completed' && !receipt.rounds.length) return false;
  const hash = await configHash(receipt.id, config);
  if (hash !== receipt.configHash || await seedCommitment(hash, receipt.seed) !== receipt.commitment) return false;
  const key = await signingKey(receipt.seed);
  const eligibleOpen = config.entries.map((_, index) => index);
  /** @type {SpinRound[]} */
  const replay = [];
  // Open tallies have the same eligible entries each round. Bound the
  // outstanding work and still compare every round in its original order.
  const batchSize = 32;
  let batch;
  for (const stored of receipt.rounds) {
    signal?.throwIfAborted();
    const progress = open ? { winner: -1, eligible: eligibleOpen, tieBreak: false } : spinProgress(config, replay);
    if (progress.winner >= 0) return false;
    const index = replay.length;
    if (open && receipt.rounds.length >= batchSize && index % batchSize === 0) {
      batch = await Promise.all(Array.from(
        { length: Math.min(batchSize, receipt.rounds.length - index) },
        (_, offset) => deriveRound(key, hash, index + offset, eligibleOpen, false),
      ));
      signal?.throwIfAborted();
    }
    const expected = batch ? batch[index % batchSize] :
      await deriveRound(key, hash, index, progress.eligible, progress.tieBreak);
    if (!stored || stored.index !== expected.index || stored.winner !== expected.winner ||
        stored.tieBreak !== expected.tieBreak ||
        JSON.stringify(stored.eligible) !== JSON.stringify(expected.eligible)) return false;
    replay.push(expected);
  }
  const completed = receipt.status === 'completed';
  const progress = spinProgress(config, replay, completed);
  return receipt.winner === progress.winner &&
    JSON.stringify(receipt.totals) === JSON.stringify(progress.totals) &&
    (open || completed === (progress.winner >= 0));
}
