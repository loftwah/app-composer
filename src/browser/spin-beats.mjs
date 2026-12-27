import { kits } from '../lib/spin-kits.mjs';
// Two bars of sixteenths. Indices match the finger positions in all kits.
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

// Build once on the audio sample grid. Wrap tails into the next bar so
// the loop boundary stays seamless even if the main thread is busy.
export function renderBeat(audio, groove, clips) {
  const rate = clips[0].sampleRate;
  const step = (rate * 60) / groove.bpm / 4;
  const loop = audio.createBuffer(1, Math.round(step * 32), rate);
  const out = loop.getChannelData(0);
  groove.hits.forEach((steps, pad) => {
    const data = clips[pad].getChannelData(0);
    for (const n of steps) {
      const offset = Math.round((n + (n % 2) * groove.swing) * step);
      const level = pad === 2 ? (n % 4 ? 0.36 : 0.56) : 0.42;
      for (let i = 0; i < data.length; i++) out[(offset + i) % out.length] += data[i] * level;
    }
  });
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
};
for (const [name, pattern] of Object.entries(patterns)) {
  const [, , , , bpm, swing] = kits[name];
  const hits = pattern.map((steps) => [...steps, ...steps.map((n) => n + 16)]);
  hits[1].push(30);
  grooves[name] = { bpm, swing, hits };
}
