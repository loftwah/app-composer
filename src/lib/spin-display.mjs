import { spinOrigin } from './spin-origin.mjs';

/** @param {string | URL} value @param {boolean} slots */
export function displayUrl(value, slots) {
  const url = new URL(value, spinOrigin);
  if (slots) url.searchParams.set('display', 'slots');
  else url.searchParams.delete('display');
  return url.href;
}

/** @param {object} config */
export function spinTemplate(config, slots = false) {
  return displayUrl('/#' + new URLSearchParams({ wheel: JSON.stringify(config) }), slots);
}

export const reelStops = [0.62, 0.8, 1];
/** @param {number} index @param {number} count */
export const wrapReel = (index, count) => ((index % count) + count) % count;

/** @param {number} column @param {number} size @param {number} from @param {number} target @param {number} progress */
export function reelPosition(column, size, from, target, progress, boost = 0) {
  const start = from < 0 ? column % size : from;
  const t = Math.max(0, Math.min(1, progress / reelStops[column]));
  if (t === 1) return target;
  const distance = 8 + column * 3 + boost;
  const steps = distance + wrapReel(start - distance - target, size);
  const brake = Math.min(1, t / 0.92);
  const eased = brake * brake * (3 - 2 * brake);
  const bounce = t > 0.92 ? 0.055 * Math.sin(((t - 0.92) * Math.PI) / 0.08) : 0;
  return start - steps * eased - bounce;
}
