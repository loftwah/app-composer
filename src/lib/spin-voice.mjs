
/**
 * @typedef {{max?: number, source?: unknown, layers?: Voice[], rr?: Voice[], gain?: number, velocityCurve?: number, category?: string}} Voice
 * @typedef {Voice | {index: number} | (Voice & {kit: string}) | null | undefined} Pad
 * @param {Pad} pad
 */
export function padVariants(pad) {
  if (!pad || 'index' in pad || 'kit' in pad && !pad.source) return [];
  const out = [];
  if (!('kit' in pad) || pad.source) out.push(pad);
  for (const layer of pad.layers ?? []) out.push(layer);
  for (const variant of pad.rr ?? []) out.push(variant);
  return out;
}

/** @param {Pad} pad */
export function allVoices(pad) {
  if (!pad || 'index' in pad) return [];
  if ('kit' in pad) return [pad];
  return [pad, ...(pad.layers ?? []), ...(pad.rr ?? [])];
}

/** @param {Pad} pad */
export function chooseVariant(pad, level = 1, strike = 0) {
  if (!pad || 'index' in pad || 'kit' in pad) return pad;
  let base = pad;
  if (pad.layers?.length) {
    const layer = pad.layers.find((entry) => level <= (entry.max ?? 1));
    if (layer) base = layer;
  }
  const rr = base === pad ? pad.rr : base.rr;
  if (rr?.length) {
    const pool = [base, ...rr];
    const index = Math.abs(Math.trunc(Number(strike) || 0)) % pool.length;
    return pool[index];
  }
  return base;
}

/** @param {Voice | null | undefined} pad */
export function velocityGain(pad, level = 1) {
  const v = Math.min(1, Math.max(0, Number(level) || 0));
  const curve = Number(pad?.velocityCurve ?? 1.18);
  return Math.pow(v, curve);
}

/** @param {(Voice & {category: string}) | null | undefined} pad */
export function padMixGain(pad, fallback = 0.8) {
  if (!pad) return fallback;
  const base = pad.gain ?? 1;
/** @type {Record<string, number>} */
  const byCategory = {
    kick: 1,
    snare: 0.92,
    clap: 0.86,
    hat: 0.58,
    'open-hat': 0.52,
    perc: 0.66,
    rim: 0.68,
    shaker: 0.55,
    clave: 0.64,
    tom: 0.82,
    bass: 0.84,
    crash: 0.56,
    ride: 0.54,
    bell: 0.64,
    fx: 0.62,
    texture: 0.55,
  };
  return base * (byCategory[pad.category] ?? fallback);
}
