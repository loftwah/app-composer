import { restoreOrder } from './spin-order.mjs';

// A portable snapshot of a local draw. A checksum detects damaged files,
// not who made the draw or whether a particular result was fair.
export const orderFileVersion = 'spin.draw/1';
export const orderFileLimit = 128 * 1024;
const encoder = new TextEncoder();

/** @param {import('./spin-order.mjs').Draw} draw */
async function checksum(draw) {
  const bytes = encoder.encode(JSON.stringify([orderFileVersion, draw]));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** @param {unknown} state */
export async function writeOrderFile(state, rosterOnly = false) {
  const draw = restoreOrder(state);
  if (!draw) throw Error('Check the draw before saving it.');
  if (rosterOnly) draw.picks = [];
  return JSON.stringify({ version: orderFileVersion, draw, checksum: await checksum(draw) }, null, 2);
}

/** @param {Blob} file */
export async function readOrderFile(file) {
  if (file.size > orderFileLimit) throw Error('Choose a Spin draw file under 128 KB.');
  let value;
  try {
    value = JSON.parse(await file.text());
  } catch {
    throw Error('Can’t read this file. Choose the JSON file from Draw files.');
  }
  if (value?.version !== orderFileVersion)
    throw Error('Choose a Spin draw file from Draw files. A text result can’t resume a draw.');
  const draw = restoreOrder(value.draw);
  if (!draw || (await checksum(draw)) !== value.checksum)
    throw Error('This draw is damaged or has changed. Try the original file.');
  return draw;
}
