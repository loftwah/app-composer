import assert from 'node:assert/strict';
import test from 'node:test';
import { mossTopNinePath } from '../src/lib/moss-top-nine.mjs';
import { agentSearchFrontmatter, publicAgentSearch } from '../src/lib/public-agent-search.mjs';

const composer = 'https://composer.loftwah.com';
const prints = 'https://prints.loftwah.com';
const route = (origin, query) => new Request(`${origin}/.well-known/search?q=${encodeURIComponent(query)}`);

test('product questions return canonical Markdown sources for the requested host', async () => {
  for (const [origin, query, source] of [
    [composer, 'Hello Worker local config', '/articles/agent-and-app'],
    [composer, 'Paperwork offline', '/articles/paperwork-offline'],
    [composer, 'postcard moderation', '/articles/one-postcard-two-apps'],
    [composer, 'Maestro', '/docs/how-it-works'],
    [composer, 'deploy owned Cloudflare app', '/docs/how-it-works'],
    [composer, 'Maestro by Loftwah', '/docs/how-it-works'],
    [composer, 'What does App Composer do?', '/docs/how-it-works'],
    [composer, 'How do I set up my own coding agent?', '/setup'],
    [composer, 'Loftwah Pro Bodyboarding', '/articles/loftwah-pro-bodyboarding'],
    [composer, 'Margaret River bodyboarding', '/articles/loftwah-pro-bodyboarding'],
    [composer, 'Hold the pocket', '/articles/loftwah-pro-bodyboarding'],
    [composer, 'Protektahz Live', '/articles/protektahz-live'],
    [composer, 'NOTHIN BUT NET', '/games#spawn'],
    [composer, 'Cost of Living', '/games#spawn'],
    [composer, 'spin', '/articles/why-we-built-spin'],
    [composer, 'publish a Markdown website to Cloudflare from GitHub', '/init/website#workers-builds'],
    [composer, 'private GitHub repository Worker branch preview', '/init/website#workers-builds'],
    [composer, 'verify hosted Astro website commit build.json', '/init/website#workers-builds'],
    [composer, 'verify a generated JPEG checksum', '/articles/workers-ai-to-original'],
    [composer, 'fungi ecosystem', '/ecosystem'],
    [composer, 'Shed Shiitake Computer', '/ecosystem'],
    [composer, 'Jetstream cursor reconnect', '/benchmarks#atproto-public-read'],
    [composer, 'rehearse a failed website build', '/benchmarks#astro-starter-rehearsal'],
    [composer, 'emdash native editing draft revision', '/benchmarks#emdash-starter-rehearsal'],
    [composer, 'browser local PDF forms', '/paperwork'],
    [composer, 'Afterlight contact sheet', '/prints-desktop#afterlight'],
    [composer, 'search agent', '/articles/cloudflare-search-for-agents'],
    [prints, 'How do I install Prints Desktop on an Apple Silicon Mac?', '/guide#install'],
    [prints, 'How can I export an original offline?', '/guide#offline'],
    [prints, 'Relay Station original print', '/#afterlight'],
    [prints, 'Remix the Afterlight storyboard', '/prints-desktop/afterlight-board/'],
    [prints, 'How do I connect Oyster and generate in web Prints?', '/guide#connect'],
    [prints, 'verify both published files', '/make#proof'],
  ]) {
    const response = await publicAgentSearch(route(origin, query));
    assert.equal(response.status, 200, query);
    assert.match(response.headers.get('content-type'), /^text\/markdown/);
    assert.equal(response.headers.get('cache-control'), 'public, max-age=60');
    assert.equal(response.headers.get('content-signal'), 'search=yes, ai-input=yes, ai-train=no');
    const body = await response.text();
    const canonicalOrigin = source === '/docs/how-it-works' ? 'https://maestro.loftwah.com' : origin;
    assert.ok(body.includes('Source: ' + canonicalOrigin + source), query);
    assert.ok(!body.includes(origin === prints ? composer : prints), query);
  }
});

