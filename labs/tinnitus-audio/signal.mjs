export const previewSeconds = 4;
export const peakCeiling = 0.02;

export const textures = Object.freeze({
  rain: Object.freeze({ name: "Distant rain", low: 230, high: 1100, slow: 0.58, fast: 0.42 }),
  breeze: Object.freeze({ name: "Soft breeze", low: 105, high: 540, slow: 0.82, fast: 0.18 }),
  fan: Object.freeze({ name: "Quiet fan texture", low: 155, high: 720, slow: 0.70, fast: 0.30 }),
});

/** Finite, deterministic noise textures. Output amplitude is digital full-scale, not sound pressure. */
export function makeTexture(id, sampleRate) {
  if (!Object.hasOwn(textures, id)) throw new RangeError("Unknown sound");
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000) {
    throw new RangeError("Unsupported sample rate");
  }
  const texture = textures[id];
  const samples = new Float32Array(previewSeconds * sampleRate);
  const slowMix = 1 - Math.exp(-2 * Math.PI * texture.low / sampleRate);
  const fastMix = 1 - Math.exp(-2 * Math.PI * texture.high / sampleRate);
  const rampFrames = Math.round(0.22 * sampleRate);
  let seed = 217543;
  let slow = 0;
  let fast = 0;
  let dc = 0;
  let peak = 0;
  const dcMix = 1 - Math.exp(-2 * Math.PI * 45 / sampleRate);

  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const input = seed / 2147483648 - 1;
    slow += (input - slow) * slowMix;
    fast += (input - fast) * fastMix;
    const mixed = slow * texture.slow + fast * texture.fast;
    dc += (mixed - dc) * dcMix;
    const progress = Math.min(1, i / rampFrames, (samples.length - 1 - i) / rampFrames);
    const envelope = (1 - Math.cos(Math.PI * progress)) / 2;
    samples[i] = (mixed - dc) * envelope;
    peak = Math.max(peak, Math.abs(samples[i]));
  }

  // Leave a margin for rounding in the sample buffer.
  const level = peakCeiling * 0.98 / peak;
  for (let i = 0; i < samples.length; i++) samples[i] *= level;
  return samples;
}

export function preferenceNote(first, second, preference) {
  const choices = {
    a: "A was more comfortable in this brief comparison.",
    b: "B was more comfortable in this brief comparison.",
    neither: "Neither felt suitable.",
    unsure: "I’m unsure.",
    skip: "Skipped.",
  };
  if (![first, second].every((id) => Object.hasOwn(textures, id)) || !Object.hasOwn(choices, preference)) {
    throw new RangeError("Unknown comparison");
  }
  return [
    "Tinnitus Lab · sound preference bench",
    `A: ${textures[first].name}`,
    `B: ${textures[second].name}`,
    `Observation: ${choices[preference]}`,
    "Playback level was not measured by this app. This note records a preference, not a hearing result.",
  ].join("\n");
}
