// Eight-bar arrangements for the SP-16 transport. Each bar has a bass root,
// keyboard voicing, then small answering phrases in sixteenth-note positions.
export const backing = [
  {
    title: "Last tram to Coburg",
    style: "Soul",
    bpm: 86,
    bars: [
      [
        38,
        [53, 60, 64, 69],
        [
          [7, 76, 2],
          [10, 74, 4],
        ],
      ],
      [
        31,
        [53, 59, 64, 69],
        [
          [2, 71, 2],
          [5, 76, 3],
          [12, 69, 2],
        ],
      ],
      [36, [52, 59, 62, 67], []],
      [
        33,
        [55, 61, 65, 70],
        [
          [6, 73, 3],
          [11, 70, 1],
          [13, 67, 2],
        ],
      ],
      [
        38,
        [57, 60, 65, 76],
        [
          [3, 72, 3],
          [9, 69, 2],
        ],
      ],
      [
        34,
        [53, 60, 62, 69],
        [
          [6, 77, 2],
          [10, 76, 1],
          [12, 72, 3],
        ],
      ],
      [
        40,
        [55, 62, 65, 71],
        [
          [3, 74, 2],
          [7, 71, 4],
        ],
      ],
      [
        33,
        [55, 61, 65, 71],
        [
          [2, 70, 2],
          [6, 67, 2],
          [13, 73, 2],
        ],
      ],
    ],
    keys: [
      [0, 6],
      [9, 2],
      [14, 1],
    ],
    answer: [
      [2, 4],
      [8, 6],
    ],
    low: [
      [0, 0, 6],
      [7, 7, 2],
      [10, 12, 2],
      [13, 7, 2],
    ],
    tail: [
      [0, 0, 5],
      [6, 12, 3],
      [11, 7, 2],
      [15, -1, 1],
    ],
  },
  {
    title: "Loose change at the servo",
    style: "Dub",
    bpm: 112,
    bars: [
      [33, [52, 55, 60, 64], []],
      [
        33,
        [55, 60, 64, 71],
        [
          [0, 72, 2],
          [5, 71, 2],
          [8, 67, 3],
        ],
      ],
      [38, [53, 57, 60, 65], []],
      [
        31,
        [53, 59, 62, 67],
        [
          [4, 69, 1],
          [6, 71, 3],
          [13, 74, 1],
        ],
      ],
      [
        33,
        [55, 60, 64, 69],
        [
          [0, 76, 3],
          [7, 72, 4],
        ],
      ],
      [29, [52, 57, 60, 65], []],
      [
        38,
        [53, 60, 64, 69],
        [
          [2, 69, 3],
          [9, 72, 1],
          [12, 74, 2],
        ],
      ],
      [
        40,
        [56, 59, 62, 65],
        [
          [4, 71, 2],
          [7, 68, 4],
        ],
      ],
    ],
    keys: [
      [2, 1],
      [6, 1],
      [10, 1],
      [14, 1],
    ],
    answer: [
      [2, 1],
      [6, 1],
      [14, 1],
    ],
    low: [
      [0, 0, 5],
      [6, 7, 3],
      [10, 12, 2],
      [13, 7, 2],
    ],
    tail: [
      [0, 0, 3],
      [4, 0, 3],
      [9, 7, 4],
      [14, 12, 1],
    ],
  },
  {
    title: "West Gate at 3am",
    style: "Liquid",
    bpm: 174,
    bars: [
      [
        30,
        [52, 57, 61, 68],
        [
          [4, 73, 3],
          [10, 76, 6],
        ],
      ],
      [30, [52, 57, 61, 66], []],
      [
        38,
        [54, 57, 61, 64],
        [
          [3, 69, 2],
          [7, 73, 5],
        ],
      ],
      [35, [54, 57, 62, 66], [[6, 74, 6]]],
      [
        30,
        [57, 61, 64, 68],
        [
          [1, 80, 6],
          [9, 76, 3],
        ],
      ],
      [
        33,
        [56, 61, 64, 71],
        [
          [2, 73, 3],
          [6, 71, 8],
        ],
      ],
      [35, [54, 57, 61, 62], []],
      [
        37,
        [56, 59, 65, 68],
        [
          [5, 77, 4],
          [11, 73, 3],
        ],
      ],
    ],
    keys: [[0, 14]],
    answer: [
      [0, 6],
      [9, 5],
    ],
    low: [
      [0, 0, 11],
      [12, 12, 3],
    ],
    tail: [
      [0, 0, 6],
      [7, 7, 4],
      [12, 0, 3],
    ],
  },
];
const timbres = new WeakMap();
function waves(ctx) {
  if (!timbres.has(ctx)) {
    const make = (values) =>
      ctx.createPeriodicWave(
        new Float32Array(values.length),
        new Float32Array(values),
      );
    timbres.set(ctx, {
      bass: make([0, 1, 0.38, 0.14, 0.06, 0.03]),
      piano: make([0, 1, 0.19, 0.09, 0.037, 0.061, 0.014, 0.006]),
      reed: make([0, 1, 0.085, 0.27, 0.045, 0.08, 0.01, 0.021]),
      cloud: make([0, 1, 0.31, 0.068, 0.06, 0.02, 0.022, 0.015, 0.009]),
    });
  }
  return timbres.get(ctx);
}
export class Band {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.output = output;
  }
  mix(index, volume) {
    const ctx = this.ctx;
    if (this.index !== index) {
      this.stop();
      this.index = index;
    }
    if (!backing[index]) return;
    if (!this.bus) {
      this.bus = ctx.createGain();
      this.bus.connect(this.output);
      this.bus.gain.value = volume;
    }
    if (this.level !== volume)
      this.bus.gain.setTargetAtTime(volume, ctx.currentTime, 0.015);
    this.level = volume;
  }
  stop() {
    if (!this.bus) return;
    const old = this.bus;
    old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.005);
    setTimeout(() => old.disconnect(), 45);
    this.bus = null;
  }
  play(time, step, dt) {
    const part = backing[this.index];
    if (!part || !this.bus) return;
    const ctx = this.ctx,
      table = waves(ctx),
      bar = Math.floor(step / 16) % 8,
      at = step % 16;
    const [root, chord, reply] = part.bars[bar];
    const note = (key, delay, len, peak, timbre, pan = 0, cents = 0) => {
      const voice = ctx.createOscillator(),
        env = ctx.createGain(),
        pos = ctx.createStereoPanner();
      const t = time + delay,
        duration = len * dt,
        attack = Math.min(
          duration * 0.28,
          timbre === "cloud" ? 0.135 : timbre === "reed" ? 0.029 : 0.009,
        );
      voice.setPeriodicWave(table[timbre]);
      voice.frequency.value = 440 * 2 ** ((key - 69 + cents / 100) / 12);
      pos.pan.value = pan;
      const g = env.gain;
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(peak, t + attack);
      g.exponentialRampToValueAtTime(
        peak * (timbre === "piano" ? 0.25 : 0.74),
        t + duration,
      );
      const end =
        t +
        duration +
        (timbre === "bass" ? 0.045 : timbre === "cloud" ? 0.4 : 0.17);
      g.exponentialRampToValueAtTime(0.00001, end);
      voice.connect(env).connect(pos).connect(this.bus);
      voice.start(t);
      voice.stop(end + 0.002);
    };
    for (const [pos, offset, len] of bar % 2 ? part.tail : part.low)
      if (pos === at) note(root + offset, 0, len, 0.245, "bass");
    for (const [pos, len] of bar % 2 ? part.answer : part.keys)
      if (pos === at) {
        chord.forEach((key, i) => {
          const stereo = (i - 1.5) * 0.32;
          if (this.index === 2) {
            note(key, 0, len, 0.042, "cloud", stereo, 4);
            note(key, 0.015, len, 0.042, "cloud", -stereo, -5);
          } else {
            note(key, i * 0.007, len, 0.066, "piano", stereo);
            note(key + 12, i * 0.007, 0.34, 0.014, "piano", -stereo);
            if (this.index === 1 && pos === 6)
              note(key, dt * 3, len, 0.024, "piano", -stereo);
          }
        });
      }
    for (const [pos, key, len] of reply)
      if (at === pos) {
        note(key, 0.012, len, 0.072, "reed", 0.18);
        note(key, 3 * dt, len, 0.022, "reed", -0.55);
      }
  }
}
