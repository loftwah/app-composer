import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assignCustomFiles,
  cleanFilename,
  cleanKitName,
  fromBase64,
  isAudioFile,
  localPadEntry,
  parseKitFile,
  peaksHex,
  pickImportFiles,
  roleForPad,
  serialiseKitFile,
  storedPadEntry,
  titleFromFilename,
  toBase64,
  uniqueKitName,
  validateStoredKit,
} from '../src/lib/spin-custom.ts';

const dummyBytes = new Uint8Array(256);
for (let i = 0; i < dummyBytes.length; i++) dummyBytes[i] = (i * 37) % 256;

function localPad(id = 'user-1234-abcd') {
  return localPadEntry({
    id,
    local: true,
    title: 'Kick',
    category: 'kick',
    name: 'my kick.wav',
    mime: 'audio/wav',
    ms: 420,
    peaks: peaksHex(new Float32Array([0, 0.5, -1, 0.25])),
  });
}

test('drum roles map kick, snare, hats, clap and percussion from filenames', () => {
  const files = ['Snare 02 Fat.WAV', 'kick_dry.wav', 'chh_tight.wav', 'open hat.wav', 'clap.wav', 'rim.wav', 'high tom.wav', 'floor tom.wav', '808 sub.wav', 'crash.wav', 'shaker.wav', 'ride.wav', 'weird noise.wav'];
  const assigned = assignCustomFiles(files);
  const map = new Map(assigned.map(([fileIndex, slot]) => [files[fileIndex], slot]));
  assert.equal(map.get('kick_dry.wav'), 0);
  assert.equal(map.get('Snare 02 Fat.WAV'), 1);
  assert.equal(map.get('chh_tight.wav'), 2);
  assert.equal(map.get('open hat.wav'), 3);
  assert.equal(map.get('clap.wav'), 4);
  assert.equal(map.get('rim.wav'), 5);
  assert.equal(map.get('808 sub.wav'), 6);
  assert.equal(map.get('crash.wav'), 7);
  assert.equal(map.get('high tom.wav'), 8);
  assert.equal(map.get('floor tom.wav'), 10);
  assert.equal(map.get('shaker.wav'), 11);
  assert.equal(map.get('ride.wav'), 14);
  assert.equal(assigned.length, files.length);
  assert.equal(new Set(assigned.map(([, slot]) => slot)).size, files.length);
  const roles = ['kick', 'snare', 'hat', 'open-hat', 'clap', 'rim', 'bass', 'crash', 'tom', 'tom', 'tom', 'shaker', 'clave', 'bell', 'ride', 'fx'];
  for (let i = 0; i < 16; i++) assert.equal(roleForPad(i).category, roles[i]);
  assert.equal(roleForPad(2).choke, 'hat');
  assert.equal(roleForPad(3).choke, 'hat');
});

test('audio picker filters non-audio, skips hidden files and curates large folders to 16', () => {
  assert.equal(isAudioFile({ name: 'kick.wav', type: '' }), true);
  assert.equal(isAudioFile({ name: 'song.MP3', type: '' }), true);
  assert.equal(isAudioFile({ name: 'notes.txt', type: 'text/plain' }), false);
  assert.equal(isAudioFile({ name: 'cover.jpg', type: 'image/jpeg' }), false);
  assert.equal(isAudioFile({ name: '._kick.wav', type: 'audio/wav' }), false);
  assert.equal(isAudioFile({ name: '.hidden.wav', type: 'audio/wav' }), false);
  const folder = [];
  for (let i = 0; i < 30; i++) folder.push({ name: 'perc ' + String(i).padStart(2, '0') + '.wav', type: 'audio/wav' });
  folder.push({ name: 'kick.wav', type: 'audio/wav' }, { name: 'snare.wav', type: 'audio/wav' }, { name: 'hi hat.wav', type: 'audio/wav' }, { name: 'readme.txt', type: 'text/plain' });
  const picked = pickImportFiles(folder);
  assert.equal(picked.total, 33);
  assert.equal(picked.files.length, 16);
  assert.ok(picked.files.some((file) => file.name === 'kick.wav'));
  assert.ok(picked.files.some((file) => file.name === 'snare.wav'));
  assert.ok(picked.files.some((file) => file.name === 'hi hat.wav'));
  assert.throws(() => pickImportFiles([{ name: 'notes.txt', type: 'text/plain' }]), /WAV/);
  assert.equal(titleFromFilename('Snare_dry-02.WAV'), 'Snare Dry 02');
  assert.equal(cleanFilename('  bad\nname\u0000  '), 'bad name');
  assert.equal(cleanKitName('  My   Kit  '), 'My Kit');
  assert.throws(() => cleanKitName('   '), /name/);
  assert.equal(uniqueKitName('Trap', ['Trap']), 'Trap 2');
  assert.equal(uniqueKitName('Trap 2', ['Trap', 'Trap 2']), 'Trap 3');
});

