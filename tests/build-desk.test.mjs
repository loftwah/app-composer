import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { offlineDesk } from '../src/lib/offline-desk.mjs';

test('the rehearsal downloads as the original offline file', async () => {
  const file = await readFile(new URL('../examples/build-desk/Build-Desk.html', import.meta.url));
  const reply = offlineDesk(file.toString('utf8'));
  assert.equal(reply.headers.get('content-disposition'), 'attachment; filename="Build-Desk.html"');
  assert.equal(reply.headers.get('content-type'), 'application/octet-stream');
  assert.equal(reply.headers.get('cache-control'), 'no-transform');
  assert.deepEqual(Buffer.from(await reply.arrayBuffer()), file);
});