test('new public proof resolves to the relevant reference with unsupported claims excluded', async () => {
  for (const [query, source] of [
    ['EmDash D1 cold restore', '/benchmarks#emdash-starter-rehearsal'],
    ['EmDash restore same entry', '/benchmarks#emdash-starter-rehearsal'],
    ['Workers AI exact original', '/articles/workers-ai-to-original'],
    ['Creator Hub postcard moderation', '/release/profile-and-guestbook#journey'],
    ['Creator Hub second revision', '/release/profile-and-guestbook#follow-up'],
  ]) {
    const get = await publicAgentSearch(route(composer, query));
    const post = await publicAgentSearch(new Request(composer + '/.well-known/search', {
      method: 'QUERY', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({q: query}),
    }));
    const markdown = await get.text();
    assert.equal(post.status, 200, query);
    assert.equal(await post.text(), markdown, query);
    assert.equal(markdown.split('\n').find(line => line.startsWith('Source: ')), 'Source: ' + composer + source, query);
  }
  for (const query of ['EmDash remote restore proven', 'Creator Hub private owner credential']) {
    const response = await publicAgentSearch(route(composer, query));
    assert.match(await response.text(), /No matching source/, query);
  }
});

test('plain-language app tasks lead with a relevant public source', async () => {
  const maestro = 'https://maestro.loftwah.com';
  for (const origin of [composer, maestro]) {
    for (const [query, source] of [
      ['App Composer', '/docs/how-it-works'],
      ['deploy owned Cloudflare app', '/jobs/first-app'],
      ['publish my own app', '/jobs/first-app'],
      ['connect codex to an existing Cloudflare project', '/setup'],
      ['coding agent already use where begin App Composer', '/setup'],
      ['agent I already use', '/setup'],
      ['EmDash separately owned data releases', '/architecture'],
      ['independently owned data releases', '/architecture'],
      ['choose a prompt for your agent', '/prompts'],
      ['native EmDash editing and publishing', '/benchmarks#emdash-starter-rehearsal'],
      ['find mini-app capabilities', '/capabilities'],
      ['what can my agent do with my app', '/capabilities'],
      ['recover failed deployment', '/resources/pipeline'],
    ]) {
      const response = await publicAgentSearch(route(origin, query));
      assert.equal(response.status, 200, query);
      const body = await response.text();
      const canonicalOrigin = source === '/docs/how-it-works' ? maestro : composer;
      assert.equal(body.split('\n').find(line => line.startsWith('Source: ')), 'Source: ' + canonicalOrigin + source, query);
    }
  }
});

test('public tool searches link to the usable example or owning site', async () => {
  for (const origin of [composer, 'https://maestro.loftwah.com']) {
    for (const [query, source] of [
      ['compare two WAVs', 'https://media.loftwah.com/tools/audio-compare'],
      ['compare WAV audio', 'https://media.loftwah.com/tools/audio-compare'],
      ['night signal water scan', 'https://fm.loftwah.com/radio?station=night-signal'],
      ['audio reactive visual silence aqua rune', 'https://github.com/loftwah/composer-media-studio/blob/c2a078c7fd3e09a58e5e5a4363ed6718283323d0/native/README.md#inspect-a-local-wav'],
      ['download Prints for Mac', prints + '/#downloads'],
      ['find similar artwork', composer + '/share/artwork/atlas-04-composer-family'],
      ['event trays', composer + '/demo/examples/event-trays#comparison'],
      ['duplicate clicks visual recipe', composer + '/demo/examples/event-trays#comparison'],
      ['asset hunter', composer + '/demo/examples/event-trays#comparison'],
      ['what did clef read', composer + '/demo/examples/event-trays#model-readback'],
      ['clef arrival order', composer + '/demo/examples/event-trays#clef-arrival-order'],
      ['clef missing images', composer + '/demo/examples/event-trays#clef-missing-images'],
      ['liferaft recovered attachment', 'https://liferaft.loftwah.com/#recover-a-copy'],
      ['MBOX export destination', 'https://liferaft.loftwah.com/#recover-a-copy'],
      ['fill and sign a PDF', composer + '/paperwork'],
      ['link check import inspection report', composer + '/review'],
    ]) {
      const response = await publicAgentSearch(route(origin, query));
      const body = await response.text();
      assert.equal(body.split('\n').find(line => line.startsWith('Source: ')), 'Source: ' + source, query);
    }
    for (const [query, source] of [
      ['Moss workshop board', mossTopNinePath],
      ['nine clues for Moss missing click', mossTopNinePath],
      ['Moss handoff Tier List editable', '/share/experiences/tier-list#moss-workshop'],
      ['Forbidden lollipop retime', '/create#retime'],
      ['Where did Moss missing click go Wrong Answers', '/share/experiences/wrong-answers'],
      ['Moss Work Order show the missing click before the fix', '/share/experiences/hot-take-factory?prompt=11'],
      ['Moss computer trivia replay', '/share/experiences/computer-club#trivia'],
      ['moss workshop ballot', 'https://paperwork.loftwah.com/?sample=workshop'],
      ['paperwork workshop ballot', 'https://paperwork.loftwah.com/?sample=workshop'],
      ['who stole moss click opening comparison', '/articles/depot-agent-feedback-loop#four-deliveries'],
      ['depot film captioned', '/media-studio/films#depot-films'],
      ['rapper tycoon record sleeve', '/games#rapper-tycoon-game'],
      ['bogan hustler illustrated cover', '/games#bogan-hustler-game'],
      ['rapper tycoon record sleeve share gallery', '/games#rapper-tycoon-game'],
      ['bogan hustler illustrated cover share gallery', '/games#bogan-hustler-game'],
      ['carry forward fictional vault', '/state'],
    ]) {
      const get = await publicAgentSearch(route(origin, query));
      const post = await publicAgentSearch(new Request(`${origin}/.well-known/search`, {
        method: 'QUERY', headers: { 'Content-Type': 'text/plain' }, body: query,
      }));
      const body = await get.text();
      assert.equal(post.status, 200, query);
      assert.equal(await post.text(), body, query);
      assert.equal(body.split('\n').find(line => line.startsWith('Source: ')), 'Source: ' + new URL(source, composer).href, query);
    }
    for (const query of ['copy private issue handoff', 'aqua private owner choice', 'Moss private matched cuts', 'Moss private learner board', 'carry forward private memory records']) {
      const response = await publicAgentSearch(route(origin, query));
      assert.match(await response.text(), /No matching source/, query);
    }
  }
});

