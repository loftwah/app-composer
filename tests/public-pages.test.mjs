import {academyRedirect} from '../src/lib/public-pages.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {publicPagePaths, publicPageCanonical, publicPageRedirect, maestroFrontDoorRedirect, builderPagePaths, builderStaticPaths} from '../src/lib/public-pages.mjs';
import {isBuilderPath} from '../src/lib/builder-context.mjs';
import {sitemapXml} from '../src/lib/sitemap.mjs';
import {maestroHostnameRequest} from '../src/lib/maestro-hostname.mjs';

test('public and builder page inventories stay distinct and complete', () => {
  assert.equal(new Set(publicPagePaths).size, publicPagePaths.length, 'public paths must not repeat');
  assert.equal(new Set(builderPagePaths).size, builderPagePaths.length, 'builder paths must not repeat');
  for (const path of builderPagePaths)
    assert.ok(publicPagePaths.includes(path), `${path} must also be an indexable public page`);
  for (const path of builderStaticPaths)
    assert.ok(!publicPagePaths.includes(path), `${path} is a static example, not a public page`);
  assert.ok(publicPagePaths.includes('/init/launch-kit'));
  assert.ok(existsSync(new URL('../src/pages/init/launch-kit.astro', import.meta.url)));
});

test('the named-edition handoff never admits administration or API routes', () => {
  assert.equal(isBuilderPath('/_emdash/admin'), false);
  assert.equal(isBuilderPath('/api/composition.json'), false);
  assert.equal(isBuilderPath('/init/launch-kit'), true);
});

test('Tinnitus Lab discovery uses the URLs served by its page types', () => {
  const origin = 'https://composer.loftwah.com';
  for (const path of ['/tinnitus-lab', '/tinnitus-lab/night', '/tinnitus-lab/hearing-replay', '/tinnitus-lab/answers', '/tinnitus-lab/practice', '/tinnitus-lab/studio', '/tinnitus-lab/watch']) {
    const canonical = origin + path + '/';
    assert.equal(publicPageCanonical(path).href, canonical);
    assert.equal(publicPageRedirect(new Request(canonical)), null);
    assert.equal(publicPageRedirect(new Request(origin + path + '?a=b')).headers.get('Location'), canonical + '?a=b');
    assert.ok(sitemapXml([]).includes('<loc>' + canonical + '</loc>'));
  }
  assert.equal(publicPageCanonical('/articles/tinnitus-lab/').pathname, '/articles/tinnitus-lab');
});

test('the former tour and article URLs redirect directly with their query intact', () => {
  const origin = 'https://composer.loftwah.com';
  for (const directory of ['share', 'articles']) {
    const oldPath = `/${directory}/app-composer-tour`;
    const newPath = `/${directory}/maestro-tour`;
    const canonical = origin + newPath;
    assert.equal(publicPageCanonical(oldPath).href, canonical);
    assert.ok(existsSync(new URL(`../src/pages${newPath}.astro`, import.meta.url)));
    assert.ok(sitemapXml([]).includes(`<loc>${canonical}</loc>`));
    assert.ok(!sitemapXml([]).includes(`<loc>${origin}${oldPath}</loc>`));

    for (const method of ['GET', 'HEAD']) {
      const redirect = publicPageRedirect(new Request(`${origin}${oldPath}/?at=70`, { method }));
      assert.equal(redirect?.status, 308);
      assert.equal(redirect?.headers.get('Location'), canonical + '?at=70');
    }

    assert.equal(publicPageRedirect(new Request(canonical)), null);
    assert.equal(publicPageRedirect(new Request(origin + oldPath, { method: 'POST' })), null);
    assert.equal(publicPageRedirect(new Request('https://example.com' + oldPath)), null);
  }
});

test('the anonymous public entry lands on Maestro without moving Composer sessions or drafts', async () => {
  const composer = 'https://composer.loftwah.com';
  const maestro = 'https://maestro.loftwah.com';
  const moved = ['/', '/tour', '/discover', '/media-player', '/projects', '/docs', '/docs/how-it-works'];
  for (const pathname of moved) {
    assert.equal(publicPageCanonical(pathname).href, maestro + pathname);
    const incoming = new Request(composer + pathname + '?utm_source=example');
    const redirect = maestroFrontDoorRedirect(incoming, false, composer);
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get('Location'), maestro + pathname + '?utm_source=example');
    assert.equal(maestroFrontDoorRedirect(incoming, true, composer), null);
    assert.equal(maestroFrontDoorRedirect(incoming, false, 'https://preview.example.test'), null);
    const publicRead = await maestroHostnameRequest(new Request(redirect.headers.get('Location'), {
      headers: {Cookie: 'astro-session=fictional'},
    }), composer);
    assert.ok(publicRead instanceof Request);
    assert.equal(publicRead.headers.has('cookie'), false);
    assert.equal(maestroFrontDoorRedirect(publicRead, false, composer), null);
    assert.ok(sitemapXml([], maestro).includes('<loc>' + maestro + pathname + '</loc>'));
    assert.ok(!sitemapXml([]).includes('<loc>' + composer + pathname + '</loc>'));
  }
  for (const pathname of ['/ready', '/init', '/me', '/_emdash/admin', '/api/studio/access']) {
    assert.equal(maestroFrontDoorRedirect(new Request(composer + pathname), false, composer), null);
  }
  assert.equal(maestroFrontDoorRedirect(new Request(composer, {method: 'POST'}), false, composer), null);
  assert.ok(!(await maestroHostnameRequest(new Request(maestro + '/'), composer)).headers.has('cookie'));
});

