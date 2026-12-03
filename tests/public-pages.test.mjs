import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {publicPagePaths, publicPageCanonical, publicPageRedirect, builderPagePaths, builderStaticPaths} from '../src/lib/public-pages.mjs';
import {isBuilderPath} from '../src/lib/builder-context.mjs';
import {sitemapXml} from '../src/lib/sitemap.mjs';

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
