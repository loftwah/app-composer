#!/usr/bin/env node
// Measure Spin's drum sounds and rendered grooves with FFmpeg.
// Usage:
//   node tools/spin-audio/audit.mjs --out tools/spin-audio/report.json [--beats-dir dir] [--render-missing-before]
// Works before and after the audio engine upgrade; sample pads decode from
// public/spin-brand/sounds, synthesised pads render through spin-drums.mjs.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { banks, sounds } from '../../src/lib/spin-sounds.mjs';
import { grooves, renderBeat } from '../../src/browser/spin-beats.mjs';
import { synthDrum } from '../../src/browser/spin-drums.mjs';
import { allVoices, chooseVariant } from '../../src/lib/spin-voice.mjs';

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const out = arg('--out') ?? 'tools/spin-audio/report.json';
const beatsDir = arg('--beats-dir');
const renderMissingBefore = args.includes('--render-missing-before');
const beforeDir = 'tools/spin-audition/before';
const rate = 44100;
const scratch = mkdtempSync(join(tmpdir(), 'spin-audit-'));
const cache = new Map();

function ffmpeg(input, output, extra = []) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', input, ...extra, output], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg failed for ' + input + ': ' + r.stderr);
}

function decode(path) {
  if (cache.has(path)) return cache.get(path);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', String(rate), '-']);
  if (r.status !== 0) throw new Error('ffmpeg decode failed for ' + path + ': ' + r.stderr?.toString());
  const raw = r.stdout;
  const data = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
  const copy = new Float32Array(data.length);
  copy.set(data);
  cache.set(path, copy);
  return copy;
}

function buffer(data, sampleRate = rate) {
  return {
    sampleRate,
    length: data.length,
    duration: data.length / sampleRate,
    numberOfChannels: 1,
    getChannelData: () => data,
  };
}

const offline = {
  sampleRate: rate,
  createBuffer(_, length, sampleRate = rate) {
    const data = new Float32Array(length);
    return buffer(data, sampleRate);
  },
};

function synthAudio(pad) {
  return synthDrum(offline, pad).getChannelData(0);
}

function sampleAudio(pad, variant = pad) {
  return decode('public/spin-brand/sounds/' + variant.id + '.mp3');
}

function peaksHex(audio) {
  let peak = 0;
  for (let i = 0; i < audio.length; i++) peak = Math.max(peak, Math.abs(audio[i]));
  if (!(peak > 1e-12)) return '0'.repeat(24);
  let out = '';
  for (let b = 0; b < 24; b++) {
    const lo = Math.round((b * audio.length) / 24);
    const hi = Math.max(lo + 1, Math.round(((b + 1) * audio.length) / 24));
    let m = 0;
    for (let i = lo; i < Math.min(hi, audio.length); i++) m = Math.max(m, Math.abs(audio[i]));
    out += Math.min(15, Math.max(0, Math.round((m / peak) * 15))).toString(16);
  }
  return out;
}

function metadataCheck(pad, variant, samples) {
  if (!('kit' in pad) && !('index' in pad)) {
    const measuredMs = Math.round((samples.length / rate) * 1000);
    return {
      msMatch: Math.abs(measuredMs - (variant.ms ?? pad.ms)) <= 2,
      peaksMatch: variant.peaks === undefined ? true : peaksHex(samples) === variant.peaks,
      reportedMs: variant.ms ?? pad.ms,
      measuredMs,
    };
  }
  return {};
}

function padAudio(pad) {
  if ('index' in pad) return synthPadAudio(pad);
  if (pad.kit) return synthAudio(pad);
  return sampleAudio(pad);
}

// The Arcade pads are procedural in spin-audio.mjs (not drum samples). Give
// the audit a simple bounded placeholder rather than pretending to decode one.
function synthPadAudio(pad) {
  const data = new Float32Array(Math.max(1, Math.round((pad.ms / 1000) * rate)));
  return data;
}

function measure(samples) {
  let peak = 0, sum = 0, dc = 0, clipped = 0, first = -1, last = -1;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    const a = Math.abs(v);
    if (a > peak) peak = a;
    sum += v * v;
    dc += v;
    if (a >= 0.999) clipped++;
    if (a > 0.01) {
      if (first < 0) first = i;
      last = i;
    }
  }
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  const blocks = [];
  for (let i = 0; i + 2205 <= samples.length; i += 2205) {
    let e = 0;
    for (let j = i; j < i + 2205; j++) e += samples[j] * samples[j];
    blocks.push(Math.sqrt(e / 2205));
  }
  const strongest = Math.max(0, ...blocks);
  const active = blocks.filter((b) => b >= strongest * 0.1);
  const activeRms = active.length ? Math.sqrt(active.reduce((s, b) => s + b * b, 0) / active.length) : rms;
  const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(2) : -120);
  return {
    ms: Math.round((samples.length / rate) * 1000),
    peakDb: db(peak),
    rmsDb: db(rms),
    activeRmsDb: db(activeRms),
    crestDb: +(db(peak) - db(rms)).toFixed(2),
    dc: +Math.abs(dc / Math.max(1, samples.length)).toFixed(5),
    clipped,
    silent: peak < 0.01,
    onsetMs: first < 0 ? null : Math.round((first / rate) * 1000),
    tailMs: last < 0 ? 0 : Math.round((last / rate) * 1000),
  };
}