test('Search opens Maestro Academy from both origins', async () => {
  const maestro = 'https://maestro.loftwah.com';
  for (const origin of [maestro, composer]) {
    const query = 'Maestro Academy';
    const get = await publicAgentSearch(route(origin, query));
    const post = await publicAgentSearch(new Request(`${origin}/.well-known/search`, {
      method: 'QUERY', headers: { 'Content-Type': 'text/plain' }, body: query,
    }));
    const body = await get.text();
    assert.equal(get.status, 200);
    assert.equal(post.status, 200);
    assert.equal(await post.text(), body);
    assert.equal(body.split('\n').find(line => line.startsWith('Source: ')), `Source: ${maestro}/maestro-academy/`);
  }
});

test('unanswerable queries abstain and the documentation endpoint never opens other routes', async () => {
  const response = await publicAgentSearch(route(prints, 'Can Prints detect a lunar eclipse?'));
  assert.match(await response.text(), /No matching source/);
  assert.equal(await publicAgentSearch(new Request(prints + '/api/private')), null);
  assert.equal(await publicAgentSearch(route('https://preview.example.org', 'agent')), null);
  const guide = await publicAgentSearch(new Request(prints + '/agent.md'));
  assert.ok((await guide.text()).startsWith(agentSearchFrontmatter(prints)));
  assert.match(agentSearchFrontmatter(composer), /composer\.loftwah\.com\/\.well-known\/search/);
});

test('bounded QUERY bodies and unsupported methods return explicit statuses', async () => {
  const url = composer + '/.well-known/search';
  const query = (body, type) => publicAgentSearch(new Request(url, {
    method: 'QUERY', headers: { 'Content-Type': type }, body,
  }));
  for (const [body, type] of [
    ['coding agent', 'text/plain; charset=utf-8'],
    ['{"q":"coding agent"}', 'application/json'],
  ]) {
    const response = await query(body, type);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.match(await response.text(), /Source: https:\/\/composer.loftwah.com\/setup/);
  }
  assert.equal((await query('{', 'application/json')).status, 400);
  assert.equal((await query('x'.repeat(1025), 'text/plain')).status, 413);
  assert.equal((await query('x', 'text/html')).status, 415);
  assert.equal((await publicAgentSearch(route(composer, ''))).status, 400);
  assert.equal((await publicAgentSearch(new Request(url, { method: 'POST' }))).status, 405);
});

test('the public directory, its project anchors and the prompt library are searchable from Maestro', async () => {
  const maestro = 'https://maestro.loftwah.com';
  for (const [query, source] of [
    ['projects', maestro + '/projects'],
    ['play Fighter', maestro + '/projects#project-fighter'],
    ['Protocol 11', maestro + '/projects#project-protocol-11'],
    ['Tinnitus Lab', maestro + '/projects#project-tinnitus-lab'],
    ['copy a prompt', composer + '/prompts'],
  ]) {
    const response = await publicAgentSearch(route(maestro, query));
    const body = await response.text();
    assert.equal(body.split('\n').find(line => line.startsWith('Source: ')), 'Source: ' + source, query);
  }
  const archived = await publicAgentSearch(route(maestro, 'original archived Asset Hunter'));
  assert.match(await archived.text(), /No matching source/);
});

