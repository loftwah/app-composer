import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { banks, sounds } from '../src/lib/spin-sounds.mjs';
import { kits, kitPads } from '../src/lib/spin-kits.mjs';
import { allVoices, chooseVariant, padVariants, padMixGain, velocityGain } from '../src/lib/spin-voice.mjs';
import { grooves, renderBeat } from '../src/browser/spin-beats.mjs';
import { synthDrum } from '../src/browser/spin-drums.mjs';

const rate = 44100;
const liveKits = JSON.parse(readFileSync('src/lib/spin-live-kits.json', 'utf8'));
const baseline = JSON.parse(readFileSync('tools/spin-audio/baseline.json', 'utf8'));
const categoryTargets = {
  kick: -14.5, snare: -17, clap: -18.5, hat: -21.5, 'open-hat': -22, perc: -20.5,
  rim: -20, shaker: -21.5, clave: -20.5, tom: -18, bass: -16, crash: -21,
  ride: -21.5, bell: -20, fx: -19, texture: -20,
};
const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

function decode(path) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', String(rate), '-']);
  assert.equal(r.status, 0, path + ': ' + r.stderr?.toString());
  const raw = r.stdout;
  const data = new Float32Array(raw.byteLength / 4);
  Buffer.from(raw).copy(Buffer.from(data.buffer));
  return data;
}