function writeWav(path, samples) {
  const pcm = Buffer.alloc(44 + samples.length * 4);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + samples.length * 4, 4); pcm.write('WAVE', 8);
  pcm.write('fmt ', 12); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(3, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(rate, 24); pcm.writeUInt32LE(rate * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(32, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(samples.length * 4, 40);
  Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength).copy(pcm, 44);
  writeFileSync(path, pcm);
}

function encodeMp3(samples, path) {
  const wav = join(scratch, 'render.wav');
  writeWav(wav, samples);
  ffmpeg(wav, path, ['-codec:a', 'libmp3lame', '-b:a', '128k']);
}

const report = { generatedAt: new Date().toISOString(), sounds: [], variants: [], kits: {}, effectBanks: {} };

for (const sound of sounds) {
  if ('index' in sound) continue; // Arcade riffs are sequences, not one-shots.
  const data = padAudio(sound);
  const bank = Object.keys(banks).find((name) => banks[name].includes(sound));
  const m = measure(data);
  report.sounds.push({ id: sound.id, bank, title: sound.title, synth: !!sound.kit, fileMs: sound.ms, category: sound.category, ...metadataCheck(sound, sound, data), ...m });
  if ('kit' in sound) continue;
  for (const variant of allVoices(sound)) {
    if (variant === sound || variant.id === sound.id) continue;
    const vd = sampleAudio(sound, variant);
    report.variants.push({ id: variant.id, parent: sound.id, bank, title: sound.title, category: sound.category, ...metadataCheck(sound, variant, vd), ...measure(vd) });
  }
  if (renderMissingBefore) {
    const dest = join(beforeDir, sound.id + '.mp3');
    if (!existsSync(dest)) encodeMp3(data, dest);
  }
}

for (const [name, pads] of Object.entries(banks)) {
  if (!grooves[name]) continue;
  const groove = grooves[name];
  const clips = [];
  const maps = [];
  const beatPads = [];
  for (let i = 0; i < 16; i++) {
    const pad = pads.length === 16 ? pads[i] : (banks['Boom Bap'][i % 8] ?? pads[0]);
    beatPads.push(pad);
    if ('index' in pad || 'kit' in pad) {
      const audio = 'kit' in pad ? synthAudio(pad) : new Float32Array(100);
      clips.push(buffer(audio));
      maps.push(new Map([[pad.id, audio]]));
    } else {
      const primary = padAudio(pad);
      clips.push(buffer(primary));
      const map = new Map([[pad.id, primary]]);
      for (const variant of allVoices(pad)) {
        if (variant === pad || variant.id === pad.id) continue;
        if (existsSync('public/spin-brand/sounds/' + variant.id + '.mp3')) map.set(variant.id, sampleAudio(pad, variant));
      }
      maps.push(map);
    }
  }
  const pick = (padIndex, level, hit) => {
    const pad = beatPads[padIndex];
    if (!pad || 'index' in pad) return undefined;
    const variant = chooseVariant(pad, level, hit);
    const data = maps[padIndex]?.get(variant.id);
    return data ? buffer(data) : undefined;
  };
  const rendered = renderBeat(offline, groove, clips, { pads: beatPads, pick });
  const samples = rendered.getChannelData(0);
  const m = measure(samples);
  report.kits[name] = { bpm: groove.bpm, swing: groove.swing, loopMs: m.ms, ...m };
  if (beatsDir) {
    mkdirSync(beatsDir, { recursive: true });
    encodeMp3(samples, join(beatsDir, name.toLowerCase().replaceAll(' ', '-') + '.mp3'));
  }
}

for (const name of Object.keys(banks)) {
  if (grooves[name]) continue;
  // Eight-pad sound boards borrow the Boom Bap groove on their second row.
  if (banks[name].some((p) => 'index' in p)) continue;
  const groove = grooves['Boom Bap'];
  const pads = banks[name];
  const clips = [];
  const beatPads = [];
  for (let i = 0; i < 16; i++) {
    const pad = banks['Boom Bap'][i % 8];
    beatPads.push(pad);
    clips.push(buffer(pad.kit ? synthAudio(pad) : sampleAudio(pad)));
  }
  const rendered = renderBeat(offline, groove, clips);
  report.effectBanks[name] = measure(rendered.getChannelData(0));
}

writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
rmSync(scratch, { recursive: true, force: true });
const values = Object.values(report.kits);
const clipped = values.reduce((sum, k) => sum + (k.clipped > 0 ? 1 : 0), 0);
const all = [...report.sounds, ...report.variants];
const metaBad = all.filter((s) => s.msMatch === false || s.peaksMatch === false).length;
console.log(
  `Audited ${report.sounds.length} sounds + ${report.variants.length} variants and ${values.length} kit grooves → ${out}\n` +
    `Groove peaks: ${Math.min(...values.map((k) => k.peakDb)).toFixed(2)} to ${Math.max(...values.map((k) => k.peakDb)).toFixed(2)} dBFS; ` +
    `${clipped} clipped grooves; ${all.filter((s) => s.silent).length} silent; ${metaBad} metadata mismatches.`,
);
