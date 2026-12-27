// Original drum patches. Each row sets the shell, pitch, decay multiplier,
// saturation, high-frequency damping, pitch sweep and resonator inharmonicity.
// The last two fields are independent scores. Tracks are hex step positions
// in pad order. After the hats, prefix each extra track with its pad number.
// prettier-ignore
const patches = [
  ['Spare Change','Boom bap','tape',59,.82,2,.43,3,1.6,92,18,'The Notorious B.P.M.|06a 4c 02468ace 53f','De La Sole Trader|0379e 4c 0268ac 9bf 17'],
  ['Milk Crate','Golden era','room',68,.7,1.8,.57,2,1.3,96,15,'KRS One More Take|029b 4c 02468ace 6f 5a','A Tribe Called Collect|05af 4c 028a 967bd 3e'],
  ['Brush Hour','Jazz','brush',78,1.3,1.1,.68,2,2.8,108,31,'Herbie Handclap|08 4bc 26ae b0468ce','John Coal Train Replacement Bus|059 27c 6e b02468ace 5f'],
  ['Stylus Bill','Dusty vinyl','tape',51,1.1,2.7,.26,1,2.2,82,22,'Dusty Samplefield|07a 4c 02468ace 59d','Madlib Card|06b 34c 028ace 95f'],
  ['Fire Escape','East Coast','room',61,.87,2.6,.64,4,1.5,94,12,'Run the Reverbs|016a 4c 0268ace 97b','Nas and Bolts|0389 4ce 0248ac 5f 36'],
  ['Hydraulics','West Coast','glide',46,1.2,1.2,.79,4,1.7,98,10,'Dr. Delay|068b 4c 02468ac 3e d2a','Ice Cube Tray|03ae 4c 0246ace 48 d7'],
  ['Palm Springs','G-funk','glide',53,1.45,1.7,.67,2,2,102,17,'Snoop Loop|05a 4c 0268ace d3b','Nate Dog Walker|069e 4c 0248ac 36e 5b'],
  ['Boot Rattle','Trap','sub',43,1.65,1.4,.94,5,1.5,144,0,'Gucci Mane Course|07ab 8 0245678acef 4e c3d','Future Invoices|036d 8 023468abcd 3e'],
  ['Black Ice','Drill','glide',45,1.52,2.1,.78,6,2.4,142,5,'Pop Smoke Alarm|059d 4e 03689bd 5a','Central Heating Bill|03a 4c 0369cde 97f'],
  ['Cassette Deck','Memphis','tape',48,1.01,3.6,.48,4,2.6,148,8,'Juicy Jaffle|06b 8 02468ace 8037a','Project Pat Pending|029d 8 02468abcef 83b 5f'],
  ['Skid Marks','Phonk','grit',50,1.1,4,.54,5,1.9,158,0,'DJ Screw Loose|035a 8 02468ace 8069e','Three Six Mafia Accountant|068d 8 02468abce 825bf 4f'],
  ['Boot Sale','Miami bass','sub',41,1.88,1.6,.82,3,2.1,128,4,'2 Live Screwdriver|0368a 4c 02468ace 46f','Sir Mix-a-Latte|017be 4c 0268ae 3c 59'],
  ['Patch Cable','Electro','wire',57,.91,1.9,.93,4,3.1,127,8,'Kraft Singles|037ac 4c 0268ae eb','New Order Number|069bf 4c 0248a 36e d2'],
  ['Loose Bolts','Breakbeat','room',67,.77,2.4,.8,5,2.7,132,7,'Fatboy Slim Pickings|036a 4bc 0248ac 53e 36','The Chemical Brothers-in-Law|038b 47c 0268ae 5df'],
  ['Underpass','Jungle','tape',72,.65,2.45,.84,4,2.4,174,6,'Shy FX and the Extroverts|02a 479ce 02468ac 3e 5b','LTJ Bookkeeper|069b 43ce 02468ace 57d 6f'],
  ['Roller Door','Drum and bass','wire',57,.66,2.75,.92,6,2.8,172,0,'Chase and Tax Status|0a 4c 0248ace 57f 36','Pendulum Clock Radio|02a 4ce 02468ace 976b'],
  ['Rain Delay','Liquid','brush',62,.9,1.4,.75,3,1.45,170,4,'High Contrast Settings|0a 4c 0268ae 937bf d6','London Electricity Bill|03a 4c 02468ac 3e 59b'],
  ['Steel Teeth','Neuro','grit',55,.72,4,.82,7,3.5,176,0,'Noisia Complaint|0a 4c 0268ac 17f eb','Black Sun Empire State Building|06a 47cd 0268ac 53 7f eb'],
  ['Council Garage','UK garage','wire',60,.73,1.3,.87,3,2.4,132,26,'Craig David Attenborough|069 4c 2a 937bf 5e','Artful Dodgy|03a 4c 26ae 57d 9bf'],
  ['Night Fare','Two-step','brush',54,.74,1.6,.88,4,2.1,134,22,'DJ EZ Does It|07b 4c 026ae 9359f','So Solid Cheque|039 4c 26a 3e 57b'],
  ['Sinkhole','Dubstep','sub',42,1.42,2.35,.61,7,2.7,140,9,'Skrillexington|06b 8 02468ace ef','Burial Plot Twist|03ad 8 026ab 57e 3c c6'],
  ['Spring Tank','Dub','room',50,1.8,1.26,.44,2,1.75,74,15,'King Tubby Custard|8 8 26ae d26ae 5b 9f','Lee Scratch Repair|08 8 246ace d26a 5ef'],
  ['One Drop','Reggae','wood',66,1.12,1.25,.7,2,1.4,80,14,'Toots and the Maytolls|8 8 0268ace 5e d26ae','Peter Tosh and Turn|68 8 02468ace 53b d2a'],
  ['Sound Clash','Dancehall','wood',53,.86,1.64,.81,5,2.5,100,11,'Sean Paul Blart|0368b 6e 02468ace 53b','Shaggy Carpet|048c 3be 0268a 96ef'],
  ['Lift Access','House','wire',54,1.09,1.7,.82,4,1.5,124,9,'Daft Plonk|048c 4c 08 326ae 97f','Frankie Knuckle Sandwich|048c 4c 02468ace 35d 5b'],
  ['Litmus','Acid house','glide',55,.93,2.65,.76,6,3.1,126,10,'Phuture Proof|048c 4c 0268e 3a e3b','Hardfloor Heating|048c 4ce 26ae 537b 9df'],
  ['Sub Basement','Deep house','sub',48,1.31,1.21,.58,2,1.8,120,18,'Moodymann Overboard|048c 4c 26a 3e d3b','Kerri Chandler Bing|048c 4c 08 326ae 95bd'],
  ['Mirror Tiles','Disco','room',69,1.21,1.33,.95,3,2.3,118,6,'Disco Stu Pendous|048c 4c 048c 326ae 937bf','Donna Summer Holiday|048c 4c 0248ac 36e 47bf'],
  ['Freight','Techno','grit',49,1.37,3.4,.73,4,2.6,135,0,'Jeff Mills and Boon|048c 4c 26ae 6036b','Richie Hawtin Sauce|048c 8 02468ace 53b 76e'],
  ['Assembly Line','Detroit electro','wire',62,.85,2.3,.81,5,1.87,137,6,'Juan Atkins Diet|03ac 4c 0268ae 57b 9f','Derrick May Contain Nuts|027b 4ce 02468ace d69'],
  ['Press Shop','Industrial','steel',47,1.06,4.5,.68,3,4.1,126,0,'Nine Inch Snails|048ac 4c 26ae 83b 67f','Ministry of Soundcheck|0369c 48 02468ace 8bf'],
  ['Exit Sign','Hardcore','grit',54,.89,6,.9,7,2.7,180,0,'The Prodigy Account|048c 4c 26ae 53b 7ef','Angerfist Bump|0248c 4c 26ae 4ef'],
  ['Concrete','Gabber','steel',49,1.33,8,.67,7,2.1,188,0,'Gabber Streisand|048c 4c 26ae 8f','Gabbage Collection|048cef 4c 26a 7b'],
  ['Bent Cone','Hardstyle','glide',52,1.54,6,.89,8,3.3,152,0,'Headhunter Gatherer|048c 4c 026a e37 9bf','Wildstylez and Conditions|048ace 4c 26a 5bf'],
  ['Tracking Error','Synthwave','tape',59,1.25,1.9,.63,5,1.9,106,0,'Com Truise Control|048c 4c 0248ac 36e 7f','Carpenter Brut Force|068a 4c 02468ac 7de 6f'],
  ['Extra Life','Chiptune','chip',82,.62,1.9,.84,6,1.35,148,0,'Game Boy George|038a 4c 0268ae d7f','Mega Man at Work|068be 4c 02468ace 537'],
  ['Bad Sector','Glitch','chip',63,.52,3,.54,7,3.9,114,13,'Aphex Twit|059ad 47c 01368be 52f','Squarepusher Friendly|027b 49cef 0368a 55d'],
  ['Wrong Socket','IDM','steel',69,.59,2.17,.75,6,3.7,153,17,'Boards of Canola|037a 49c 02689de 5bf','Autechre Yourself|026bd 48e 0359ac 57f 61'],
  ['Study Break','Lo-fi','tape',54,.91,1.67,.21,2,1.36,78,28,'Nujabes and Toast|06b 4c 02468ac 9ef','Flying Lotus Notes|039a 4c 0268ace 57d'],
  ['Pocket Money','Funk','wood',71,.74,1.5,.85,4,1.82,106,16,'James Brown Paper Bag|03a 4c 02468ace 57bf','Bootsy Call|026b 4ce 0248ac 36e 59'],
  ['Velvet Rope','Soul','brush',62,1.23,1.62,.56,2,2.3,88,21,'Aretha Franking Credits|069 4c 0268ac 5b 3e 937f','Stevie Plunder|038a 4ce 0268ac 9bf'],
  ['Power Board','Rock','room',71,1.45,2.34,.86,5,1.4,112,0,'Fleetwood MacBook Pro|068 4c 02468ace a0','The Rolling Tones|028a 4c 02468a 7ce 6f'],
  ['Beer Garden','Punk','room',76,.77,3.38,.92,6,2.2,186,0,'Blink One Eighty Chew|0368b 4c 02468ace a8','Green Day Off|048c 26ae 02468ace 90'],
  ['Double Pedal','Metal','steel',61,.82,3.75,.97,8,2.4,162,0,'System of a Download|0123689ab 4c 0268ae a0','Megadebt|0235678acde 48c 02468ace a8'],
  ['Dry Booth','Studio drums','wood',64,1,1.21,.74,3,1.58,100,5,'Phil Collins Back Later|028 4c 02468ace 7de 6f','Ringo Star Rating|068a 4c 0246 3e a0 b8ac'],
  ['Grandstand','Stadium','room',51,1.96,2,.71,4,1.9,88,0,'Linkin Car Park|08a 4c 26ae 44c a0','Rage Against the Latency|038b 4c 08 62ae 7d'],
  ['Highlife','Afrobeat','wood',72,.81,1.36,.83,3,2.75,113,12,'Fela Kettle|06a 4c 0268ae 8036ac 9bf','Tony Allen Key|039b 4ce 0268a 57d 836b'],
  ['Claves','Latin percussion','wood',84,.93,1.57,.76,5,2.34,116,8,'Kendrick LaMaracas|06b 4c 26ae 50368c 7bf','Tito Puente of No Return|068e 4c 02468ace 5268be 73f'],
  ['Street Parade','Samba','brush',79,.73,1.54,.91,4,3.1,104,6,'Sergio Mendes-Benz|03478bcf 4c 02468ace 536a','Gilberto Getz Lost|0378bf 4c 0268ae 535ad 79e'],
  ['Airlock','Cinematic','steel',43,2.32,2.69,.48,5,3.9,86,0,'Hans Zimmer Frame|08 8 26a 63b 7def f9','John Williams Pending|0368 8 2ae 64c 7bf a0'],
  ['Keep the Receipt','Australian hip hop','crate',56,.97,2.26,.53,4,1.73,93,19,'Milk Bar Tab|036b 4c 0268ae 59e e7','The Great Dividing Rangehood|06ab 47c 0248ae 9bf e3'],
  ['Cut Lunch','Underground','crate',65,.75,2.78,.31,2,2.17,87,28,'Scratch and Sniff|05a 4c 02468ac e3e 5b','Bring Your Own Cable|0279e 4c 0268a e6 d3'],
  ['New Laces','Modern hip hop','punch',49,.84,2.1,.76,7,1.68,104,12,'Fresh Pair of Faders|036a 4c 0268ace 44c 9bf','Invoice Attached|069b 4c 028ae 357d 5b'],
  ['Tunnel Vision','Dark DnB','reese',48,.71,2.64,.62,6,2.9,175,3,'Night Bus Replacement|0a 47c 02468a 3e da','Under New Management|039a 4ce 0268a 57b d2'],
  ['Quarter Acre','Old-school DnB','break',66,.76,2.3,.7,5,1.71,165,8,'Break Lease|029 47ac 02468ace 5f','Two Weeks Bond|06a 34c 0248ae 57 9b'],
  ['Bin Night','Novelty','toy',75,.92,1.93,.62,3,2.7,121,19,'The Ibis Has Landed|03a 4c 0268ae e7b 83','Wrong Bin Again|048b 4c 08 926ae e5f'],
];

