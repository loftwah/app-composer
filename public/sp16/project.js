import { backing } from "./backing.js";
import { kits, presets } from "./library.js";
export const effects = [
  "clean",
  "filter",
  "echo",
  "drive",
  "crush",
  "room",
  "dub",
  "phone",
  "flange",
];
export const grid = "ZXCVASDFQWER1234",
  home = "ASDFJKL;QWERUIOP";
export const validLayout = (value) =>
  typeof value === "string" &&
  /^[A-Z0-9;,./]{16}$/.test(value) &&
  new Set(value).size === 16;
export const blank = () => ({ length: 32, hits: [] });
export const makePad = (source, i) => ({
  ...source,
  volume: 0.85,
  pan: 0,
  pitch: 0,
  attack: 0,
  decay: 0.015,
  start: 0,
  end: 1,
  reverse: false,
  mute: false,
  solo: false,
  lock: false,
  group: [2, 3].includes(i) ? 1 : 0,
  groove: 1,
  normalise: false,
  color: ["#ff7966", "#ff9271", "#ffad78", "#f7be83"][Math.floor(i / 4)],
});
export const pattern = (g) => ({
  length: g.steps,
  hits: g.hits.map(([pad, step, velocity = 1]) => ({
    pad,
    step,
    velocity,
    chance: 1,
    repeat: 1,
    offset: 0,
  })),
});
// Change one pad in one bar. Turning the row preserves each hit's settings.
export function arrangeBar(track, pad, bar, action, count, brush) {
  const start = bar * 16;
  if (!Number.isInteger(bar) || start < 0 || start + 16 > track.length)
    throw Error("Select a bar in this pattern.");
  const inRow = (h) => h.pad === pad && h.step >= start && h.step < start + 16;
  if (action === "spread") {
    if (!Number.isInteger(count) || count < 1 || count > 16)
      throw Error("Choose 1 to 16 hits.");
    const hits = track.hits.filter((h) => !inRow(h));
    for (let i = 0; i < count; i++)
      hits.push({ ...brush, pad, step: start + Math.floor((16 * i) / count) });
    return hits;
  }
  const shift = action === "earlier" ? 15 : 1;
  return track.hits.map((h) =>
    inRow(h) ? { ...h, step: start + ((h.step - start + shift) % 16) } : h,
  );
}
export function fresh(index = 0) {
  const g = presets[index];
  return {
    version: 1,
    scenes: [null, null, null, null],
    kit: g.kit,
    preset: index,
    bpm: g.bpm,
    swing: g.swing,
    swingDivision: 16,
    feel: 0,
    loopMute: false,
    loopSolo: false,
    bankB: false,
    backing: -1,
    bandStart: 0,
    bandBars: 0,
    talkLevel: 0.22,
    talkFade: 0.35,
    bandVolume: 0.55,
    drumVolume: 1,
    clickVolume: 0.5,
    human: 0,
    variation: 0,
    volume: 0.55,
    effect: "clean",
    wet: 0.35,
    tone: 0.55,
    fxPad: -1,
    metro: false,
    layer: true,
    pads: kits[g.kit].pads.map(makePad),
    patterns: [pattern(g), blank(), blank(), blank()],
    pattern: 0,
    chain: [],
    seed: 17,
    keys: grid,
    quantise: 1,
    winner: -1,
    bank: null,
    midi: {},
    repeat: 16,
  };
}
const keys = (obj, sample) =>
  Object.keys(obj).every((k) => Object.hasOwn(sample, k));
