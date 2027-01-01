import { readFileSync } from "node:fs";
import { parseMidi } from "../public/sp16/transfer.js";

const ordered = (notes) =>
  notes.map(([step, note, v]) => [step, note, Math.round(v * 127)])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);

function check(path) {
  if (!path) throw Error("Supply the edited MIDI file.");
  const reference = new URL("../public/drum-machines/daw/Four-bars.mid", import.meta.url);
  const original = parseMidi(readFileSync(reference)).tracks.get("1 / 10");
  const expected = ordered(original.notes);
  const snare = expected.find(([step, note]) => step === 4 && note === 38);
  snare[1] = 37;
  snare[2] = 120;
  const { tracks, bpm } = parseMidi(readFileSync(path));
  if (tracks.size !== 1) throw Error("Export one track and channel.");
  if (Math.abs(bpm - 92) > 0.01) throw Error("Include the 92 BPM tempo.");
  const [[key, track]] = tracks;
  const hits = ordered(track.notes);
  if (hits.length !== 48) throw Error("Expected 48 hits. Found " + hits.length + ".");
  let worst = 0;
  for (const [i, [step, note, v]] of expected.entries()) {
    const [at, pitch, velocity] = hits[i];
    if (pitch !== note || v !== velocity)
      throw Error(`At step ${step + 1} expected note ${note} at velocity ${v}. Found ${pitch} at ${velocity}.`);
    worst = Math.max(worst, Math.abs(step - at) * 15000 / 92);
  }
  if (worst > 10) throw Error("Timing moved by " + worst.toFixed(2) + " ms.");
  console.log(`48 hits matched. Track / channel ${key}. Largest shift ${worst.toFixed(2)} ms.`);
}

try {
  check(process.argv[2]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