test('search opens the relevant mini-app task and keeps the guestbook demo separate', async () => {
  for (const [query, expected] of [
    ['resume 21 questions', composer+'/share/experiences/twenty-one-questions'],
    ['import LRC lyrics', 'https://media.loftwah.com/tools/video-clip'],
    ['reopen profile card ZIP', 'https://composer-launch-kit.loftwah.workers.dev/profile.html'],
    ['completed garden form', 'https://paperwork.loftwah.com/?sample=completed'],
    ['leave Loftwah a message', composer+'/leave-a-message'],
    ['guestbook demo', composer+'/demo/connected-apps'],
    ['play dock drop', 'https://composer-dock-drop.loftwah.workers.dev/'],
    ['remix a game', composer+'/init/dock-drop'],
    ['make a profile card', 'https://composer-launch-kit.loftwah.workers.dev/profile.html'],
    ['make a favicon', 'https://composer-launch-kit.loftwah.workers.dev/?operation=icons'],
    ['draw a diagram', 'https://ldraw.loftwah.com/guide/'],
    ['caption a sample clip', 'https://media.loftwah.com/tools/video-clip#script'],
    ['script captions', 'https://media.loftwah.com/tools/video-clip#script'],
    ['edit a sample diagram', 'https://ldraw.loftwah.com/#examples'],
    ['diagram templates', 'https://ldraw.loftwah.com/#examples'],
    ['contact sheet', 'https://media.loftwah.com/tools/video-clip#frames'],
    ['top nine backup', composer+'/top-nine#open-backup'],
    ['launch kit html', 'https://composer-launch-kit.loftwah.workers.dev/#site-url'],
    ['launch kit zip', 'https://composer-launch-kit.loftwah.workers.dev/#config'],
    ['top nine', composer+'/top-nine'],
    ['social play', composer+'/play'],
    ['caption a video', 'https://media.loftwah.com/tools/video-clip'],
    ['import WebVTT subtitles', 'https://media.loftwah.com/tools/video-clip'],
    ['make a sprite sheet', 'https://media.loftwah.com/tools/images'],
    ['check a link', 'https://share.loftwah.com/'],
  ]) {
    const body = await (await publicAgentSearch(route(composer,query))).text();
    assert.equal(body.match(/^Source: (.+)$/m)?.[1],expected,query);
  }
});

test('each remaining Play activity opens directly by its displayed name', async () => {
  const { playSearchEntries } = await import('../src/lib/play-search.mjs');
  const { experiences } = await import('../src/lib/share-experiences.ts');
  const found = new Set(playSearchEntries.map(([title]) => title));
  for (const [id, activity] of Object.entries(experiences)) {
    if (id === 'top-nine' || id === 'twenty-one-questions') continue;
    assert.ok(found.has(activity.title), id);
    const body = await (await publicAgentSearch(route(composer,activity.title))).text();
    assert.equal(body.match(/^Source: (.+)$/m)?.[1], composer+'/share/experiences/'+id, id);
  }
});

test('public task names resolve to their launcher destination on both hosts', async () => {
  const { taskSearchEntries } = await import('../src/lib/task-search.mjs');
  const { publicPageCanonical } = await import('../src/lib/public-pages.mjs');
  const paths = new Set();
  for (const [title, path] of taskSearchEntries) {
    assert.ok(!paths.has(path), path);
    paths.add(path);
    const url = new URL(path, composer);
    const expected = publicPageCanonical(url.pathname).href + url.search;
    for (const origin of [composer, 'https://maestro.loftwah.com']) {
      const body = await (await publicAgentSearch(route(origin, title))).text();
      assert.equal(body.match(/^Source: (.+)$/m)?.[1], expected, title);
    }
  }
});

test('benchmark aliases lead to the studio while specific searches keep their evidence', async () => {
  for (const origin of [composer, 'https://maestro.loftwah.com']) {
    for (const query of ['model comparison', 'benchmark', 'benchmarks', 'evaluate', 'test app']) {
      const body = await (await publicAgentSearch(route(origin, query))).text();
      assert.equal(body.match(/^Source: (.+)$/m)?.[1], composer + '/benchmarks', query);
    }
    const detail = await (await publicAgentSearch(route(origin, 'Clef model event trays comparison'))).text();
    assert.match(detail, /event-trays#model-readback/);
  }
});
