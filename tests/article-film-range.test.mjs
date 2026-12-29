import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { publicFilmAsset } from '../src/lib/public-film-assets.ts';
import { doomEdge, doomEdgePlayback } from '../src/lib/doom-edge.mjs';

const root = new URL('../', import.meta.url);
const config = await readFile(new URL('wrangler.jsonc', root), 'utf8');
const first = config.match(/"run_worker_first"\s*:\s*(\[[^\]]*\])/s);
const routes = JSON.parse(first[1]);
const files = [
  'raz/reading-us-20261215.mp3',
  'agent-search-discovery-replay-20261127.mp4',
  'agent-search-live-20261127.mp4',
  'paperwork-rehearsal-20261127.mp4',
  'prints-creator-workflow-050.mp4',
];

for (const path of [
  ...files.map(file => '/articles/' + file),
  '/creator-hub/workshop-film-20261117.mp4',
  '/creator-hub/workshop-portrait-20261117.mp4',
  '/campaign/spin/wheel-demo-20261127e.mp4',
  '/mycelium/feature.mp4',
  '/mycelium/spin-draw.mp4',
  '/mycelium/top-nine.mp4',
  '/drum-machines/one-beat.mp4',
  '/drum-machines/sp16.mp4',
  '/drum-machines/mp16.mp4',
  '/creation/broadcast-kit/01-womp-womp.wav',
  '/creation/broadcast-kit/02-radio-squelch.wav',
  '/creation/broadcast-kit/03-relay-click.wav',
  '/creation/broadcast-kit/06-scratch-stop.wav',
]) {
  test(`the player can seek in the reviewed ${path}`, async () => {
    const mime = path.endsWith('.wav') ? 'audio/wav' : path.endsWith('.mp3') ? 'audio/mpeg' : 'video/mp4';
    const url = 'https://composer.loftwah.com' + path;
    const bytes = await readFile(new URL('public' + path, root));
    const digest = createHash('sha256').update(bytes).digest('hex');
    const range = 'bytes 256-511/' + bytes.length;
    assert.ok(routes.includes(path), 'The exact film must reach the range handler.');
    const request = new Request(url, {headers: {Range: 'bytes=256-511'}});
    const assets = {
      async fetch(request) {
        assert.equal(request.url, url);
        return new Response(bytes, {headers: {'content-type': mime, 'content-length': String(bytes.length)}});
      },
    };
    const storage = {
      async open() {
        return {
          async match(request) {
            assert.equal(request.url, url + '?film-sha256=' + digest);
            assert.equal(request.headers.get('range'), 'bytes=256-511');
            return new Response(bytes.subarray(256, 512), {
              status: 206, headers: {'content-type': mime, 'content-length': '256', 'content-range': range},
            });
          },
        };
      },
    };
    const result = await publicFilmAsset(request, assets, storage);
    assert.equal(result?.status, 206);
    assert.equal(result.headers.get("content-type"), mime);
    assert.equal(result.headers.get('content-range'), range);
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes.subarray(256, 512));
  });
}

test('DOOM playback uses versioned range transport for both larger originals', async () => {
  for (const [label, asset] of Object.entries(doomEdgePlayback)) {
    const original = doomEdge[label];
    assert.equal(original, '/doom-edge/' + asset.publicName);
    assert.equal(asset.url, '/media-studio/watch/' + asset.publicName);
    const bytes = await readFile(new URL('public' + original, root));
    const version = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
    assert.equal(asset.key, 'articles/doom-edge/' + version + '/' + asset.publicName);
  }
});
