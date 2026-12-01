import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { makeTexture, textures } from "./signal.mjs";

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.error || result.status !== 0) {
    throw new Error(result.error?.message ?? result.stderr.trim());
  }
  return result.stdout;
}

function waveFile(samples, sampleRate) {
  const bytes = Buffer.alloc(44 + samples.length * 2);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(sampleRate, 24);
  bytes.writeUInt32LE(sampleRate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(samples.length * 2, 40);
  let peak = 0;
  for (const [index, sample] of samples.entries()) {
    const integer = Math.round(sample * 32767);
    bytes.writeInt16LE(integer, 44 + index * 2);
    peak = Math.max(peak, Math.abs(integer));
  }
  return { bytes, peak: peak / 32767 };
}

if (process.argv.length !== 3) throw new Error("Usage: node labs/tinnitus-audio/render.mjs <new-output-directory>");
const directory = resolve(process.argv[2]);
const ffmpeg = run("ffmpeg", ["-version"]).split("\n")[0];
run("ffprobe", ["-version"]);
await mkdir(dirname(directory), { recursive: true });
await mkdir(directory); // Refuse to overwrite any previous run.
const fixtures = [];
const sampleRate = 48000;

for (const [id, texture] of Object.entries(textures)) {
  const wave = join(directory, `${id}.wav`);
  const waveform = join(directory, `${id}-waveform.png`);
  const spectrum = join(directory, `${id}-spectrum.png`);
  const { bytes, peak } = waveFile(makeTexture(id, sampleRate), sampleRate);
  await writeFile(wave, bytes);
  const input = ["-hide_banner", "-loglevel", "error", "-nostdin", "-n", "-i", wave];
  run("ffmpeg", [...input, "-filter_complex", "showwavespic=s=1100x240:colors=0x7dacf5:scale=lin", "-frames:v", "1", "-update", "1", waveform]);
  run("ffmpeg", [...input, "-filter_complex", "showspectrumpic=s=1100x420:scale=log:fscale=log:color=fiery:legend=1", "-frames:v", "1", "-update", "1", spectrum]);
  const probe = JSON.parse(run("ffprobe", [
    "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=sample_rate,channels,codec_name:format=duration",
    "-of", "json", wave,
  ]));
  const files = await Promise.all([wave, waveform, spectrum].map(async (file) => ({
    name: basename(file), sha256: createHash("sha256").update(await readFile(file)).digest("hex"),
  })));
  fixtures.push({
    name: texture.name,
    peakDigitalFullScale: peak,
    peakDbfs: Number((20 * Math.log10(peak)).toFixed(2)),
    probe,
    files,
  });
}
await writeFile(join(directory, "receipt.json"), JSON.stringify({
  purpose: "Bench-generated synthetic digital signals. No sound pressure or hearing thresholds.",
  ffmpeg,
  fixtures,
}, null, 2) + "\n");
console.log(`Generated ${fixtures.length} WAV fixtures, six charts and a receipt in ${directory}. The command never opens an audio output device.`);
