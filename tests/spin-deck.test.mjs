import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { banks, findSounds } from '../src/lib/spin-sounds.mjs';

test('every bank fills eight shortcuts and has unique share links', () => {
  const sounds = Object.values(banks).flat();
  assert.equal(sounds.length, 104);
  assert.equal(new Set(sounds.map((s) => s.id)).size, sounds.length);
  for (const group of Object.values(banks)) {
    assert.equal(group.length, 8);
    for (const s of group) {
      assert.match(s.id, /^[a-z0-9-]+$/);
      if ('index' in s) continue;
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