function peaksHex(audio) {
  let peak = 0;
  for (const x of audio) peak = Math.max(peak, Math.abs(x));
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

function measure(audio) {
  let peak = 0, sum = 0, dc = 0, clipped = 0;
  for (const x of audio) {
    const a = Math.abs(x);
    if (a > peak) peak = a;
    sum += x * x;
    dc += x;
    if (a >= 0.999) clipped++;
  }
  return { peak, rms: Math.sqrt(sum / Math.max(1, audio.length)), dc: Math.abs(dc / Math.max(1, audio.length)), clipped };
}

function fakeContext() {
  return {
    sampleRate: rate,
    createBuffer(_, length, sampleRate = rate) {
      const data = new Float32Array(length);
      return { sampleRate, length, duration: length / sampleRate, numberOfChannels: 1, getChannelData: () => data };
    },
  };
}

test('all original share links, kit keys and pad titles remain available', () => {
  const current = new Map(sounds.map((s) => [s.id, s]));
  for (const old of baseline.sounds) assert.ok(current.has(old.id), 'missing legacy sound id ' + old.id);
  for (const key of ['Night Bus', 'Block Party', 'Jazz Club', 'Tape Room', 'Carnival', 'Stomp', 'Boom Bap', 'Trap', 'Acid House', 'Warehouse', 'Jungle', 'Dusty Vinyl', 'Miami Bass', 'UK Garage', 'Bit Crush', 'Dub Space', 'Neon Disco', 'Hardcore', 'Found Rhythm']) {
    assert.ok(kits[key], key);
    assert.equal(banks[key].length, 16, key);
  }
  assert.equal(sounds.length, 392);
  assert.equal(new Set(sounds.map((s) => s.id)).size, sounds.length);
  assert.equal(banks['Night Bus'][0].title, 'Kick');
  assert.equal(banks.Jungle[0].title, 'Kick');
  assert.equal(banks.Jungle[11].title, 'Shaker');
  assert.equal(banks.Jungle[15].title, 'Zap');
  assert.equal(banks['Found Rhythm'][0].title, 'Washer thump');
  assert.equal(banks['Found Rhythm'][15].title, 'Chair pump');
  assert.equal(banks['Boom Bap'][0].id, 'bap-kick');
  assert.equal(banks.Trap[6].title, '808 F');
});

test('curated library covers velocity layers, round robins, chokes and stacked drums', () => {
  const allPads = Object.values(banks).flat();
  for (const [name, group] of Object.entries(banks)) {
    if (!(name in kits)) continue;
    for (const pad of group) {
      assert.ok(pad.category, pad.id + ' category');
      assert.ok(pad.category in categoryTargets, pad.id + ' known category ' + pad.category);
    }
  }
  const kitBanks = Object.entries(banks).filter(([name]) => name in kits).flatMap(([, group]) => group);
  const samplePads = kitBanks.filter((p) => !('kit' in p) && !('index' in p));
  const layerPads = samplePads.filter((p) => p.layers?.length);
  const rrPads = samplePads.filter((p) => p.rr?.length);
  const chokes = samplePads.filter((p) => p.choke);
  assert.ok(layerPads.length >= 30, 'velocity layers: ' + layerPads.length);
  assert.ok(rrPads.length >= 40, 'round robins: ' + rrPads.length);
  assert.ok(chokes.length >= 20, 'choke pads: ' + chokes.length);
  for (const name of ['Jazz Club', 'Tape Room', 'Night Bus', 'Block Party', 'Boom Bap', 'Trap', 'Acid House', 'Dusty Vinyl', 'Miami Bass', 'UK Garage', 'Dub Space', 'Neon Disco', 'Hardcore']) {
    for (const pad of banks[name]) {
      if (pad.category === 'hat' || pad.category === 'open-hat') assert.equal(pad.choke, 'hat', name + ' ' + pad.id);
    }
  }
  assert.deepEqual(banks.Jungle[1].source, ['pf-22', 'pf-26']);
  assert.ok(banks['Boom Bap'][1].layers.length > 0);
  assert.ok(banks['Jazz Club'][2].rr.length > 0);
  for (const kit of ['Trap', 'Acid House', 'Warehouse', 'Jungle', 'Dusty Vinyl', 'Miami Bass', 'UK Garage', 'Dub Space', 'Neon Disco', 'Hardcore']) {
    assert.ok(banks[kit].some((p) => p.category === 'bass'), kit + ' bass pad');
  }
  assert.ok(banks['Bit Crush'].every((p) => p.kit === 'Bit Crush'));
  assert.ok(banks['Found Rhythm'].every((p) => p.kit === 'Found Rhythm'));
});

test('voice selection is deterministic and velocity-aware', () => {
  const hat = banks['Jazz Club'][2];
  const soft = chooseVariant(hat, 0.4, 0);
  assert.equal(soft.id, 'jazz-club-2-soft');
  assert.equal(chooseVariant(hat, 0.4, 5).id, 'jazz-club-2-soft');
  const hard = [0, 1, 2, 3, 4].map((strike) => chooseVariant(hat, 1, strike).id);
  assert.equal(hard[0], 'jazz-club-2');
  assert.equal(hard[1], 'jazz-club-2-rr2');
  assert.equal(hard[2], 'jazz-club-2-rr3');
  assert.equal(hard[3], 'jazz-club-2');
  assert.equal(chooseVariant(banks['Bit Crush'][0], 0.3, 2).id, 'bit-crush-0');
  assert.ok(velocityGain(hat, 1) > velocityGain(hat, 0.45));
  assert.equal(velocityGain(hat, 0), 0);
  assert.ok(padVariants(hat).length > 1);
  assert.deepEqual(padVariants(banks['Bit Crush'][0]), []);
  assert.equal(allVoices(banks['Bit Crush'][0]).length, 1);
});

test('every kit pad resolves to an asset or synthesised buffer', () => {
  for (const [bank, group] of Object.entries(banks)) {
    for (const pad of group) {
      if ('index' in pad) continue;
      if ('kit' in pad) {
        assert.ok(kits[pad.kit], pad.id + ' synth kit');
        assert.ok(pad.drum >= 0 && pad.drum < 16, pad.id + ' drum');
        assert.ok(pad.ms > 50 && pad.ms < 4500, pad.id + ' ms');
        if (pad.kit === 'Found Rhythm') assert.equal(kitPads('Found Rhythm')[pad.drum].title, pad.title);
        continue;
      }
      const primary = 'public/spin-brand/sounds/' + pad.id + '.mp3';
      assert.ok(existsSync(primary), 'missing ' + primary);
      assert.match(pad.peaks, /^[0-9a-f]{24}$/, pad.id);
      assert.ok(pad.ms > 50 && pad.ms < 4500, pad.id + ' ms');
      if (!(bank in kits)) continue;
      assert.ok(pad.name && pad.by && pad.license && pad.url, pad.id + ' credit');
      assert.match(pad.url, /^https:\/\//, pad.id + ' url');
      assert.ok(['CC0', 'CC BY 4.0'].includes(pad.license), pad.id + ' license');
      for (const variant of allVoices(pad)) {
        if (variant === pad || variant.id === pad.id) continue;
        const file = 'public/spin-brand/sounds/' + variant.id + '.mp3';
        assert.ok(existsSync(file), 'missing variant ' + file);
        assert.match(variant.peaks, /^[0-9a-f]{24}$/, variant.id);
        assert.ok(variant.name && variant.by && variant.license && variant.url, variant.id + ' credit');
        assert.ok(variant.max === undefined || (variant.max > 0 && variant.max <= 1), variant.id + ' max');
      }
    }
  }
});

test('sample metadata matches decoded audio and generated assets stay clean', (t) => {
  if (!hasFfmpeg) return t.skip('ffmpeg is not available');
  const checked = new Set();
  const check = (desc, expectedMs, expectedPeaks, drumAsset) => {
    if (checked.has(desc.id)) return;
    checked.add(desc.id);
    const path = 'public/spin-brand/sounds/' + desc.id + '.mp3';
    const f = statSync(path);
    assert.ok(f.size > 500 && f.size < 60000, desc.id + ' file size ' + f.size);
    const audio = decode(path);
    const ms = Math.round((audio.length / rate) * 1000);
    assert.ok(Math.abs(ms - expectedMs) <= 2, `${desc.id}: ms ${ms} != ${expectedMs}`);
    assert.equal(peaksHex(audio), expectedPeaks, desc.id + ' peaks mismatch');
    const m = measure(audio);
    assert.ok(m.peak > 0.02, desc.id + ' silent');
    if (drumAsset) {
      assert.ok(m.peak < 0.92, desc.id + ' peak ' + m.peak);
      assert.equal(m.clipped, 0, desc.id + ' clipped samples');
    }
    if (drumAsset) assert.ok(m.dc < 0.03, desc.id + ' dc ' + m.dc);
  };
  for (const [bank, group] of Object.entries(banks)) {
    for (const pad of group) {
      if ('index' in pad || 'kit' in pad) continue;
      const drumAsset = bank in kits;
      check(pad, pad.ms, pad.peaks, drumAsset);
      for (const variant of allVoices(pad)) {
        if (variant === pad || variant.id === pad.id) continue;
        check(variant, variant.ms, variant.peaks, drumAsset);
      }
    }
  }
  assert.ok(checked.size >= 400, 'checked ' + checked.size + ' files');
});

test('dense rendered grooves are headroom-safe and chokes cut open hats', () => {
  const context = fakeContext();
  const clip = context.createBuffer(1, rate, rate);
  clip.getChannelData(0).fill(0.6);
  const padDefs = Array.from({ length: 16 }, (_, i) => ({
    id: 'test-' + i,
    category: i === 0 ? 'kick' : i === 1 ? 'snare' : i === 2 ? 'hat' : i === 3 ? 'open-hat' : 'perc',
    choke: i === 2 || i === 3 ? 'hat' : undefined,
  }));
  const dense = {
    bpm: 174,
    swing: 0.06,
    hits: Array.from({ length: 16 }, (_, i) =>
      i === 2 || i === 3 ? [] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    ),
  };
  const loop = renderBeat(context, dense, padDefs.map(() => clip), { pads: padDefs });
  const out = loop.getChannelData(0);
  let peak = 0, clipped = 0;
  for (const x of out) {
    peak = Math.max(peak, Math.abs(x));
    if (Math.abs(x) >= 0.999) clipped++;
  }
  assert.equal(loop.length, Math.round((rate * 60 / dense.bpm / 4) * 32));
  assert.ok(peak <= 0.85, 'dense peak ' + peak);
  assert.equal(clipped, 0);

  const chokeContext = fakeContext();
  const long = chokeContext.createBuffer(1, 8000, 8000);
  long.getChannelData(0).fill(0.5);
  const chokeGroove = { bpm: 120, swing: 0, hits: [[0], [4]] };
  const chokePads = [
    { id: 'o', category: 'hat', choke: 'hat' },
    { id: 'c', category: 'hat', choke: 'hat' },
  ];
  const choked = renderBeat(chokeContext, chokeGroove, [long, long], { pads: chokePads }).getChannelData(0);
  const before = Math.max(...choked.slice(500, 900).map(Math.abs));
  const after = Math.max(...choked.slice(4300, 4700).map(Math.abs));
  assert.ok(before > 0.1 && after > 0.1);
  assert.ok(after <= before * 1.15, `choke summed instead of cutting (${after} vs ${before})`);
  const open = renderBeat(chokeContext, chokeGroove, [long, long], { pads: [chokePads[0], { ...chokePads[1], choke: undefined }] }).getChannelData(0);
  const summed = Math.max(...open.slice(4300, 4700).map(Math.abs));
  assert.ok(summed > after * 1.4, 'unchoked hit should stack');
});

test('synthesised voices are finite, deterministic, click-free and balanced', () => {
  const context = fakeContext();
  let synthCount = 0;
  for (const [name, group] of Object.entries(banks)) {
    if (!(name in kits)) continue;
    for (const pad of group) {
      if (!pad.kit || 'index' in pad) continue;
      synthCount++;
      const data = synthDrum(context, pad).getChannelData(0);
      const again = synthDrum(context, pad).getChannelData(0);
      assert.equal(data.length, Math.round((pad.ms * rate) / 1000));
      for (let i = 0; i < data.length; i++) {
        assert.ok(Number.isFinite(data[i]), pad.id);
        assert.ok(Math.abs(data[i]) < 1, pad.id + ' bound');
      }
      assert.ok(Math.abs(data[0]) === 0, pad.id + ' starts at zero');
      assert.ok(Math.abs(data[data.length - 1]) < 0.001, pad.id + ' ends at zero');
      assert.ok(Math.max(...data.map(Math.abs)) > 0.1, pad.id + ' audible');
      const m = measure(data);
      assert.ok(m.dc < 0.02, pad.id + ' dc ' + m.dc);
      assert.ok(m.rms > 0.02, pad.id + ' rms ' + m.rms);
      assert.deepEqual(Array.from(data.subarray(0, 2000)), Array.from(again.subarray(0, 2000)), pad.id + ' deterministic');
      if (pad.id.startsWith('found-rhythm-')) assert.ok(data.some((x) => Math.abs(x) > 0.15));
    }
  }
  assert.ok(synthCount >= 90, 'synth pads ' + synthCount);
  assert.equal(grooves['Found Rhythm'].bpm, 83);
  assert.equal(grooves['Found Rhythm'].swing, 0.18);
});
