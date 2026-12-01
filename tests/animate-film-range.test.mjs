import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { publicFilmAsset } from '../src/lib/public-film-assets.ts';

test('Animate films use the public range transport and return exact bytes', async () => {
  const directory = new URL('../public/benchmarks/animate-01/', import.meta.url);
  const config = await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  const first = config.match(/"run_worker_first"\s*:\s*\[([^\]]*)\]/s)?.[1];
  assert.ok(first);
  const files = (await readdir(directory)).filter(name => name.endsWith('.mp4'));
  assert.ok(files.includes('count-me-in.mp4'));
  for (const file of files) {
    const href = '/benchmarks/animate-01/' + file;
    const full = await readFile(new URL(file, directory));
    assert.ok(first.includes(JSON.stringify(href)), href);
    const assets = {
      async fetch(request) {
        assert.equal(new URL(request.url).pathname, href);
        assert.equal(request.headers.get('range'), 'bytes=64-127');
        return new Response(full.subarray(64, 128), {
          status: 206,
          headers: {
            'Content-Type': 'video/mp4',
            'Content-Length': '64',
            'Content-Range': 'bytes 64-127/' + full.length,
          },
        });
      },
    };
    const response = await publicFilmAsset(
      new Request('https://composer.loftwah.com' + href, { headers: { Range: 'bytes=64-127' } }),
      assets,
    );
    assert.equal(response.status, 206, href);
    assert.equal(response.headers.get('content-range'), 'bytes 64-127/' + full.length);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), full.subarray(64, 128));
  }
});
