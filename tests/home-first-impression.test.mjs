import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const readSource = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the 3D mark leads into Studio, the app library, Linkarooie and Share and the campaign stays in the workshop', () => {
  const home = readSource('../src/components/ProductHome.astro');
  const opening = home.slice(home.indexOf('<section class="home-opening'), home.indexOf('<section class="home-miniapps'));
  assert.match(opening, /<MaestroSculpture \/>/);
  assert.match(home.slice(home.indexOf('<section class="home-workflow')), /<figure class="campaign-print">\s*<img src="\/brand\/campaign\/build-it-keep-it-running-864-maestro\.webp"/);
  for (const href of ['/media-studio/studio', '/apps', '/showcase/', '/share']) assert.ok(opening.includes('href="' + href + '"'));
  assert.doesNotMatch(opening, /PostcardDesk|guestbook|fighter|orbital/i);
  assert.ok(home.includes('href="/projects">Other projects'));
  assert.ok(home.includes('id="make-something"') && home.includes('id="example"'));
  assert.ok(readSource('../src/pages/demo/postcards/edit.astro').includes('<PostcardDesk />'));
});

test('the homepage leads with the prompt library and an own-agent starter', () => {
  const home = readSource('../src/components/ProductHome.astro');
  const opening = home.slice(home.indexOf('<section class="home-opening'), home.indexOf('<section class="home-miniapps'));
  assert.match(opening, /<a class="home-button" href="\/prompts">TLDR just give me the prompts/);
  assert.match(opening, /data-home-starter-text[\s\S]*?Copy starter prompt/);
  for (const href of ['/prompts#build', '/prompts#change', '/agent']) assert.ok(opening.includes(`href="${href}"`));
  assert.match(home, /I want to use \${maestroPublicOrigin}\//);
});

test('the workshop and captioned commercial remain reachable through Demos', () => {
  const demo = readSource('../src/pages/demo.astro');
  assert.match(demo, /href="\/demo\/workshop"/);
  assert.match(demo, /id="commercial"[\s\S]*?<track kind="captions"[\s\S]*?Read the transcript/);
  const workshop = readSource('../src/pages/demo/workshop.astro');
  assert.match(workshop, /id="workshop-heading"[\s\S]*?data-studio-static/);
  assert.match(readSource('../src/pages/media-studio/direct.astro'), /href: "\/demo#commercial"/);
});

test('the shared header leads with Prompts and preserves setup, mobile and app navigation', () => {
  const base = readFileSync(new URL('../src/layouts/Base.astro', import.meta.url), 'utf8');
  const start = base.indexOf('<nav class="site-navigation"');
  const nav = base.slice(start, base.indexOf('</nav>', start))
    .replace(/href=\{composerHref\("([^"]+)"\)\}/g, 'href="$1"');
  const peers = [...nav.matchAll(/class="nav-direct[^"]*" href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => `${m[2]}:${m[1]}`);
  assert.deepEqual(peers, ['Prompts:/prompts', 'Projects:/projects', 'Learn:/learn', 'Media Studio:/media-studio'], 'Prompts leads the desktop peers');
  assert.equal([...nav.matchAll(/href="\/ready"/g)].length, 1, 'one setup link in the shared navigation');

  assert.match(
    nav,
    /<p class="site-menu-heading">Build &amp; manage<\/p>\s*<a href="\/ready">Get Ready<\/a>/,
    'setup stays reachable under More on desktop',
  );
  assert.match(
    nav,
    /<div class="site-menu-quick compact-only">[\s\S]*?<a class="nav-prompts-compact" href="\/prompts"[^>]*>Prompts<\/a>[\s\S]*?<a href="\/projects"[^>]*>Projects<\/a>[\s\S]*?<a href="\/learn"[^>]*>Learn<\/a>[\s\S]*?<\/div>/,
    'mobile quick links include Prompts for the smallest screens, Projects and Learn',
  );

  // Namespace, launcher and the rest of the More menu keep their existing routes.
  assert.match(base, /class="instance-brand-context"/);
  assert.match(base, /composerHeader && Astro\.props\.launcher !== false && <AppLauncher \{composerHome\} siteSearch=\{!spinProduct\} \/>/);
  assert.match(nav, /<p class="site-menu-heading">Explore<\/p>[\s\S]*?<a href="\/demo">Demos<\/a>/);
  assert.match(nav, /<div class="site-menu-resources">[\s\S]*?<a href="\/docs">Documentation<\/a>/);
});

test('the sculpted mark uses the launcher artwork', () => {
  assert.equal(readSource('../src/assets/maestro-tile.svg'), readSource('../public/brand/composer-icon-tile-20261022b.svg'));
});
