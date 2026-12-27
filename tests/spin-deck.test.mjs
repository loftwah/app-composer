import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { kits, grooveNames } from '../src/lib/spin-kits.mjs';
import { banks, findSounds } from '../src/lib/spin-sounds.mjs';

test('every bank fills its shortcuts and has unique share links', () => {
  const sounds = Object.values(banks).flat();
  assert.equal(sounds.length, 376);
  assert.equal(new Set(sounds.map((s) => s.id)).size, sounds.length);
  for (const [name, group] of Object.entries(banks)) {
    assert.equal(group.length, name in kits ? 16 : 8);
    for (const s of group) {
      assert.match(s.id, /^[a-z0-9-]+$/);
      if ('index' in s || s.kit) continue;
      assert.match(s.peaks, /^[0-9a-f]{24}$/);
      assert.ok(s.ms > 50 && s.ms < 4500);
      const file = readFileSync('public/spin-brand/sounds/' + s.id + '.mp3');
      assert.ok(file.length > 500 && file.length < 50000);
      if (s.by) {
        assert.match(s.url, /^https:\/\//);
        assert.ok(s.name);
        assert.ok(['CC0', 'CC BY 4.0'].includes(s.license));
      }
    }
  }
});

test('MCP finds playable pads by name, bank or credit', () => {
  assert.equal(findSounds('air horn')[0].url, 'https://spin.loftwah.com/?sound=horn');
  assert.equal(findSounds('Kenney').length, 8);
  assert.equal(findSounds('Clipabay').length, 16);
  assert.equal(findSounds('Trap 808').length, 2);
  assert.equal(findSounds('Arcade').length, 8);
  assert.equal(findSounds('Trombone')[0].license, 'CC BY 4.0');
});

import { grooves, renderBeat } from '../src/browser/spin-beats.mjs';
import { synthDrum } from '../src/browser/spin-drums.mjs';

const context = {
  createBuffer(_, length, sampleRate) {
    const data = new Float32Array(length);
    return { sampleRate, getChannelData: () => data };
  },
};

test('18 distinct drum patterns and audible, bounded synth hits', () => {
  assert.equal(new Set(Object.values(grooves).map((g) => JSON.stringify(g.hits))).size, 18);
  for (const name of Object.keys(kits)) {
    const groove = grooves[name];
    assert.ok(groove.hits.length <= 16);
    for (const row of groove.hits) assert.ok(row.every((n) => Number.isInteger(n) && n >= 0 && n < 32));
    for (const pad of banks[name].filter((p) => p.kit)) {
      const data = synthDrum(context, pad).getChannelData(0);
      assert.ok(data.every((x) => Math.abs(x) < 1) && data.some((x) => Math.abs(x) > 0.1), pad.id);
    }
  }
});

test('swing delays odd sixteenths without moving the downbeat or changing loop length', () => {
  const clip = context.createBuffer(1, 1, 8000);
  clip.getChannelData(0)[0] = 1;
  const samples = renderBeat(context, { hits: [[0, 1, 2]], bpm: 120, swing: 0.3 }, [clip]).getChannelData(0);
  assert.equal(samples.length, 32000);
  assert.ok(samples[0] && !samples[1000] && samples[1300] && samples[2000]);
});

test('each groove has its own parody name without changing the kit key', () => {
  assert.deepEqual(Object.keys(grooveNames), Object.keys(kits));
  assert.equal(new Set(Object.values(grooveNames)).size, Object.keys(kits).length);
  for (const [name, alias] of Object.entries(grooveNames)) assert.notEqual(alias, name);
});
