import { kits } from '../lib/spin-kits.mjs';
import { padMixGain, velocityGain } from '../lib/spin-voice.mjs';

export const grooves = {
  'Boom Bap': {
    bpm: 92,
    swing: 0.16,
    hits: [
      [0, 6, 10, 16, 19, 22, 26, 30],
      [4, 12, 20, 28],
      [0, 2, 4, 6, 8, 10, 12, 16, 18, 20, 22, 24, 26, 28, 30],
      [14],
      [12, 28],
      [7, 23, 27],
      [31],
    ],
  },
  Trap: {
    bpm: 140,
    swing: 0,
    hits: [
      [0, 6, 11, 16, 19, 22, 29],
      [8, 24, 31],
      [0, 2, 4, 6, 7, 8, 10, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 27, 28, 30],
      [4, 20],
      [8, 24],
      [],
      [0, 16],
      [29],
    ],
  },
};

function velocityFor(pad, padIndex, step) {
  const category = pad?.category;
  const hat = category === 'hat' || category === 'open-hat' || (!category && padIndex === 2);
  if (hat) return step % 4 === 0 ? 0.86 : step % 2 === 0 ? 0.68 : 0.5;
  if (category === 'kick' || (!category && padIndex === 0)) return step % 4 === 0 ? 0.96 : 0.85;
  if (category === 'snare' || (!category && padIndex === 1)) return 0.9;
  if (category === 'clap') return 0.78;
  if (['shaker', 'perc', 'rim', 'clave'].includes(category)) return step % 2 === 0 ? 0.72 : 0.58;
  return 0.8;
}

export function renderBeat(audio, groove, clips, options = {}) {
  const { pads = [], pick } = options;
  const rate = clips[0].sampleRate;
  const step = (rate * 60) / groove.bpm / 4;
  const loopLength = Math.round(step * 32);
  const loop = audio.createBuffer(1, loopLength, rate);
  const out = loop.getChannelData(0);
  if (!loopLength) return loop;

  const events = [];
  let order = 0;
  groove.hits.forEach((steps, padIndex) => {
    if (!steps?.length || !clips[padIndex]) return;
    const pad = pads[padIndex] ?? {};
    const clip = clips[padIndex];
    for (const n of steps) {
      const offset = Math.round((n + (n % 2) * groove.swing) * step);
      const level = velocityFor(pad, padIndex, n);
      let buffer = clip;
      if (pick) {
        const chosen = pick(padIndex, level, order, n);
        if (chosen) buffer = chosen;
      }
      events.push({ padIndex, pad, clip: buffer, offset: ((offset % loopLength) + loopLength) % loopLength, level, order });
      order++;
    }
  });
  events.sort((a, b) => a.offset - b.offset || a.order - b.order);

  const byGroup = new Map();
  for (const event of events) {
    const group = event.pad.choke;
    if (!group) continue;
    if (!byGroup.has(group)) byGroup.set(group, []);
    byGroup.get(group).push(event);
  }
  for (const event of events) {
    const group = event.pad.choke;
    if (!group) continue;
    const list = byGroup.get(group);
    const pos = list.indexOf(event);
    let nextOffset = list.length > 1 ? list[(pos + 1) % list.length].offset : event.offset + loopLength;
    if (pos === list.length - 1) nextOffset += loopLength;
    if (nextOffset <= event.offset) nextOffset += loopLength;
    event.cutoff = nextOffset - event.offset;
  }

  for (const event of events) {
    const { pad, clip, level } = event;
    const data = clip.getChannelData(0);
    const tune = Number(pad.tune ?? 0);
    const speed = 2 ** (tune / 12);
    const sourceLength = Math.min(data.length, Math.max(1, Math.round(data.length / speed)));
    const maxLength = Math.min(sourceLength, loopLength, event.cutoff ?? Infinity);
    if (maxLength <= 0) continue;
    const gain = velocityGain(pad, level) * padMixGain(pad, 0.75);
    const start = event.offset;
    const fade = Math.min(256, Math.max(1, Math.floor(maxLength / 4)));
    if (speed === 1) {
      for (let i = 0; i < maxLength; i++) {
        let sample = data[i] * gain;
        if (event.cutoff !== undefined && i >= maxLength - fade) {
          const u = (i - (maxLength - fade)) / fade;
          sample *= 0.5 * (1 + Math.cos(Math.PI * u));
        }
        out[(start + i) % loopLength] += sample;
      }
    } else {
      for (let i = 0; i < maxLength; i++) {
        const position = i * speed;
        const index = Math.floor(position);
        const frac = position - index;
        const a = data[index] ?? 0;
        const b = data[index + 1] ?? a;
        let sample = (a + (b - a) * frac) * gain;
        if (event.cutoff !== undefined && i >= maxLength - fade) {
          const u = (i - (maxLength - fade)) / fade;
          sample *= 0.5 * (1 + Math.cos(Math.PI * u));
        }
        out[(start + i) % loopLength] += sample;
      }
    }
  }

  const headroom = 0.94;
  for (let i = 0; i < loopLength; i++) {
    const x = out[i];
    const a = Math.abs(x);
    if (a < 0.55) out[i] = x * headroom;
    else out[i] = Math.sign(x) * (0.55 + (headroom - 0.55) * Math.tanh((a - 0.55) / (headroom - 0.55))) * headroom;
  }
  if (pads.length) {
    const block = 2205;
    let strongest = 0;
    const blocks = [];
    for (let i = 0; i + block <= loopLength; i += block) {
      let e = 0;
      for (let j = i; j < i + block; j++) e += out[j] * out[j];
      const r = Math.sqrt(e / block);
      blocks.push(r);
      if (r > strongest) strongest = r;
    }
    if (blocks.length) {
      const active = blocks.filter((r) => r >= strongest * 0.1);
      const rms = Math.sqrt(active.reduce((s, r) => s + r * r, 0) / Math.max(1, active.length)) || 1e-9;
      let gain = 10 ** (-15.5 / 20) / rms;
      let peak = 0;
      for (let i = 0; i < loopLength; i++) {
        out[i] *= gain;
        peak = Math.max(peak, Math.abs(out[i]));
      }
      if (peak > 0.84) {
        const scale = 0.84 / peak;
        for (let i = 0; i < loopLength; i++) out[i] *= scale;
      }
    }
  }
  return loop;
}

