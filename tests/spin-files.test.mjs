import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectDroppedFiles } from '../src/browser/spin-files.mjs';

test('loose sounds survive a folder drop after the drag store is cleared', async () => {
  const kick = new File([], 'kick.wav');
  const snare = new File([], 'snare.wav');
  const batches = [[{ isFile: true, file: resolve => resolve(kick) }], []];
  const directory = { isDirectory: true, name: 'Acoustic',
    createReader: () => ({ readEntries: resolve => queueMicrotask(() => resolve(batches.shift())) }) };
  let accessible = true;
  const result = collectDroppedFiles({items: [
    {kind: 'file', webkitGetAsEntry: () => directory},
    {kind: 'file', webkitGetAsEntry: () => null, getAsFile: () => accessible ? snare : null},
  ]});
  accessible = false;
  assert.deepEqual(await result, {files: [kick, snare], folder: 'Acoustic'});
});

test('flat drops keep the same file cap with and without entry support', async () => {
  const files = Array.from({length: 402}, (_, i) => new File([], i + '.wav'));
  const items = files.map(file => ({kind: 'file', getAsFile: () => file}));
  for (const drop of [{files}, {files, items}]) {
    const result = await collectDroppedFiles(drop);
    assert.equal(result.files.length, 400);
    assert.equal(result.files.at(-1), files[399]);
  }
});