const voices = [
  "Kick",
  "Snare",
  "Closed hat",
  "Open hat",
  "Clap",
  "Rim",
  "Floor tom",
  "Rack tom",
  "Bell",
  "Shaker",
  "Crash",
  "Ride",
  "Sub",
  "Stab",
  "Zap",
  "Sweep",
];
export const kits = patches.map(([name, genre], i) => ({
  name,
  genre,
  pads: voices.map((name, j) => ({
    name:
      j === 14
        ? { crate: "Scratch", toy: "Honk", break: "Fill", reese: "Growl" }[
            patches[i][2]
          ] || name
        : name,
    id: "sp" + i + "-" + j,
  })),
}));

function readScore(score, kit, variant) {
  const [name, parts] = score.split("|");
  const [, genre, , , , , , , , tempo, swing] = patches[kit];
  const steps = variant ? (kit % 3 === 0 ? 64 : 32) : 16;
  const hits = [];
  const tracks = parts.split(" ");
  const notes = tracks.map((track, i) => ({
    pad: i < 3 ? i : parseInt(track[0], 16),
    onsets: Array.from(i < 3 ? track : track.slice(1), (s) => parseInt(s, 16)),
  }));
  const push = (pad, t, v) => hits.push([pad, t, +v.toFixed(2)]);
  for (let bar = 0; bar < steps / 16; bar++) {
    for (const { pad, onsets } of notes) {
      for (const step of onsets) {
        const last = bar > 0 && bar === steps / 16 - 1;
        if (last && step > 12 && pad >= 2) continue;
        const accent = step % 4 === 0;
        const velocity =
          pad === 0
            ? accent
              ? 1
              : 0.84
            : pad === 1
              ? accent
                ? 0.95
                : 0.56
              : pad === 2
                ? accent
                  ? 0.56
                  : step % 2
                    ? 0.34
                    : 0.74
                : pad === 10
                  ? 0.63
                  : accent
                    ? 0.82
                    : 0.71;
        push(
          pad,
          16 * bar + step,
          velocity * (bar % 2 && step === 6 ? 0.86 : 1),
        );
      }
    }
    if (bar === 2) push(10, 32, 0.49);
    if (bar > 0 && bar === steps / 16 - 1) {
      const ending = [
        [7, 6],
        [5, 4],
        [9, 3],
        [7, 5],
        [8, 6],
      ][kit % 5];
      push(ending[0], steps - 2, 0.57);
      push(ending[1], steps - 1, 0.73);
    }
  }
  hits.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const bpm = tempo + (variant ? (kit % 2 ? -4 : 3) : 0);
  const energy = (hits.length * bpm) / steps;
  const feature = notes[3].pad;
  return {
    name,
    genre,
    bpm,
    swing,
    kit,
    steps,
    hits,
    energy: energy > 160 ? "High" : energy > 100 ? "Medium" : "Low",
    description:
      kits[kit].pads[feature].name +
      " on " +
      notes[3].onsets.map((n) => n + 1).join(", ") +
      (variant ? " with a turnaround." : "."),
  };
}
export const presets = patches.flatMap((row, i) =>
  row.slice(11).map((s, v) => readScore(s, i, v)),
);

