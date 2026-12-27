// Arrangements for the SP-16 transport. Each bar has a bass root,
// keyboard voicing, then small answering phrases in sixteenth-note positions.
export const backing = [
  {
    title: "Last tram to Coburg",
    style: "Soul",
    bpm: 86,
    key: "D minor",
    sound: "piano",
    tip: "Hold the snare on two and four. Slip a kick in just before three.",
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
    key: "A minor",
    sound: "echo",
    tip: "Try a rim with the kick on beat three.",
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
    key: "F♯ minor",
    sound: "cloud",
    tip: "Start in half-time. Double the hats when the chords open up.",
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
// Four phrases per song. Each harmony symbol names its bass note and voicing.
// The bass line alternates between two rhythmic figures. In each figure the
// position in the string gives the sixteenth note. r, f, o, a play root,
// fifth, octave and a chromatic pickup to the next bar. Dashes sustain.
// Keys use X for a chord. Lead notes index the chord, one octave above it.
const voicing = {
  m: [0, 3, 7, 10],
  n: [3, 7, 10, 14],
  M: [0, 4, 7, 11],
  N: [4, 7, 11, 14],
  d: [0, 4, 7, 10],
  s: [0, 5, 7, 10],
  p: [0, 2, 7, 12],
  h: [0, 3, 6, 10],
  b: [0, 1, 7, 10],
  t: [0, 7, 12, 14],
  x: [4, 10, 13, 19],
  u: [0, 4, 7, 9],
};
const roots = {
  C: 36,
  Db: 37,
  D: 38,
  Eb: 39,
  E: 40,
  F: 29,
  Gb: 30,
  G: 31,
  Ab: 32,
  A: 33,
  Bb: 34,
  B: 35,
};

function phrase(pattern, transform) {
  const notes = [];
  for (let i = 0; i < pattern.length; i++) {
    const symbol = pattern[i];
    if (symbol === ".") continue;
    if (symbol === "-") notes.at(-1)[notes.at(-1).length - 1]++;
    else notes.push([i, ...transform(symbol), 1]);
  }
  return notes;
}
function arrange([
  title,
  style,
  bpm,
  key,
  tip,
  sound,
  changes,
  lineA,
  lineB,
  chops,
  call,
  response,
]) {
  const chords = changes.split(/\s+/).map((token) => {
    const root = roots[token.slice(0, -1)];
    const keys = voicing[token.at(-1)].map((v) => root + v + 24);
    // Fold high notes down into the bed, leaving space for the answering part.
    const held = new Set(keys);
    return [
      root,
      keys
        .map((v) => (v > 70 && !held.has(v - 12) ? v - 12 : v))
        .sort((a, b) => a - b),
    ];
  });
  const bars = chords.map(([root, keys], i) => {
    const section = Math.floor(i / 4);
    const next = chords[(i + 1) % chords.length][0];
    const pickup = next - root - 1;
    const offsets = { r: 0, f: 7, o: 12, a: pickup };
    const line = i % 2 ? lineB : lineA;
    const bass = phrase(line, (s) => [offsets[s]]);
    const comp = phrase(chops, () => []);
    // The second phrase answers the opening. Leave room to solo over the
    // stripped third phrase, then bring back the call in the fourth.
    const tune = [
      [call, "", response, ""],
      [call, response, "", response],
      ["", response, "", ""],
      [call, response, call, response],
    ][section][i % 4];
    const lead = phrase(tune, (s) => [keys[+s] + 12]);
    if (section === 2 && i < 10) {
      comp.splice(1);
      // Keep the dance bass moving without the keyboard stabs. In the
      // slower breakdowns, mark beats one and three for the drummer.
      if (i === 8 && bpm <= 100)
        bass.splice(0, bass.length, [0, 0, 6], [8, 7, 4]);
      else if (i === 8 && ["clav", "pulse", "organ"].includes(sound))
        comp.length = 0;
    }
    // Leave a beat for a fill in the slower songs. Dance tracks retain
    // their bass pickups so the player's four-on-the-floor can roll on.
    if (i === 15 && ["dust", "felt", "echo", "glass", "tine"].includes(sound)) {
      for (const track of [bass, comp, lead]) {
        while (track.at(-1)?.[0] >= 12) track.pop();
        if (track.length) {
          const end = track.at(-1);
          end[end.length - 1] = Math.min(end.at(-1), 12 - end[0]);
        }
      }
    }
    return [root, keys, lead, bass, comp];
  });
  return { title, style, bpm, key, tip, sound, bars };
}

// prettier-ignore
const songs = [
  ["Left on Bell Street","Dusty soul",93,"F minor","Put the snare on two and four. Let the last beat of bar 16 breathe.","felt",
    "Fn Bbd EbN AbM  Fn Bbm Gn Cx  DbN Cm Bbm Cs  Fn AbM Bbm Cx",
    "r----..f..o-.f.","r--.o-.f--.r-..a","X---...X-...X.","...2-.3..1--","..3-..2-.0..1--"],
  ["No Coins, No Wash","Slow boom bap",76,"C minor","Play a late clap. Slip a quiet kick just before beat three.","dust",
    "Cm Cm AbM Gd  Cn EbM Dm Gx  Fm EbM AbM Gs  Cm Bbd AbM Gd",
    "r------..r-.o--","r----..f--.o..a","X------..X-..X",".1--..0.2--","....2...1-..0"],
  ["Coffee Ring Theory","Jazz hip hop",89,"B♭ major","Feather the ride through the changes. Answer the piano on the rim.","felt",
    "Cn Fd BbN Gx  Cm Fd Dn Gd  EbN Dm Cm Fx  BbM Gm Cn Fd",
    "r--.f--.o--.f--","r--.o--.f--.r-.a","..X--..X-..X-","..3.2..1-..0","...1.0.2--..3"],
  ["Borrowed Ute","Australian hip hop",96,"G minor","Keep your right hand on eighths. Double the last snare of each phrase.","tine",
    "Gm EbM BbM Fp  Gm Dm EbM Dd  Cm Gm Cm Ds  Gm BbM EbM Dd",
    "r---..r.o--..f","r-.f..o.r----..a","X--...X...X--","2--...0.1--","...3..2..0--.1"],
  ["The Good Scissors","Funk",107,"E minor","Play the closed hat against the bass. Open it on the last upbeat.","clav",
    "Em Ed Em Ad  Em Gd Ad Bd  Am Gd Em Bd  Em Ad Gd Bd",
    "r..o..f.r.r..o","r-.r..o..f.o.f.a",".X.X..X..X.X..X","...0..1.3.1","..2..1.0..2.3"],
  ["One More Stamp","Disco",118,"A minor","Plant all four kicks. Accent the offbeats with the open hat.","organ",
    "An An Dd Dd  GM CM Bm Ed  FM Em Dm Ed  Am Cm Dd Ed",
    "r.o.r.o.r.o.r.o","r.o.f.o.r..o.f.a","..X-..X...X-..X","0--..1.2..3--","....3-.2.1--..0"],
  ["Empty Pool, Deep End","Dub",71,"D minor","Leave beat one empty. Land kick and rim together on three.","echo",
    "Dm Dm Gm Dm  Dm BbM Gm Ad  Gm Am BbM As  Dm CM Gm Ad",
    "r-----..f-.o---","..r---..r..f--","..X...X...X...X","......2--..1","...0--.....3"],
  ["Sunburnt Shoulders","Reggae",83,"G major","Start with a one drop. Add a quiet hat between each organ stab.","organ",
    "Gu Bm Cu Dd  Gu Em Am Dd  Cu Bm Am Ds  Gu Cu Am Dd",
    "r---..f.o--.f--","r-.f..o.r--..f","..X...X...X...X","0---..1...2","..2-..3.2..0--"],
  ["Flat Battery Club","Trap",145,"C♯ minor","Anchor the clap on beat three. Try a triplet hat roll into bar five.","glass",
    "Dbm Dbm AM AM  Dbm EM AM Abd  Gbm AM Dbm Abs  Dbm Dbm Bp Abd",
    "r--------..o--","r--...r---..f-.a","X-------...X-","3----..1..2","....0-.1...3--"],
  ["Fog on the Oval","Drill",141,"F♯ minor","Follow the bass with the kick. Move the second snare two steps late.","ice",
    "Gbm Gbb DM Dbd  Gbm Gbm Bm Dbd  DM Bm Gbm Dbs  Gbm Gbm DM Dbd",
    "r-----..f---..o","r--..o..r----..a","X----...X----",".1....2---..0","......3--..1"],
  ["After the Last Train","UK garage",132,"B minor","Skip the kick on two. Keep a soft hat under the snare.","tine",
    "Bn GM Em Gbd  Bn Dp Em Gbd  GM Gbm Em Gbs  Bn An GM Gbd",
    "r-..f..o..r-.f","r-.o..r..f..o-.a","..X..X...X-..X","...0.2....3.1","..2-...1.0...2"],
  ["Plastic Palm Trees","Deep house",122,"A minor","Start four on the floor. Play just the clap in bars nine and ten.","organ",
    "Am Am Fn Dm  An An Gd Em  FM Em Dn Es  Am CM FM Ed",
    "..r-..f-..o-..f","..r-..o-..f-..r","..X--..X..X--","..2---.1..0",".0..2..3---.1"],
  ["Always Roadworks","Techno",134,"E minor","Hold a steady kick. Build tension with a rim every third sixteenth.","pulse",
    "Et Et Eb Et  Et Ct Dt Bt  Et Ft Et Bs  Et Eb Ct Bt",
    "r.r..f..r.r..o","r.r..o..r.f..f","X..X..X..X..X..X","0..2..1..2..1","..3..1..0..1..0"],
  ["Gutters Full of Stars","Jungle",169,"D minor","Split the snare between your hands. Leave the long notes alone.","echo",
    "Dm Gm BbM Ad  Dm FM Cm Ad  Gm Dm BbM As  Dn Gm Cm Ad",
    "r------..o----","r--..r-..f-.o--","..X...X..X---","..0--..2.3-..1","3---..2...0-"],
  ["Under the Pier","Liquid DnB",172,"C minor","Tap half-time first. Move the snare to two and four on the return.","cloud",
    "Cn AbN EbM BbM  Cn AbM Fm Gs  AbN EbN Fn Gd  Cn BbM AbM Gd",
    "r----------.o--","r-----..f--.r--","X-------------","2------..1---","....3---..2--"],
  ["Freezer Door","Dark DnB",176,"F minor","Answer the bass stabs with short ghost notes after beat two.","reese",
    "Ft Fb Ft Ct  Ft Gbt Dbt Ct  Bbm Gbt Ft Cs  Ft Fb Dt Ct",
    "r---..r-.o---","r------..f-..r","X---..X--...X","...1---.0---","2----..1.0---"],
  ["Polite Earthquake","Dubstep",140,"G minor","Play one heavy snare per bar. Double the kick before the bass returns.","reese",
    "Gm Gm EbM Fp  Gm Bbp EbM Dd  Cm EbM Gm Ds  Gm EbM Cm Dd",
    "r----..o.r------","r-.f--..r--..o","X-------..X--","2---..0.1--","....1---..0.2"],
  ["Silt and Silver","Cinematic",68,"A minor","Let the chords swell. Answer the high notes with low toms.","cloud",
    "At FM Cp Gp  Am DM FM Es  Dm Am FM Es  At Cp DM Es",
    "r--------------","r-------f------","X---------------","..0-----..2---","...3-----..1--"],
  ["Wrong End of a Telescope","Experimental",113,"B♭ minor","Count groups of three against the four. Reset with the bass.","ice",
    "Bbt DbM Bp Et  Bbm Ebt GbM Fs  Bp Ebp Dbt Ap  Bbt Gbt Bp Fd",
    "r..o..f..o..r","...f..r..o..f..a","...X..X-....X--","0..3..1..2..0","..3..0..2..1"],
  ["Late Fee Amnesty","Lo-fi",79,"E minor","Let the snare sit back. Alternate soft and loud hats.","dust",
    "En CM Bm Bx  En Am Dd GM  CM Bm Am Bs  En CM Am Bd",
    "r----..r..o---","r------..f-.o..a","X----..X--..X","....1..0..2--","0--..1--...3"],
  ["Kitchen Light","Neo soul",87,"A♭ major","Play rim on two and clap on four. Swap them after eight bars.","tine",
    "Bbn Ebd AbN Fx  Bbm Ebd Cn Fd  DbN Cm Bbn Ebs  AbN Fn Bbm Ebd",
    "r---..o..f----","r--.f-.o--.r-..a",".X----..X-...X","..2...1.3--","...0.1...2--.1"],
  ["No Change Given","Breakbeat",129,"A minor","Shift the second kick by one sixteenth on alternate bars.","clav",
    "Am Gp Dd FM  Am Em FM Ed  Dm FM Am Es  Am CM Gp Ed",
    "r--..f..o-.r-.o","r.r..o-.r-.f..a","X-...X..X-..X",".0..2..0.3-","...3..2.1..0"],
  ["Meter Reader","Electro",127,"C minor","Put the clap on four. Fill the gaps between chord stabs.","pulse",
    "Ct Ct AbM Fm  Cm Ebp AbM Gd  Ft Fm Abp Gs  Ct Bbp AbM Gd",
    "r..o.r..f..o.r","r.f..o..r..o.f.a","X..X...X...X..X","...0..2.1.2","3..1..2.0..1"],
];
backing.push(...songs.map(arrange));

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
      organ: make([0, 1, 0.6, 0.31, 0.38, 0.08, 0.1, 0.03, 0.13]),
      felt: make([0, 1, 0.25, 0.06, 0.034, 0.014]),
      tine: make([0, 1, 0.1, 0.14, 0.02, 0.15, 0.02, 0.08, 0.008, 0.04]),
      glass: make([0, 1, 0, 0.06, 0.013, 0.028, 0, 0.12]),
      clav: make([0, 1, 0.44, 0.32, 0.19, 0.15, 0.03, 0.14, 0.08, 0.05]),
      pulse: make([0, 1, 0, 0.39, 0, 0.14, 0, 0.1, 0, 0.04]),
      reese: make([0, 1, 0.24, 0.48, 0.12, 0.21, 0.18, 0.1, 0.12, 0.065]),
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
  play(time, step, dt, project = {}) {
    const part = backing[this.index];
    if (!part || !this.bus) return;
    const ctx = this.ctx,
      table = waves(ctx),
      span = project.bandBars || part.bars.length - (project.bandStart || 0),
      bar =
        ((project.bandStart || 0) + (Math.floor(step / 16) % span)) %
        part.bars.length,
      at = step % 16;
    const [root, chord, reply, bass, comp] = part.bars[bar];
    const tone = part.sound;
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
      const pitch = 440 * 2 ** ((key - 69 + cents / 100) / 12);
      voice.frequency.value = pitch;
      if (timbre === "reese" || tone === "dust") {
        voice.frequency.setValueAtTime(pitch * 1.006, t);
        voice.frequency.exponentialRampToValueAtTime(pitch, t + attack + 0.06);
      }
      // Let the long reed and tine answers open into a slight vibrato.
      if ((timbre === "reed" || timbre === "tine") && duration > 0.38) {
        voice.detune.setValueAtTime(0, t + 0.18);
        for (let j = 1; j * 0.05 + 0.18 < duration; j++)
          voice.detune.linearRampToValueAtTime(
            7 * Math.sin((j * Math.PI) / 2),
            t + 0.18 + j * 0.05,
          );
      }
      pos.pan.value = pan;
      const g = env.gain;
      g.setValueAtTime(0, t);
      g.linearRampToValueAtTime(peak, t + attack);
      g.exponentialRampToValueAtTime(
        peak *
          (timbre === "clav"
            ? 0.05
            : ["piano", "felt", "tine", "glass"].includes(timbre)
              ? 0.25
              : 0.74),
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
    for (const [pos, offset, len] of bass ?? (bar % 2 ? part.tail : part.low))
      if (pos === at) {
        if (tone === "reese") {
          note(root + offset, 0, len, 0.16, "bass");
          note(root + offset, 0, len, 0.12, "reese", 0, 17);
        } else
          note(root + offset, 0, len, offset === 12 ? 0.19 : 0.245, "bass");
      }
    for (const [pos, len] of comp ?? (bar % 2 ? part.answer : part.keys))
      if (pos === at) {
        chord.forEach((key, i) => {
          const stereo = (i - 1.5) * 0.32;
          if (tone === "cloud" || tone === "ice") {
            note(key, 0, len, 0.042, "cloud", stereo, 4);
            note(key, 0.015, len, 0.042, "cloud", -stereo, -5);
          } else {
            const patch =
              tone === "echo" ? "piano" : tone === "dust" ? "felt" : tone;
            const rake = patch === "organ" || patch === "pulse" ? 0 : i * 0.006;
            note(key, rake, len, 0.066, patch, stereo);
            if (["tine", "piano", "clav", "felt"].includes(patch))
              note(key + 12, rake, 0.34, 0.014, "piano", -stereo);
            if (tone === "echo" && pos === 6)
              note(key, dt * 3, len, 0.024, "piano", -stereo);
          }
        });
      }
    for (const [pos, key, len] of reply)
      if (at === pos) {
        const lead =
          tone === "ice" || tone === "glass"
            ? "glass"
            : tone === "clav" || tone === "organ"
              ? "clav"
              : tone === "pulse" || tone === "reese"
                ? "pulse"
                : tone === "dust" || tone === "felt"
                  ? "tine"
                  : "reed";
        note(key, 0.012, len, 0.078, lead, 0.18);
        if (tone !== "clav" && tone !== "pulse")
          note(key, 3 * dt, len, tone === "echo" ? 0.04 : 0.02, lead, -0.55);
      }
  }
}