test('the Maestro hostname serves public discovery and preserves links to the canonical site', async () => {
  const maestro = 'https://maestro.loftwah.com';
  const composer = 'https://composer.loftwah.com';
  const request = (path, options) => maestroHostnameRequest(new Request(maestro + path, options), composer);
  for (const path of ['/build.json', '/agent.md', '/_server-islands/DiscoveryArtwork?e=fixture&p=opaque&s=']) {
    const routed = await request(path, {
      method: 'HEAD', headers: { Cookie: 'fictional=secret', Authorization: 'Bearer fictional' },
    });
    assert.ok(routed instanceof Request);
    assert.equal(routed.url, maestro + path);
    assert.equal(routed.method, 'HEAD');
    assert.equal([...routed.headers].length, 0);
  }
  const directHttp = await maestroHostnameRequest(new Request('http://maestro.loftwah.com/build.json'), composer);
  assert.equal(directHttp.headers.get('Location'), maestro + '/build.json');

  const get = await request('/.well-known/search?q=Maestro%20by%20Loftwah');
  const query = await request('/.well-known/search', {
    method: 'QUERY', headers: { 'Content-Type': 'text/plain' }, body: 'Maestro by Loftwah',
  });
  assert.equal(get.status, 200);
  assert.equal(query.status, 200);
  assert.match(await get.text(), /Source: https:\/\/maestro\.loftwah\.com\/docs\/how-it-works/);
  assert.match(await query.text(), /Source: https:\/\/maestro\.loftwah\.com\/docs\/how-it-works/);

  const otherIsland = await request('/_server-islands/RecentReleaseReceipts?e=fixture');
  assert.equal(otherIsland.headers.get('Location'), composer + '/_server-islands/RecentReleaseReceipts?e=fixture');
  assert.equal((await request('/_server-islands/DiscoveryArtwork', { method: 'POST' })).status, 405);

  const redirect = await request('/articles/app-composer-tour?utm_source=chatgpt.com');
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('Location'), composer + '/articles/maestro-tour?utm_source=chatgpt.com');
  assert.equal(redirect.headers.get('Cache-Control'), 'no-store');

  for (const path of ['/_emdash/admin', '/%5femdash/api', '/api/studio/access', '/.well-known/oauth-authorization-server', '/mcp', '/oauth/callback', '//outside.example', '/%252fapi', '/ready%2fguide', '/.env', '/%2egit/config', '/id_rsa', '/service-account.json']) {
    const response = await request(path);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get('Location'), null, path);
  }
  for (const path of ['/ready', '/api/studio/access', '/.well-known/search']) {
    assert.equal((await request(path, { method: 'POST' })).status, 405);
  }
  assert.equal(await maestroHostnameRequest(new Request(composer + '/_emdash/admin'), composer), null);
  assert.equal((await maestroHostnameRequest(new Request(maestro + '/'), 'https://app-composer-preview.loftwah.workers.dev')).status, 404);
});

test('Academy bookmarks go to the empty Academy canonical path', () => {
  for (const origin of ['https://composer.loftwah.com', 'https://maestro.loftwah.com']) {
    for (const path of ['/depot-academy', '/depot-academy/', '/depot-academy/linkarooie#ci',
      '/depot-academy/linkarooie.html#bi', '/loftwah-academy/paths.html',
      '/depot-academy/workbench#project/repair', '/depot-academy/resilience-lab']) {
      const redirect = academyRedirect(new Request(origin + path));
      assert.equal(redirect?.status, 308);
      assert.equal(redirect?.headers.get('Location'), 'https://maestro.loftwah.com/maestro-academy/#');
    }
    for (const path of ['/depot-academy/no-such-lesson', '/depot-academy/assets/academy.js',
      '/articles/ci-production-infrastructure', '/maestro-academy/']) {
      assert.equal(academyRedirect(new Request(origin + path)), null);
    }
  }
});

test('only the reviewed drum demos pass through to same-origin byte range delivery', async () => {
  const route = (name, method = 'GET') => maestroHostnameRequest(
    new Request('https://maestro.loftwah.com/drum-machines/' + name, {method, headers: {Range: 'bytes=100-300'}}),
    'https://composer.loftwah.com',
  );
  for (const film of ['mp16.mp4', 'sp16.mp4']) {
    assert.equal(await route(film), null);
    assert.equal(await route(film, 'HEAD'), null);
    assert.equal((await route(film, 'POST')).status, 405);
  }
  assert.equal((await route('other.mp4')).status, 302);
});

test('old task directory bookmarks open Discover without forwarding query data', async () => {
  const origin = 'https://composer.loftwah.com';
  for (const path of ['/jobs', '/jobs/']) {
    for (const method of ['GET', 'HEAD']) {
      const request = host => new Request(host + path + '?draft=private', {method});
      for (const result of [
        publicPageRedirect(request(origin)),
        await maestroHostnameRequest(request('https://maestro.loftwah.com'), origin),
      ]) {
        assert.equal(result.status, 308);
        assert.equal(result.headers.get('Location'), 'https://maestro.loftwah.com/discover#jobs');
      }
    }
  }
  assert.equal(publicPageRedirect(new Request(origin + '/jobs/profile')), null);
  assert.equal(publicPageRedirect(new Request(origin + '/jobs', {method:'POST'})), null);
});
