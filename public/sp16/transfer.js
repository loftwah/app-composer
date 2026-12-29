import { sequence } from "./audio.js";
export const mpPads = [0, 12, 1, 5, 2, 11, 3, 4, 6, 7, 14, 10, 15, 9, 8, 13];
function check(ok) {
  if (!ok)
    throw Error(
      "Check the file. Use MIDI type 0 or 1 with beat timing, or an MP-16 beat.",
    );
}
export function parseMidi(bytes) {
  let pos = 0,
    end = bytes.length;
  const read = () => {
    check(pos < end);
    return bytes[pos++];
  };
  const int = (n) => {
    let v = 0;
    while (n--) v = v * 256 + read();
    return v;
  };
  const vlq = () => {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const b = read();
      n = n * 128 + (b & 127);
      if (b < 128) return n;
    }
    check(false);
  };
  check(int(4) === 0x4d546864 && int(4) === 6 && int(2) < 2);
  const count = int(2),
    ppq = int(2),
    tracks = new Map();
  check(count <= 256 && ppq && ppq < 32768);
  let bpm = 0,
    ignored = 0,
    hits = 0;
  for (let t = 1; t <= count; t++) {
    end = bytes.length;
    check(int(4) === 0x4d54726b);
    end = int(4) + pos;
    check(end <= bytes.length);
    let tick = 0,
      last = 0;
    const groups = [];
    while (pos < end) {
      tick += vlq();
      let status = read();
      if (status < 128) {
        check(last);
        status = last;
        pos--;
      }
      if (status >= 240) {
        last = 0;
        check([240, 247, 255].includes(status));
        const type = status === 255 ? read() : -1,
          n = vlq();
        check(pos + n <= end);
        if (type === 81 && n === 3 && !bpm) bpm = 60000000 / int(3);
        else {
          pos += n;
          if (type !== 47) ignored++;
        }
        continue;
      }
      last = status;
      const cmd = status >> 4,
        note = read(),
        v = cmd === 12 || cmd === 13 ? 0 : read();
      check(note < 128 && v < 128);
      if (cmd === 9 && v) {
        check(++hits <= 16384);
        const key = t + " / " + ((status & 15) + 1);
        if (!tracks.has(key)) {
          const g = { notes: [] };
          tracks.set(key, g);
          groups.push(g);
        }
        tracks.get(key).notes.push([(tick * 4) / ppq, note, v / 127]);
      } else if (cmd !== 8 && cmd !== 9) ignored++;
    }
    for (const g of groups) g.length = (tick * 4) / ppq;
  }
  check(tracks.size);
  return { tracks, bpm, ignored };
}
export function parseMP(s) {
  const q = s.list?.[s.seq];
  check(
    Number.isInteger(q?.bars) &&
      q.bars >= 1 &&
      q.bars <= 8 &&
      Array.isArray(q.tracks) &&
      q.tracks.length <= 64,
  );
  const tracks = new Map();
  let ignored = 0;
  q.tracks.forEach((t, i) => {
    if (!t) return;
    const notes = [],
      length = q.bars * 16;
    check(
      Array.isArray(t.notes) &&
        t.notes.length <= 16384 &&
        Number.isInteger(t.shift) &&
        Math.abs(t.shift) <= 48,
    );
    for (const [tick, pad, v, mode, , tc] of t.notes) {
      check(
        Number.isInteger(tick) &&
          tick >= 0 &&
          Number.isFinite(v) &&
          v >= 0 &&
          v <= 2 &&
          Number.isInteger(tc) &&
          tc >= 0 &&
          tc <= 8,
      );
      if (
        !Number.isInteger(pad) ||
        pad < 0 ||
        pad >= 16 ||
        mode ||
        tick >= length * 24
      ) {
        ignored++;
        continue;
      }
      const w = [1, 96, 48, 32, 24, 16, 12, 8, 6][tc];
      const off =
        tc && Math.floor(tick / w) % 2
          ? Math.round((w * 2 * (s.swing - 50)) / 100)
          : 0;
      notes.push([
        ((tick + t.shift + off) / 24 + length) % length,
        mpPads[pad],
        Math.min(1, v),
      ]);
    }
    if (notes.length) tracks.set(String(i + 1), { notes, length });
  });
  check(tracks.size);
  return { tracks, bpm: s.bpm, ignored, mp: true };
}
export function convert(track, map) {
  const length = [16, 32, 64, 128].find((n) => track.length <= n + 0.00001);
  if (!length) throw Error("Choose a clip of eight bars or less.");
  const hits = [],
    cells = new Map();
  let lost = 0;
  for (const [t, n, velocity] of track.notes) {
    const pad = map ? map.indexOf(n) : n;
    if (pad < 0) {
      lost++;
      continue;
    }
    const step = Math.round(t),
      key = pad + ":" + step;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ t, pad, velocity });
  }
  // Preserve evenly spaced rolls before rounding their individual hits.
  const used = new Set();
  for (const group of cells.values()) {
    const first = group.find((x) => !used.has(x));
    if (!first) continue;
    const { pad, t, velocity } = first;
    const start = Math.round(t),
      step = start % length;
    let repeat = 1;
    for (let count = 8; count >= 2; count--) {
      const candidates = group.concat(cells.get(pad + ":" + (start + 1)) || []);
      const roll = Array.from({ length: count }, (_, i) =>
        candidates.find(
          (x) =>
            !used.has(x) &&
            x.velocity === velocity &&
            Math.abs(x.t - t - i / count) < 0.00001,
        ),
      );
      if (roll.every(Boolean)) {
        repeat = count;
        roll.forEach((x) => used.add(x));
        break;
      }
    }
    if (hits.some((h) => h.pad === pad && h.step === step)) continue;
    used.add(first);
    hits.push({ step, pad, velocity, offset: t - start, chance: 1, repeat });
  }
  lost = track.notes.length - hits.reduce((n, h) => n + h.repeat, 0);
  if (!hits.length)
    throw Error("No matching notes. Check the map and channel.");
  return { pattern: { length, hits }, lost };
}
export function toMP(p) {
  const { length, list } = sequence(p);
  if (length > 128 || length % 16) throw Error("Use up to eight bars.");
  const state = {
    bpm: p.bpm,
    swing: 50,
    tc: 4,
    volume: 0.82,
    cut: 1,
    seq: 0,
    tr: 0,
    bank: 0,
    prog: {},
    list: Array.from({ length: 8 }, () => ({
      bars: 1,
      tracks: [
        {
          kit: 0,
          shift: 0,
          mute: false,
          solo: false,
          groove: false,
          notes: [],
        },
      ],
    })),
    song: [],
    grv: null,
    gname: "",
    groove: false,
    gstrength: 100,
    grooves: [],
    clips: {},
    programs: [],
    mutes: {},
    mix: { click: 100, drums: 100, bass: 100, synth: 100, fx: 100 },
  };
  state.list[0].bars = length / 16;
  state.list[0].tracks[0].notes = list.map((h) => {
    const pad = mpPads.indexOf(h.index);
    return [
      Math.round(h.time * 24) % (length * 24),
      pad,
      h.velocity,
      0,
      pad,
      0,
      8,
    ];
  });
  return state;
}
export function files(el, audio, route, read, open, download, msg) {
  let source,
    serial = 0;
  const input = el("smf"),
    track = el("smfTrack"),
    map = el("fileMap"),
    button = el("commitBeat"),
    report = el("report");
  map.replaceChildren(
    ...["Drums", "Linear", "Custom"].map((m) => new Option(m, m)),
  );
  function preview() {
    button.disabled = true;
    try {
      const part = source.tracks.get(track.value);
      const result = convert(part, source.mp ? null : route.mapping(map.value));
      const bpm = source.bpm || read().bpm;
      check(Number.isFinite(bpm) && bpm >= 39.999 && bpm <= 240.001);
      const next = structuredClone(read());
      next.bpm = Math.round(bpm * 10) / 10;
      next.patterns[next.pattern] = result.pattern;
      Object.assign(next, {
        human: 0,
        variation: 0,
        swing: 0,
        feel: 0,
        chain: [],
        loopMute: false,
      });
      report.textContent =
        part.notes.length +
        " notes · " +
        result.pattern.length / 16 +
        " bars · " +
        next.bpm +
        " BPM · " +
        result.lost +
        " skipped or overlapping · " +
        source.ignored +
        " other events ignored. Replaces this pattern and resets swing, feel, variation and chain. Keeps your sounds and mixer. Timing includes swing. MP percussion is approximate.";
      button.disabled = false;
      return next;
    } catch (e) {
      report.textContent = e.message;
    }
  }
  track.onchange = map.onchange = preview;
  input.onchange = async () => {
    const id = ++serial;
    button.disabled = true;
    source = null;
    track.replaceChildren();
    try {
      const f = input.files[0];
      check(f && f.size <= 4000000);
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (id !== serial) return;
      source = /\.json$/i.test(f.name)
        ? parseMP(JSON.parse(new TextDecoder().decode(bytes)))
        : parseMidi(bytes);
      map.disabled = !!source.mp;
      for (const k of source.tracks.keys()) track.add(new Option(k, k));
      preview();
    } catch (e) {
      report.textContent = e.message;
    }
  };
  button.onclick = async () => {
    try {
      const next = preview();
      if (next) {
        await open(next);
        msg("Pattern loaded. Undo restores your beat.");
      }
    } catch (e) {
      msg(e.message);
    }
  };
  el("mpBeat").onclick = () => {
    try {
      if (
        confirm(
          "Export audible notes only? Dusty 12 replaces the sounds. Mixer settings, effects and personal samples stay here. Extra percussion differs.",
        )
      )
        download(new Blob([JSON.stringify(toMP(read()))]), "json", "MP-16");
    } catch (e) {
      msg(e.message);
    }
  };
  const bulk = el("bulk");
  bulk.onclick = async () => {
    const source = structuredClone(read()),
      groups = [
        [0, 12],
        [1, 4, 5],
        [2, 3],
        [6, 7, 8, 9, 10, 11, 13, 14, 15],
      ];
    const frames = ((sequence(source).length * 15) / source.bpm) * 44100;
    if ((frames + 132300) * 16 > 128 * 1024 * 1024)
      return msg("Shorten the chain for a group export.");
    bulk.disabled = true;
    try {
      for (const [i, group] of groups.entries()) {
        msg("Rendering group " + (i + 1) + " of 4");
        download(
          await audio.exportWav(group, 44100, 16, true, source),
          "wav",
          ["Kicks", "Snares", "Hats", "Percussion"][i],
        );
      }
      msg(
        "Check Downloads for four WAVs. Allow multiple downloads if prompted.",
      );
    } catch (e) {
      msg(e.message);
    } finally {
      bulk.disabled = false;
    }
  };
}