const patterns = {
  'Night Bus': [[0, 7, 10, 13], [8], [0, 2, 3, 6, 8, 10, 11, 14, 15], [5, 12], [8], [3, 9], [], [], [], [15]],
  'Block Party': [
    [0, 6, 9, 14],
    [4, 12],
    [0, 2, 4, 8, 10, 12],
    [7, 15],
    [12],
    [3, 10],
    [11],
    [5, 13],
    [],
    [],
    [1, 6],
    [],
    [9],
  ],
  'Jazz Club': [
    [0, 10],
    [4, 12, 15],
    [4, 12],
    [7],
    [],
    [9],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [6, 14],
    [0, 4, 7, 8, 12, 15],
  ],
  'Tape Room': [[0, 5, 7, 10], [4, 12], [0, 2, 4, 6, 8, 10, 12], [14], [], [3, 11], [], [], [15]],
  Carnival: [
    [0, 6, 10],
    [3, 7, 12],
    [0, 2, 4, 6, 8, 10, 12, 14],
    [15],
    [0, 3, 6, 10, 12],
    [4, 11],
    [8],
    [],
    [13],
    [5],
    [],
    [1, 9],
  ],
  Stomp: [[0, 2, 8, 10], [4, 12], [2, 6, 9, 14], [15], [7, 11], [], [0, 8]],
  'Acid House': [[0, 4, 8, 12], [4, 12], [2, 6, 10], [14], [4, 12], [], [], [], [], [], [], [3, 7, 11, 15]],
  Warehouse: [[0, 4, 8, 12], [12], [2, 6, 10, 14], [6], [], [3, 11], [], [], [], [15], [7]],
  Jungle: [[0, 7, 10], [4, 9, 12, 15], [0, 2, 4, 6, 8, 10, 12, 13, 14], [3], [], [11]],
  'Dusty Vinyl': [[0, 6, 10, 13], [4, 12], [0, 2, 5, 6, 8, 10, 12], [14], [], [7, 15]],
  'Miami Bass': [[0, 3, 6, 11, 14], [4, 12], [0, 2, 4, 6, 8, 9, 10, 12, 14], [7], [12], [], [0, 10]],
  'UK Garage': [[0, 6, 10], [4, 12], [2, 5, 7, 10, 13, 15], [14], [4], [3, 11]],
  'Dub Space': [[0, 10], [8], [2, 4, 6, 10, 12, 14], [15], [], [3, 11], [], [], [], [], [13]],
  'Neon Disco': [[0, 4, 8, 12], [4, 12], [0, 4, 8, 12], [2, 6, 10, 14], [12], [], [], [], [15]],
  'Bit Crush': [
    [0, 3, 8, 11],
    [4, 12],
    [0, 2, 5, 6, 8, 10, 13, 14],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [7, 15],
  ],
  Hardcore: [[0, 4, 8, 12], [4, 12, 15], [2, 6, 10, 13, 14, 15], [7], [12], [], [], [0], [], [], [11]],
  'Found Rhythm': [
    [0, 6, 10],
    [4, 12],
    [0, 2, 4, 6, 8, 10, 12, 14],
    [14],
    [12],
    [7, 11, 15],
    [15],
    [],
    [3, 11],
    [3],
    [6],
    [1, 5, 9, 13],
    [15],
    [],
    [],
    [8],
  ],
};
for (const [name, pattern] of Object.entries(patterns)) {
  const [, , , , bpm, swing] = kits[name];
  const hits = pattern.map((steps) => [...steps, ...steps.map((n) => n + 16)]);
  hits[1].push(30);
  grooves[name] = { bpm, swing, hits };
}
