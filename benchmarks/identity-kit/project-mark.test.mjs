import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkedMaster, projectMark, forLaunchKit } from './project-mark.mjs';

const master = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="1024" height="1024"><path fill="#111111" d="M5 5 H50 V50 Z"/></svg>';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const pin = { projectId: 'prj_test', subjectId: 'sub_test', revision: 2,
  masterSha256: checkedMaster(master), pngSha256: createHash('sha256').update(png).digest('hex') };
const subject = {
  id: pin.subjectId, projectId: pin.projectId, revision: pin.revision, name: 'Fictional project',
  referenceSha256: pin.pngSha256, referenceAvailable: true, type: 'product', referenceRole: 'style',
  rightsConfirmed: true, traits: 'private notes', referenceAssetId: 'asset_hidden', token: 'private',
};
const kit = projectMark(pin, subject, master, png);

test('only an exact revision and PNG can cross the local handoff', () => {
  const restored = JSON.parse(JSON.stringify(kit));
  assert.doesNotMatch(JSON.stringify(restored), /private notes|asset_hidden|token|rightsConfirmed/);
  const file = forLaunchKit(restored, pin, subject, master, png);
  assert.deepEqual(file.buffer, png);
  assert.notEqual(file.buffer, png);
  assert.equal(file.mimeType, 'image/png');
});

test('the file cannot grant itself rights or redirect a project', () => {
  for (const change of [{ grant: 'publish' }, { title: 'Other' }, { projectId: 'prj_other' },
    { mark: { ...kit.mark, revision: 1 } }]) {
    assert.throws(() => forLaunchKit({ ...kit, ...change }, pin, subject, master, png));
  }
});

test('recheck access and both identities after import', () => {
  for (const change of [{ rightsConfirmed: false }, { referenceAvailable: false }, { revision: 1 },
    { projectId: 'prj_other' }, { id: 'sub_other' }, { referenceSha256: '0'.repeat(64) }]) {
    assert.throws(() => forLaunchKit(kit, pin, { ...subject, ...change }, master, png));
  }
  assert.throws(() => projectMark(pin, subject, master.replace('H50', 'H51'), png));
  assert.throws(() => projectMark(pin, subject, master, Buffer.concat([png, Buffer.alloc(1)])));
});

test('reject active, embedded and external material before preview', () => {
  for (const fragment of ['<image href="data:,x"/>', '<script/>', '<use href="https://example.org"/>',
    '<path onload="x"/>', '<style/>', '<foreignObject/>']) {
    assert.throws(() => checkedMaster(master.replace('</svg>', fragment + '</svg>')));
  }
});