const shape = fresh();
export function validate(p) {
  const check = (v) => {
    if (!v) throw Error("Invalid SP-16 project");
  };
  const num = (v, a, b, int = false) =>
    check(
      Number.isFinite(v) && v >= a && v <= b && (!int || Number.isInteger(v)),
    );
  const id = (v, b) => num(v, 0, b, true);
  check(p?.version === 1 && effects.includes(p.effect));
  check(keys(p, shape));
  p.scenes ??= [null, null, null, null];
  check(Array.isArray(p.scenes) && p.scenes.length === 4);
  for (const scene of p.scenes) {
    if (scene === null) continue;
    check(
      keys(scene, {
        pattern: 0,
        drumVolume: 0,
        clickVolume: 0,
        bandVolume: 0,
        volume: 0,
        effect: 0,
        wet: 0,
        tone: 0,
        fxPad: 0,
        pads: 0,
      }),
    );
    for (const k of ["drumVolume", "clickVolume", "bandVolume"])
      if (Object.hasOwn(scene, k)) num(scene[k], 0, 1);
    id(scene.pattern, 3);
    num(scene.fxPad, -1, 15, true);
    check(effects.includes(scene.effect));
    for (const k of ["volume", "wet", "tone"]) num(scene[k], 0, 1);
    check(Array.isArray(scene.pads) && scene.pads.length === 16);
    for (const v of scene.pads) {
      check(Array.isArray(v) && v.length === 4);
      num(v[0], 0, 1);
      num(v[1], -1, 1);
      check(typeof v[2] === "boolean" && typeof v[3] === "boolean");
    }
  }
  p.feel ??= 0;
  p.backing ??= -1;
  p.bandVolume ??= 0.55;
  p.clickVolume ??= 0.5;
  p.drumVolume ??= 1;
  num(p.clickVolume, 0, 1);
  num(p.drumVolume, 0, 1);
  num(p.backing, -1, backing.length - 1, true);
  p.bandStart ??= 0;
  p.bandBars ??= 0;
  const bars = backing[p.backing]?.bars.length ?? 16;
  num(p.bandStart, 0, bars - 1, true);
  num(p.bandBars, 0, bars - p.bandStart, true);
  check(!p.bandStart || !!p.bandBars);
  p.talkLevel ??= 0.22;
  p.talkFade ??= 0.35;
  num(p.talkLevel, 0, 1);
  num(p.talkFade, 0.05, 5);
  num(p.bandVolume, 0, 1);
  p.loopMute ??= false;
  p.loopSolo ??= false;
  p.bankB ??= false;
  id(p.feel, 12);
  for (const k of ["loopSolo", "loopMute", "bankB", "metro", "layer"])
    check(typeof p[k] === "boolean");
  id(p.kit, kits.length - 1);
  id(p.preset, presets.length - 1);
  id(p.pattern, 3);
  num(p.bpm, 40, 240);
  num(p.swing, 0, 50);
  num(p.human, 0, 50);
  num(p.fxPad, -1, 15, true);
  num(p.winner, -1, 15, true);
  for (const k of ["variation", "volume", "wet", "tone", "quantise"])
    num(p[k], 0, 1);
  check(
    Array.isArray(p.chain) &&
      p.chain.length <= 32 &&
      Array.isArray(p.patterns) &&
      p.patterns.length === 4,
  );
  p.chain.forEach((v) => id(v, 3));
  for (const t of p.patterns) {
    check(keys(t, shape.patterns[0]));
    check(
      [16, 32, 64, 128].includes(t.length) &&
        Array.isArray(t.hits) &&
        t.hits.length <= 2048,
    );
    const cells = new Set();
    for (const h of t.hits) {
      check(keys(h, shape.patterns[0].hits[0]));
      const cell = h.step * 16 + h.pad;
      check(!cells.has(cell));
      cells.add(cell);
      id(h.pad, 15);
      id(h.step, t.length - 1);
      num(h.velocity, 0, 1);
      num(h.chance, 0, 1);
      num(h.offset, -0.5, 0.5);
      num(h.repeat, 1, 8, true);
    }
  }
  for (const pads of [p.pads, p.bank ?? p.pads]) {
    check(Array.isArray(pads) && pads.length === 16);
    for (const d of pads) {
      check(keys(d, shape.pads[0]));
      for (const k of ["mute", "solo", "normalise", "lock", "reverse"])
        check(typeof d[k] === "boolean");
      check(
        typeof d.name === "string" &&
          d.name.length <= 100 &&
          typeof d.id === "string" &&
          (/^(user-[a-f0-9-]{36}|silent)$/.test(d.id) ||
            kits.some((k) => k.pads.some((a) => a.id === d.id))) &&
          /^#[0-9a-f]{6}$/i.test(d.color),
      );
      for (const k of ["volume", "groove", "start", "end"]) num(d[k], 0, 1);
      num(d.pan, -1, 1);
      num(d.pitch, -24, 24);
      num(d.attack, 0, 2);
      num(d.decay, 0, 4);
      id(d.group, 16);
      check(d.start < d.end);
    }
  }
  check(validLayout(p.keys));
  check(
    [8, 12, 16, 24, 32].includes(p.repeat) && [8, 16].includes(p.swingDivision),
  );
  id(p.seed, 4294967295);
  check(p.midi && typeof p.midi === "object" && !Array.isArray(p.midi));
  for (const [note, v] of Object.entries(p.midi)) {
    check(/^[0-9]{1,3}$/.test(note));
    id(+note, 127);
    id(v, 15);
  }
  return p;
}
let db;
export async function store(key, value, remove = false) {
  db ??= await new Promise((resolve, reject) => {
    const req = indexedDB.open("spin-sp16", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("beats");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return new Promise((resolve, reject) => {
    const write = value !== undefined || remove,
      tx = db.transaction("beats", write ? "readwrite" : "readonly"),
      s = tx.objectStore("beats");
    const r = remove
      ? s.delete(key)
      : write
        ? s.put(value, key)
        : key
          ? s.get(key)
          : s.getAllKeys();
    tx.oncomplete = () => resolve(r.result);
    tx.onabort = () => reject(tx.error);
  });
}
async function stream(bytes, codec, max) {
  const reader = new Blob([bytes]).stream().pipeThrough(codec).getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if ((size += value.length) > max) {
      await reader.cancel();
      throw Error("Beat too large");
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
export async function encode(p) {
  const data = structuredClone(validate(p));
  data.midi = {};
  data.keys = grid;
  data.winner = -1;
  for (const pad of [...data.pads, ...(data.bank || [])])
    if (pad.id.startsWith("user-")) {
      pad.name = "Local sample";
      pad.id = "silent";
    }
  const bytes = await stream(
    JSON.stringify(data),
    new CompressionStream("gzip"),
    12000,
  );
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_");
}
export async function decode(code) {
  if (code.length > 16000) throw Error("Beat too large");
  const bytes = Uint8Array.from(
    atob(code.replaceAll("-", "+").replaceAll("_", "/")),
    (c) => c.charCodeAt(0),
  );
  const p = validate(
    JSON.parse(
      new TextDecoder().decode(
        await stream(bytes, new DecompressionStream("gzip"), 500000),
      ),
    ),
  );
  if ([...p.pads, ...(p.bank || [])].some((d) => d.id.startsWith("user-")))
    throw Error("Local audio cannot be linked");
  p.volume = Math.min(0.55, p.volume);
  for (const scene of p.scenes)
    if (scene) scene.volume = Math.min(0.55, scene.volume);
  p.midi = {};
  p.winner = -1;
  p.keys = grid;
  return p;
}