const lengths = [
  0.4, 0.29, 0.087, 0.42, 0.26, 0.098, 0.45, 0.32, 0.26, 0.14, 1.26, 0.81, 0.67,
  0.33, 0.24, 0.47,
];
const peaks = [
  0.84, 0.76, 0.32, 0.33, 0.62, 0.53, 0.67, 0.64, 0.43, 0.32, 0.37, 0.35, 0.67,
  0.49, 0.43, 0.39,
];
const tau = Math.PI * 2;
const sin = Math.sin;

// All synthesis is local. Only run when the engine requests a one-shot.
// Fixed seed per voice keeps live playback, saved projects and renders in sync.
export function synth(ctx, id) {
  const match = /^sp(\d+)-(\d+)$/.exec(id);
  if (!match || !patches[+match[1]] || !voices[+match[2]])
    throw new RangeError("Unknown drum voice");
  const kit = +match[1],
    pad = +match[2];
  const [, , family, root, tail, drive, bright, bend, ratio] = patches[kit];
  const rate = ctx.sampleRate;
  const duration =
    pad === 14 && family === "crate" ? 0.37 : lengths[pad] * tail;
  const buffer = ctx.createBuffer(1, Math.ceil(duration * rate), rate);
  const samples = buffer.getChannelData(0);
  let seed = kit * 59 + pad + 1;
  let noise = 0,
    low = 0,
    phase = 0,
    peak = 0,
    filtered = 0,
    rumble = 0;
  const chip = family === "chip",
    brush = family === "brush",
    wood = family === "wood";
  const steel = family === "steel",
    wire = family === "wire",
    room = family === "room";
  const tape = ["tape", "crate", "break"].includes(family),
    grit = family === "grit",
    glide = family === "glide",
    sub = family === "sub";
  const frequency =
    root * [1, 3.4, 7, 6, 4, 12, 1.7, 2.5, 9, 10, 5, 8, 0.9, 3, 11, 6][pad];
  const decay = [6, 6, 5, 5, 7, 7, 6, 6, 6, 7, 5, 6, 4, 5, 5, 4][pad];
  const attack =
    pad === 15 ? 0.25 * duration : brush && pad > 0 ? 0.004 : 0.00032;
  const metal = [2, 3, 9, 10, 11].includes(pad);
  const cut = 1 - Math.exp((-tau * (metal ? 820 : 300)) / rate);
  const pressure = drive > 3 ? 3 + Math.sqrt(drive - 3) * 0.54 : drive;
  const damping =
    1 -
    Math.exp(
      (-tau * (1000 + bright * bright * (metal ? 10500 : 15500))) / rate,
    );
  const impact = (tau * frequency) / rate;
  const sweep = pad === 0 || pad === 6 || pad === 7 || pad === 14 || pad === 12;
  const hold = chip ? Math.max(2, Math.floor(rate / 11025)) : 1;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate,
      u = t / duration;
    if (i % hold === 0) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      noise = seed / 2147483648 - 1;
    }
    low += 0.42 * (noise - low);
    const hiss = noise - low;
    const snap = Math.exp(-t * 430);
    const drop = sweep
      ? bend * Math.exp(-t * (pad === 14 ? 20 : glide ? 42 : 128))
      : 0;
    phase += impact * (1 + drop + (tape ? 0.015 * sin(37 * t) : 0));
    const p = phase;
    const body = chip
      ? Math.sign(sin(p))
      : sin(p + (wire || steel ? 0.91 * sin(p * ratio) : 0));
    const ring = sin(p * ratio);
    let x = 0;
    switch (pad) {
      case 0:
        x =
          (wire || steel || chip ? 0.67 * body + 0.42 * sin(p) : body) +
          (family === "punch" || kit === 0
            ? 0.45 * sin(3.01 * p) * Math.exp(-45 * t)
            : 0) +
          (grit ? 0.56 : sub ? 0.06 : 0.2) * sin(p * 2) * Math.exp(-u * 13) +
          noise * snap * (wood ? 0.57 : 0.34);
        break;
      case 1:
        x =
          // A pitched shell drops into the snare wires. The bottom head
          // rings longer in room and acoustic patches.
          (sin(p - 1.6 * Math.exp(-t * 160)) + 0.45 * ring) *
            Math.exp(-u * (wood || room ? 4 : 7)) +
          (brush ? 2.2 : 1.32) * (noise - 0.43 * low) +
          (1.2 * snap + 0.36 * Math.exp(-t * 65)) * hiss +
          (tape ? 0.34 * noise * sin(t * 470) : 0);
        break;
      case 2:
      case 3:
      case 10:
      case 11: {
        const alloy =
          sin(p * 5.7 + 2 * ring) * sin(p * ratio * 4.2) +
          0.54 * sin(p * 8.31 + sin(p * 3));
        x =
          hiss * (brush ? 1.9 : 1) +
          (pad === 11 ? 0.75 : wire ? 0.58 : 0.31) * alloy;
        if (pad === 11) x += 0.52 * ring;
        if (pad === 10) x *= 1 + 0.18 * sin(43 * t);
        break;
      }
      case 4: {
        const gap = 0.008 + 0.003 * ratio;
        x =
          (low + 0.35 * hiss) *
          (t < gap * 3 ? 0.2 + Math.exp(-(t % gap) * 380) : 0.6);
        break;
      }
      case 5:
        x = body + 0.7 * ring + 1.4 * noise * snap;
        break;
      case 6:
      case 7:
        x = body + 0.41 * ring * Math.exp(-u * 5) + 0.52 * noise * snap;
        break;
      case 8: {
        const other = sin(p * (1.2 + ratio * 0.09));
        x =
          wood || brush || room
            ? body + 0.68 * other + 0.51 * noise * snap
            : 0.6 * Math.sign(body) + 0.44 * Math.sign(other) + 0.17 * ring;
        break;
      }
      case 9:
        x = hiss * Math.min(1, u * 13) * (1 + 0.3 * sin(t * 113));
        break;
      case 12:
        x = sin(p) + 0.31 * sin(p * 2) + (grit ? 0.45 : 0.12) * sin(p * 3);
        break;
      case 13:
        x =
          body +
          0.57 * sin(p * 1.5) +
          0.41 * sin(p * 2.01) +
          0.32 * sin(p * 1.189);
        break;
      case 14:
        if (family === "crate") {
          const stroke = sin(tau * u * 1.25);
          x =
            (0.67 * sin(324 * stroke + 1.4 * sin(97 * stroke)) + 0.38 * low) *
            Math.min(1, Math.abs(stroke) * 3);
        } else if (family === "toy")
          x = sin(t * 2650 + 14 * sin(39 * t)) + 0.4 * sin(t * 5300);
        else if (family === "break")
          x = (0.55 * sin(1100 * t) + noise) * Math.exp(-(t % 0.047) * 64);
        else if (family === "reese")
          x = sin(526 * t + 1.7 * sin(1120 * t)) + 0.9 * sin(548 * t);
        else x = body + 0.27 * ring;
        break;
      case 15:
        x =
          (noise + sin(p * (1 + u * 2)) * 0.44) *
          (0.55 + 0.45 * sin(p * ratio * 0.04));
        break;
    }
    if (wood) x += 0.32 * ring * Math.exp(-u * 19);
    if (room) x += 0.32 * low * Math.min(1, u * 17);
    if (tape) x += 0.035 * noise;
    if (grit) x += 0.22 * Math.tanh(x * 6) * Math.exp(-u * 7);
    if (steel) x += 0.24 * sin(p * ratio * 1.71 + 1.5 * ring);
    if (wire) x += 0.21 * sin(p * 2.2 + 1.5 * body);
    if (sub && (pad === 0 || pad === 12))
      x += 0.19 * sin(0.5 * p) * Math.exp(-u * 5);
    if (glide) x += 0.19 * sin(p * (1.8 - u * 0.64));
    if (brush) x += 0.29 * low * Math.min(1, u * 25);
    if (metal || pad === 4) {
      rumble += cut * (x - rumble);
      x -= rumble;
    }
    filtered += damping * (x - filtered);
    const envelope =
      Math.exp(-u * (pad === 14 && family === "crate" ? 1.8 : decay)) *
      Math.min(1, t / attack, (duration - t) / 0.008);
    const value =
      Math.tanh(filtered * pressure * (pad === 0 ? 0.7 : 0.4)) * envelope;
    samples[i] = chip ? Math.round(value * 32) / 32 : value;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const trim = drive > 3 && (grit || steel || glide) ? 0.82 : 1;
  const scale = (trim * peaks[pad]) / Math.max(peak, 0.01);
  for (let i = 0; i < samples.length; i++) samples[i] *= scale;
  return buffer;
}