test('local pads are validated and stored with safe metadata', () => {
  const pad = localPad();
  assert.equal(pad.local, true);
  assert.equal(pad.title, 'Kick');
  assert.equal(pad.category, 'kick');
  assert.equal(pad.ms, 420);
  assert.match(pad.peaks, /^[0-9a-f]{24}$/);
  const stored = validateStoredKit({
    id: 'kit-1234-abcd',
    name: 'My kit',
    pattern: 'Boom Bap',
    updatedAt: 123,
    pads: [pad, ...Array.from({ length: 15 }, (_, i) => ({ id: i === 0 ? 'bap-kick' : 'bap-snare' }))],
  });
  assert.equal(stored.name, 'My kit');
  assert.equal(stored.pads.length, 16);
  assert.equal(stored.pads[0].local, true);
  assert.equal(stored.pads[1].id, 'bap-kick');
  assert.equal(validateStoredKit({ id: 'bad', name: 'x', pads: [] }), null);
  assert.equal(storedPadEntry({ id: 'factory', category: 'kick' }).local, undefined);
  assert.equal(storedPadEntry({ id: 'user-abc-def', local: true, title: 'Hat', category: 'hat', name: 'hat.wav', ms: 90, peaks: 'f'.repeat(24) }).local, true);
});

test('kit files round-trip factory and local pads with embedded audio', () => {
  const pads = Array.from({ length: 16 }, (_, i) => {
    if (i === 0) return localPad();
    if (i === 1) return localPad('user-5678-efgh');
    return { id: i === 2 ? 'bap-snare' : 'bap-kick', title: 'Factory ' + i };
  });
  const samples = new Map([
    ['user-1234-abcd', dummyBytes.buffer.slice(0)],
    ['user-5678-efgh', dummyBytes.buffer.slice(0)],
  ]);
  const file = serialiseKitFile({ name: 'Test Kit', pattern: 'Trap', pads, samples });
  assert.equal(file.format, 'spin-kit');
  assert.equal(file.version, 1);
  assert.equal(file.name, 'Test Kit');
  assert.equal(file.pattern, 'Trap');
  assert.equal(file.pads.length, 16);
  assert.equal(file.pads[0].type, 'local');
  assert.equal(file.pads[0].audio, toBase64(dummyBytes));
  assert.equal(file.pads[2].type, 'factory');
  assert.equal(file.pads[2].id, 'bap-snare');
  const parsed = parseKitFile(JSON.stringify(file));
  assert.equal(parsed.name, 'Test Kit');
  assert.equal(parsed.pattern, 'Trap');
  assert.equal(parsed.pads.length, 16);
  assert.equal(parsed.pads[0].type, 'local');
  assert.equal(parsed.pads[0].title, 'Kick');
  assert.equal(parsed.pads[0].ms, 420);
  assert.deepEqual(Array.from(parsed.samples.get('user-1234-abcd')), Array.from(dummyBytes));
  assert.equal(parsed.pads[2].type, 'factory');
  assert.equal(fromBase64(toBase64(dummyBytes)).length, dummyBytes.length);
  assert.throws(() => serialiseKitFile({ name: 'No Audio', pads, samples: new Map() }), /Local sample missing/);
});

test('kit file parsing rejects wrong formats, foreign ids, damaged audio and oversized files', () => {
  const base = () => {
    const pads = Array.from({ length: 16 }, () => ({ type: 'factory', id: 'bap-kick' }));
    return { format: 'spin-kit', version: 1, name: 'Safe', pads };
  };
  assert.throws(() => parseKitFile('not json'), /valid JSON/);
  assert.throws(() => parseKitFile(JSON.stringify({ ...base(), format: 'zip' })), /not a Spin kit file/);
  assert.throws(() => parseKitFile(JSON.stringify({ ...base(), version: 2 })), /not a Spin kit file/);
  assert.throws(() => parseKitFile(JSON.stringify({ ...base(), name: '' })), /kit name/);
  const short = base();
  short.pads.pop();
  assert.throws(() => parseKitFile(JSON.stringify(short)), /16 pads/);
  const badFactory = base();
  badFactory.pads[0] = { type: 'factory', id: '../etc/passwd' };
  assert.throws(() => parseKitFile(JSON.stringify(badFactory)), /invalid factory sound/);
  const badLocal = base();
  badLocal.pads[0] = { type: 'local', id: 'nope', title: 'x', audio: toBase64(dummyBytes) };
  assert.throws(() => parseKitFile(JSON.stringify(badLocal)), /invalid local sample id/);
  const missingAudio = base();
  missingAudio.pads[0] = { type: 'local', id: 'user-1234-abcd', title: 'x' };
  assert.throws(() => parseKitFile(JSON.stringify(missingAudio)), /missing audio/);
  const duplicate = base();
  duplicate.pads[0] = { type: 'local', id: 'user-1234-abcd', title: 'x', audio: toBase64(dummyBytes) };
  duplicate.pads[1] = { type: 'local', id: 'user-1234-abcd', title: 'y', audio: toBase64(dummyBytes) };
  assert.throws(() => parseKitFile(JSON.stringify(duplicate)), /Duplicate local sample/);
  const foreign = base();
  foreign.pads[0] = { type: 'url', id: 'bap-kick' };
  assert.throws(() => parseKitFile(JSON.stringify(foreign)), /unknown type/);
});

test('kit copies advance exactly beyond the safe integer limit', () => {
  const name = 'Kit 9007199254740992';
  assert.equal(uniqueKitName(name, [name, 'KIT 9007199254740993']), 'Kit 9007199254740994');
});

test('one damaged saved name cannot prevent loading other kits', () => {
  const pads = Array.from({ length: 16 }, () => ({ id: 'bap-kick' }));
  assert.equal(validateStoredKit({ id: 'kit-abcd', name: '\u0001', pads }), null);
  assert.equal(validateStoredKit({ id: 'kit-abcd', name: 'Good', pads }).name, 'Good');
});
