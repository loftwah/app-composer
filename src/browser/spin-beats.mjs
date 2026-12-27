// Two bars of sixteenths. Indices match the finger positions in both kits.
export const grooves = {
  'Boom Bap': {
    bpm: 92, swing: 0.16,
    hits: [
      [0, 6, 10, 16, 19, 22, 26, 30],
      [4, 12, 20, 28],
      [0, 2, 4, 6, 8, 10, 12, 16, 18, 20, 22, 24, 26, 28, 30],
      [14], [12, 28], [7, 23, 27], [31],
    ],
  },
  Trap: {
    bpm: 140, swing: 0,
    hits: [
      [0, 6, 11, 16, 19, 22, 29],
      [8, 24, 31],
      [0, 2, 4, 6, 7, 8, 10, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 27, 28, 30],
      [4, 20], [8, 24], [], [0, 16], [29],
    ],
  },
};

// Build once on the audio sample grid. Wrap tails into the next bar so
// the loop boundary stays seamless even if the main thread is busy.
export function renderBeat(audio, groove, clips) {
  const rate = clips[0].sampleRate;
  const step = rate * 60 / groove.bpm / 4;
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
