import { store, validate } from "./project.js";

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
export async function bundle(p) {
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
  return new Blob([JSON.stringify({ project, samples })], {
    type: "application/json",
  });
}
export async function importProject(file) {
  if (file.size > 65 * MiB) throw Error("Choose a project under 65 MB.");
  const data = JSON.parse(await file.text());
  if (!data?.project) return validate(data);
  const p = validate(data.project);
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
