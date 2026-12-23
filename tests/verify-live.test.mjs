import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyLive} from '../scripts/verify-live.mjs';

test('verification waits for independently propagating identities and alias refusals', async () => {
  const original = globalThis.fetch;
  const source = 'new-root';
  const alias = 'https://maestro.example.test';
  const apps = [
    {id: 'guestbook', commit: 'gb-new', manifest: {dataVersion: 2}},
    {id: 'showcase', commit: 'sh-new', manifest: {dataVersion: 4}},
  ];

  // Each endpoint reaches its expected value on its own attempt. Root is ready
  // on attempt 2 and guestbook on 1, but showcase only on 3; acceptance must
  // wait for the independently slowest pin rather than the first ready read.
  const readyOn = new Map([
    ['/build.json', {attempt: 2, body: {commit: source}}],
    ['/guestbook/build.json', {attempt: 1, body: {app: 'guestbook', revision: 'gb-new', dataVersion: 2}}],
    ['/showcase/build.json', {attempt: 3, body: {app: 'showcase', revision: 'sh-new', dataVersion: 4}}],
  ]);

  let batch = 0;
  let inFlight = 0;
  let peakInFlight = 0;

  globalThis.fetch = async (url, options) => {
    if (inFlight === 0) batch++; // first read of a new attempt
    const attempt = batch;
    inFlight++;
    peakInFlight = Math.max(peakInFlight, inFlight);
    await Promise.resolve();
    inFlight--;

    const {origin, pathname: path} = new URL(url);
    if (origin === alias) {
      assert.equal(options.redirect, 'manual', 'a redirect cannot prove identity or denial');
      if (path === '/_emdash/admin') return new Response(null, {status: 404});
      if (path === '/.env') return attempt < 4
        ? Response.redirect('https://example.test/.env', 302)
        : new Response(null, {status: 404});
      assert.equal(path, '/build.json');
      return attempt === 1
        ? Response.redirect('https://example.test/build.json', 302)
        : Response.json({commit: source});
    }
    const state = readyOn.get(path);
    assert.ok(state, 'unexpected identity path: ' + path);
    const stale = path === '/build.json'
      ? {commit: 'old-root'}
      : {app: state.body.app, revision: 'old-pin', dataVersion: -1};
    return Response.json(attempt >= state.attempt ? state.body : stale);
  };

  try {
    const pauses = [];
    await verifyLive(source, {apps}, 'https://example.test', alias, ms => pauses.push(ms));
    assert.deepEqual(pauses, [500, 500, 500]);
    assert.equal(batch, 4, 'waits for direct alias denial after all identities are current');
    assert.equal(peakInFlight, 6, 'every identity and refusal is checked in parallel');
  } finally {
    globalThis.fetch = original;
  }
});

test('persistent mismatch exhausts the original propagation budget', async (t) => {
  const pauses = [];
  const read = t.mock.method(globalThis, 'fetch', async () => Response.json({commit: 'old'}));
  await assert.rejects(verifyLive('new', {apps: []}, 'https://example.test', undefined,
    ms => pauses.push(ms)), /still old/);
  assert.equal(read.mock.callCount(), 20);
  assert.equal(pauses.length, 19);
  assert.equal(pauses.reduce((sum, ms) => sum + ms, 0), 28500);
});
