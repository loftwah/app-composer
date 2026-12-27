import { store, validate, makePad } from "./project.js";

const MiB = 1024 * 1024;
const pads = (p) => [...p.pads, ...(p.bank || [])];
const ids = (p) =>
  new Set(
    pads(p)
      .map((d) => d.id)
      .filter((id) => id.startsWith("user-")),
  );
const maxBytes = 48 * MiB;

export async function hydrate(p, audio, loaded, msg) {
  for (const id of ids(p)) {
    if (loaded.has(id)) continue;
    try {
      const raw = await store(id);
      if (!(raw instanceof ArrayBuffer)) throw Error("Missing sample");
      loaded.set(id, await audio.addSample(id, raw));
    } catch {
      msg(
        "A local sample is missing or unreadable. Drop the recording onto its pad again.",
      );
    }
  }
}
function check(bytes, total) {
  if (!bytes || bytes > 32 * MiB || total + bytes > maxBytes)
    throw Error("Use up to 32 MB per sample and 48 MB per bundle.");
}
function base64(raw) {
  const bytes = new Uint8Array(raw);
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 24576) {
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
  }
  return chunks.join("");
}
export async function bundle(p, kitOnly = false) {
  const project = structuredClone(validate(p));
  const samples = {};
  let total = 0;
  for (const id of ids(project)) {
    const raw = await store(id);
    if (!(raw instanceof ArrayBuffer))
      throw Error("Restore missing samples before bundling.");
    check(raw.byteLength, total);
    total += raw.byteLength;
    samples[id] = base64(raw);
  }
  return new Blob([JSON.stringify({ project, samples, kitOnly })], {
    type: "application/json",
  });
}
export async function importProject(file, onKit = () => {}) {
  if (file.size > 65 * MiB) throw Error("Choose a project under 65 MB.");
  const data = JSON.parse(await file.text());
  if (!data?.project) return validate(data);
  const p = validate(data.project);
  if (data.kitOnly === true) onKit();
  const wanted = ids(p);
  if (!data.samples || Object.keys(data.samples).length !== wanted.size)
    throw Error("Bundle sample count mismatch.");
  const saved = [];
  let total = 0;
  try {
    for (const old of wanted) {
      const encoded = data.samples[old];
      if (
        typeof encoded !== "string" ||
        encoded.length > Math.ceil((32 * MiB) / 3) * 4
      )
        throw Error("Invalid bundled sample.");
      const input = atob(encoded);
      check(input.length, total);
      const raw = new Uint8Array(input.length);
      for (let i = 0; i < raw.length; i++) raw[i] = input.charCodeAt(i);
      total += raw.byteLength;
      const id = "user-" + crypto.randomUUID();
      await store(id, raw.buffer);
      saved.push(id);
      for (const pad of pads(p)) if (pad.id === old) pad.id = id;
    }
    return p;
  } catch (error) {
    await Promise.allSettled(saved.map((id) => store(id, undefined, true)));
    throw error;
  }
}

export function assignFiles(files, pads, start) {
  const slots = Array.from({ length: 16 }, (_, i) => (start + i) % 16).filter(
    (i) => !pads[i].lock,
  );
  const names = [
    /kick|bd\d*/,
    /snare|sd\d*/,
    /closed|chh/,
    /open|ohh/,
    /clap/,
    /rim/,
    /floor/,
    /tom/,
    /bell/,
    /shaker/,
    /crash/,
    /ride/,
    /bass|sub/,
    /stab/,
    /zap/,
    /sweep/,
  ];
  const jobs = files.map((file) => {
    const index = names.findIndex((r) => r.test(file.name.toLowerCase()));
    if (slots.includes(index)) {
      slots.splice(slots.indexOf(index), 1);
      return [file, index];
    }
    return [file];
  });
  for (const job of jobs) if (job.length === 1) job.push(slots.shift());
  return jobs.filter(([, i]) => i !== undefined);
}

export function snapEdges(audio, pad) {
  const buffer = audio.samples.get(audio.ensure(), pad.id);
  if (!buffer) throw Error("Restore the sample first.");
  const pcm = buffer.getChannelData(0);
  const edge = (v) => {
    const center = Math.round(v * pcm.length);
    for (let i = 0; i < buffer.sampleRate * 0.006; i++) {
      for (const j of [center - i, center + i])
        if (j > 0 && j < pcm.length && pcm[j] * pcm[j - 1] <= 0)
          return j / pcm.length;
    }
    return v;
  };
  const start = edge(pad.start),
    end = edge(pad.end);
  if (end > start) Object.assign(pad, { start, end });
}

// Decode serially and publish the new pads together. A corrupt file or a full
// disk leaves the kit untouched and rolls back the new samples only.
export async function mapSamples(files, pads, sel, audio, loaded) {
  if (!files.length || files.length > 16)
    throw Error("Select up to 16 sounds.");
  const jobs =
    files.length === 1 ? [[files[0], sel]] : assignFiles(files, pads, sel);
  if (jobs.length !== files.length || jobs.some(([, i]) => pads[i].lock))
    throw Error("Choose one file per unlocked pad.");
  const assigned = [];
  try {
    for (const [file, index] of jobs) {
      if (!file.size || file.size > 32 * MiB)
        throw Error("Choose sounds up to 32 MB each.");
      const id = "user-" + crypto.randomUUID();
      const raw = await file.arrayBuffer();
      const stats = await audio.addSample(id, raw);
      assigned.push({
        index,
        pad: makePad({ id, name: file.name.slice(0, 48) }, index),
      });
      await store(id, raw);
      loaded.set(id, stats);
    }
    return assigned;
  } catch (error) {
    for (const {
      pad: { id },
    } of assigned) {
      const buffer = audio.samples.custom.get(id);
      audio.samples.customBytes -= buffer.length * buffer.numberOfChannels * 4;
      audio.samples.custom.delete(id);
      loaded.delete(id);
      await store(id, undefined, true).catch(() => {});
    }
    throw error;
  }
}
