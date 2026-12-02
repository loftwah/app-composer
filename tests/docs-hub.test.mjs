import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  docsGuideLinks,
  docsReferenceSections,
  docsSearchCount,
  docsTaskPaths,
  docsUnavailable,
  legacyDocsAnchors,
  searchDocs,
} from '../src/lib/docs-hub.ts';
import { promptModule, promptModules, renderPrompt } from '../src/lib/prompt-library.ts';
import { publicPagePaths } from '../src/lib/public-pages.mjs';

const hub = readFileSync(new URL('../src/pages/docs.astro', import.meta.url), 'utf8');
const reference = readFileSync(new URL('../src/pages/docs/how-it-works.astro', import.meta.url), 'utf8');

function sourceFiles(directory) {
  return readdirSync(directory).flatMap(entry => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(?:astro|ts|mjs)$/.test(entry) ? [path] : [];
  });
}

test('six plain-language task paths carry an outcome, prerequisites, action, guide and next step', () => {
  assert.equal(docsTaskPaths.length, 6, 'the hub promises six starting points');
  assert.equal(new Set(docsTaskPaths.map(item => item.id)).size, 6);
  assert.equal(new Set(docsTaskPaths.map(item => item.anchor)).size, 6);
  for (const task of docsTaskPaths) {
    assert.match(task.anchor, /^path-[a-z-]+$/, `${task.id} needs a stable anchor`);
    assert.ok(task.question.endsWith('?') || /^(I|Add|Publish|Improve)/.test(task.question), `${task.id} question reads like a task`);
    assert.ok(task.outcome.length > 40, `${task.id} outcome must explain the result`);
    assert.ok(task.needs.length > 20, `${task.id} card needs a real prerequisite summary`);
    assert.ok(task.cardAction.length >= 6 && task.cardAction.length <= 24, `${task.id} card action fits on one line`);
    assert.ok(task.prerequisites.length >= 2, `${task.id} needs real prerequisites`);
    assert.ok(task.prerequisites.every(item => item.length > 20), `${task.id} prerequisites must be specific`);
    assert.ok(task.promptNote.length > 60, `${task.id} must explain the prompt before copying`);
    assert.ok(task.limit.length > 30, `${task.id} needs a concrete current limit`);
    assert.notEqual(task.guide.href, task.next.href, `${task.id} guide and next step stay different`);
    assert.ok(task.guide.href.startsWith('/'), `${task.id} guide must be a maintained route`);
    assert.ok(task.next.href.startsWith('/') || task.next.href.startsWith('#'), `${task.id} next step must resolve`);
    for (const link of task.also ?? []) assert.ok(link.href.startsWith('/'), `${task.id} related prompt must resolve`);
  }
});

test('every task action is a canonical prompt from the shared library', () => {
  for (const task of docsTaskPaths) {
    const prompt = promptModule(task.promptId);
    assert.ok(prompt, `${task.id} points at a real prompt module`);
    assert.ok(['Ready to use', 'Assess and prepare'].includes(prompt.support), `${task.id} uses a maintained support status`);
    const template = renderPrompt(task.promptId, {}, { template: true });
    assert.ok(template.text.length > 200, `${prompt.id} has real canonical text`);
    assert.doesNotMatch(template.text, /undefined|null/, `${prompt.id} template has no missing interpolation`);
    assert.match(template.text, /Your project: \[PROJECT\]/, `${prompt.id} template names its project field`);
  }
});

test('in-page next steps resolve to another task anchor', () => {
  const anchors = new Set(docsTaskPaths.map(task => `#${task.anchor}`));
  for (const task of docsTaskPaths) {
    if (task.next.href.startsWith('#')) assert.ok(anchors.has(task.next.href), `${task.id} next step ${task.next.href} must exist`);
  }
});

test('every task, reference, guide and unavailable result deep-links to a real route and anchor', () => {
  const routes = new Set(publicPagePaths);
  const promptIds = new Set(promptModules.map(item => item.id));
  const sectionIds = new Set(docsReferenceSections.map(item => item.id));
  const hubAnchors = new Set([...hub.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]));
  const taskAnchors = new Set(docsTaskPaths.map(task => task.anchor));
  const knownAnchors = new Map([
    ['/prompts', promptIds],
    ['/docs/how-it-works', sectionIds],
  ]);

  function assertHref(href, context) {
    if (href.startsWith('#')) {
      const id = href.slice(1);
      assert.ok(hubAnchors.has(id) || taskAnchors.has(id), `${context}: ${href} must exist on /docs`);
      return;
    }
    const [path, hash] = href.split('#');
    assert.ok(path.startsWith('/'), `${context}: ${href} must be a site route`);
    assert.ok(routes.has(path), `${context}: ${path} is not a maintained public page`);
    if (!hash) return;
    assert.ok(knownAnchors.has(path), `${context}: ${href} uses an anchor on an unindexed route`);
    assert.ok(knownAnchors.get(path).has(hash), `${context}: ${href} does not exist in ${path}`);
  }

  for (const task of docsTaskPaths) {
    assertHref(task.guide.href, `${task.id} guide`);
    assertHref(task.next.href, `${task.id} next step`);
    for (const link of task.also ?? []) assertHref(link.href, `${task.id} related link`);
  }
  for (const guide of docsGuideLinks) assertHref(guide.href, `${guide.id} guide`);
  for (const item of docsUnavailable) assertHref(item.closest.href, `${item.id} closest route`);
  assert.ok(promptIds.has('stripe'), 'the commerce guide anchor is a real prompt');
});

test('the no-JavaScript page keeps every former section reachable', () => {
  const blocks = [...hub.matchAll(/<noscript>([\s\S]*?)<\/noscript>/g)].map(match => match[1]);
  const fallback = blocks.find(block => block.includes('docsReferenceSections.map'));
  assert.ok(fallback, 'a no-JavaScript fallback lists the former anchors');
  assert.match(fallback, /<a href="\/docs\/how-it-works">How Composer works<\/a>/);
  assert.match(fallback, /\/docs\/how-it-works#\$\{section\.id\}/, 'the fallback is generated from the maintained index');
});

test('the technical reference keeps every maintained section and legacy anchor', () => {
  assert.ok(publicPagePaths.includes('/docs/how-it-works'));
  assert.ok(existsSync(new URL('../src/pages/docs/how-it-works.astro', import.meta.url)));
  assert.equal(docsReferenceSections.length, 17);
  const sectionIds = new Set(docsReferenceSections.map(section => section.id));
  const rendered = [...reference.matchAll(/<section class="section"[^>]*id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(rendered.length, 17, 'all seventeen reference sections carry an id');
  for (const id of sectionIds) assert.ok(rendered.includes(id), `reference section ${id} is present`);
  const originalAnchors = [
    'standalone-get-ready', 'local-get-ready-mcp', 'domain-diagnosis', 'workspace-tools',
    'app-settings', 'hello-init', 'guestbook-contributions', 'state-vision',
    'project-inspection', 'reference-dependencies', 'project-preparation', 'content-project',
  ];
  for (const anchor of originalAnchors) assert.ok(legacyDocsAnchors.includes(anchor), `${anchor} stays reachable`);
  assert.deepEqual([...legacyDocsAnchors], [...sectionIds], 'every reference section is a legacy target');
});

test('plain and technical searches return maintained results', () => {
  const fixtures = [
    ['make a site', 'tasks', 'have-an-idea'],
    ['publish', 'tasks', 'publish-share'],
    ['Bluesky scheduling', 'tasks', 'publish-share'],
    ['fix a broken app', 'tasks', 'improve-operate'],
    ['new to agents', 'tasks', 'new-to-agents'],
    ['codex', 'tasks', 'new-to-agents'],
    ['github', 'tasks', 'existing-project'],
    ['cloudflare', 'tasks', 'new-to-agents'],
    ['edit content', 'tasks', 'add-something'],
    ['add a form', 'tasks', 'add-something'],
    ['MCP', 'sections', 'local-get-ready-mcp'],
    ['rollback', 'sections', 'updates-and-rollback'],
    ['healthz', 'sections', 'page-performance'],
    ['database', 'tasks', 'improve-operate'],
    ['stripe', 'guides', 'commerce'],
    ['Fungi Oyster', 'guides', 'ecosystem'],
    ['connect instagram', 'unavailable', 'instagram'],
    ['customer login', 'unavailable', 'customer-login'],
    ['one click wordpress import', 'unavailable', 'wordpress-import'],
    ['deploy for me', 'unavailable', 'hosted-deploy'],
  ];
  for (const [query, group, id] of fixtures) {
    const result = searchDocs(query);
    assert.ok(result[group].includes(id), `“${query}” must find ${group}:${id} (got ${JSON.stringify(result)})`);
  }
});

test('search is case, punctuation and apostrophe insensitive with an honest empty state', () => {
  assert.deepEqual(searchDocs('   '), {
    tasks: docsTaskPaths.map(item => item.id),
    sections: docsReferenceSections.map(item => item.id),
    guides: docsGuideLinks.map(item => item.id),
    unavailable: docsUnavailable.map(item => item.id),
  });
  assert.equal(docsSearchCount(searchDocs('')), 6 + 17 + docsGuideLinks.length + docsUnavailable.length);
  const curly = searchDocs('I’m NEW to Agents!');
  assert.ok(curly.tasks.includes('new-to-agents'));
  const miss = searchDocs('quantum banana telescope');
  assert.deepEqual(miss, { tasks: [], sections: [], guides: [], unavailable: [] });
  assert.equal(docsSearchCount(miss), 0);
});

test('unsupported requests stay explicitly unavailable with a real closest route', () => {
  assert.equal(docsUnavailable.length, 6);
  assert.equal(new Set(docsUnavailable.map(item => item.id)).size, docsUnavailable.length);
  for (const item of docsUnavailable) {
    assert.ok(item.explanation.length > 60, `${item.id} explains the missing capability`);
    assert.ok(item.closest.href.startsWith('/') || item.closest.href.startsWith('#'), `${item.id} closest route resolves`);
    assert.ok(!docsTaskPaths.some(task => task.question === item.request), `${item.id} is not presented as a shipped task`);
  }
});

test('the hub renders the required first viewport and reuses the prompt renderer', () => {
  assert.match(hub, /What do you want to make or do\?/);
  assert.match(hub, /Use the agent you choose\./);
  assert.match(hub, /the app, source and data stay yours/);
  assert.match(hub, /href="\/prompts">Get a prompt for my agent/);
  assert.match(hub, /data-docs-search/);
  assert.match(hub, /href="\/docs\/how-it-works"/);
  assert.match(hub, /Copy template<\/strong> action produces the same text/, 'the copy note distinguishes the template from a completed prompt');
  for (const task of docsTaskPaths) {
    assert.ok(task.id.length > 2, `${task.id} is a real task id`);
  }
  assert.match(hub, /data-docs-task=\{task\.id\}/, 'every task is server-rendered');
  assert.match(hub, /data-docs-copy=\{task\.id\}/, 'every task has a copy action');
  assert.match(hub, /class="docs-card-route" href=\{task\.guide\.href\}/, 'every card routes to its maintained page in one click');
  assert.match(hub, /href=\{`\/prompts#\$\{task\.promptId\}`\}/, 'every task opens its canonical prompt');
  assert.match(hub, /renderPrompt\(task\.promptId, \{\}, \{ template: true \}\)/);
  assert.doesNotMatch(hub, /Inspect the actual project and its trusted instructions first\./, 'prompt prose is not forked into the page');
  assert.match(hub, /import '\.\.\/lib\/docs-hub-client'/, 'the local search stays the only client behaviour');
});

test('the task hub routes in one click and keeps the full detail behind a disclosure', () => {
  const markup = hub.split('<style>')[0];
  assert.match(markup, /<ol class="docs-cards">/, 'the six tasks are a scannable card grid');
  assert.equal(docsTaskPaths.length, 6, 'the grid is generated for all six tasks');
  assert.match(markup, /<article aria-labelledby=\{`\$\{task\.anchor\}-title`\}>/, 'each grid item is a labelled card');
  assert.match(markup, /<details class="docs-task-detail" id=\{task\.detailId\} data-docs-details=\{task\.id\}>/);
  assert.match(markup, /href=\{`#\$\{task\.detailId\}`\}/, 'each card deep-links to its own detail');
  assert.doesNotMatch(markup, /class="docs-path"/, 'the old always-open task dossiers are gone');
  assert.doesNotMatch(markup, /class="docs-index"/, 'the duplicate six-link index is gone');
  assert.equal([...markup.matchAll(/copying a prompt runs nothing/gi)].length, 1, 'the clipboard boundary is stated once');
  for (const task of docsTaskPaths) {
    assert.ok(task.guide.href.startsWith('/'), `${task.id} routes to a site page, not a fragment`);
    assert.ok(publicPagePaths.includes(task.guide.href), `${task.id} card target ${task.guide.href} is a maintained page`);
  }
  assert.match(markup, /<details class="docs-reference-group" data-docs-auto-open>/);
  assert.match(markup, /<details class="docs-unavailable-group" data-docs-auto-open>/);
});

test('no hub text is smaller than 14px', () => {
  const styles = hub.split('<style>')[1];
  const declared = [
    ...[...styles.matchAll(/font-size:\s*([\d.]+)rem/g)].map(match => Number(match[1])),
    ...[...styles.matchAll(/font:\s*(?:[^;{}]*?)([\d.]+)rem\//g)].map(match => Number(match[1])),
  ];
  assert.ok(declared.length > 20, 'the size audit saw the hub styles');
  for (const size of declared) assert.ok(size >= 0.875, `${size}rem is smaller than 14px`);
});

test('internal documentation links point at the stable reference route', () => {
  const stale = sourceFiles(new URL('../src/', import.meta.url).pathname)
    .filter(path => readFileSync(path, 'utf8').includes('/docs#'))
    .map(path => path.replace(new URL('../', import.meta.url).pathname, ''));
  assert.deepEqual(stale, [], 'legacy /docs# links move to /docs/how-it-works#');
});

test('the copied assessment prompt is self-sufficient for a fresh agent', () => {
  const task = docsTaskPaths.find(item => item.id === 'existing-project');
  assert.ok(task, 'the existing-project task exists');
  const text = renderPrompt(task.promptId, {}, { template: true }).text;
  // What a receiving agent needs with no prior conversation: a scope boundary,
  // a resolution rule for the placeholder, a result shape and a stop condition.
  assert.match(text, /Inspect the selected project read-only/);
  assert.match(text, /Do not install packages, migrate the stack/);
  assert.match(text, /Bracketed fields are placeholders/);
  assert.match(text, /inspect the folder you are working in/);
  assert.match(text, /Return a short recommendation of yes, partly or no/);
  assert.match(text, /Ask only questions a person must answer/);
  assert.match(text, /Stop before any change and wait for explicit owner authorisation/);
  assert.doesNotMatch(text, /(?:sk|pk|rk)_[A-Za-z0-9]{10,}/, 'no credential-shaped strings');
  assert.doesNotMatch(text, /undefined|null/, 'no missing interpolation');
  assert.ok(text.length > 1500 && text.length < 8000, `the copied text stays complete but bounded (${text.length} chars)`);
});

test('the reference prose is preserved rather than summarised away', () => {
  assert.match(reference, /Portable assistant context/);
  assert.match(reference, /Turn a field model into a local EmDash site/);
  assert.match(reference, /Update without losing your work/);
  assert.match(reference, /Code rollback restores an executable only/);
  assert.match(reference, /optional local Get Ready MCP adapter/);
  assert.ok(reference.length > 25000, 'the complete reference content is retained');
});

test('copy reports success, denial and an unusable prompt instead of failing silently', async () => {
  const { copyPromptText, docsCopyMessages } = await import('../src/lib/docs-copy.ts');
  assert.equal(await copyPromptText('A prompt', async () => undefined), 'copied');
  assert.equal(
    await copyPromptText('A prompt', async () => { throw new Error('NotAllowedError'); }),
    'manual',
    'a denied permission or unfocused document opens the selectable fallback',
  );
  assert.equal(await copyPromptText('A prompt', undefined), 'manual', 'no Clipboard API means the fallback');
  assert.equal(await copyPromptText('A prompt', null), 'manual');
  assert.equal(await copyPromptText('  \n\n ', async () => undefined), 'empty', 'empty text is reported, not copied');
  assert.match(docsCopyMessages.copied, /^Copied\./);
  assert.match(docsCopyMessages.manual, /^Copy failed/);
  assert.match(docsCopyMessages.manual, /selected below/);
  assert.match(docsCopyMessages.empty, /prompt library/);
});

test('Escape restores the full hub after ArrowDown moved focus to a result', () => {
  const client = readFileSync(new URL('../src/lib/docs-hub-client.ts', import.meta.url), 'utf8');
  assert.match(client, /root\.addEventListener\('keydown', event => \{/, 'the hub handles Escape outside the search field');
  assert.match(client, /event\.key !== 'Escape' \|\| !input\?\.value/);
  assert.match(client, /input\.value = '';\n    filter\(\);\n    input\.focus\(\);/, 'clearing also returns focus to the field');
  assert.match(client, /target === input/, 'the search field keeps its own Escape behaviour');
});

test('a task deep link opens its disclosure, and a search opens a collapsed index', () => {
  const client = readFileSync(new URL('../src/lib/docs-hub-client.ts', import.meta.url), 'utf8');
  assert.match(client, /a\[href\^="#detail-"\]/, 'detail links are handled');
  assert.match(client, /target\.open = true/, 'the target disclosure opens before focus moves');
  assert.match(client, /window\.setTimeout\(\(\) => target\.querySelector\('summary'\)\?\.focus\(\{ preventScroll: true \}\), 0\)/, 'focus moves to the opened summary after the fragment navigation, without losing the reader’s place');
  assert.match(client, /addEventListener\('hashchange', openDetailFromHash\)/, 'reload and Back/Forward open the same detail');
  assert.match(client, /\[data-docs-auto-open\]/, 'collapsed reference indexes are indexed by search');
  assert.match(client, /details\.open = Boolean\(input\.value\.trim\(\)/, 'a matching search result is visible, not hidden in a closed disclosure');
});

test('every copy control is named for its own task and announces its own outcome', () => {
  const client = readFileSync(new URL('../src/lib/docs-hub-client.ts', import.meta.url), 'utf8');
  assert.match(hub, /aria-label=\{`Copy prompt template: \$\{task\.question\}`\}/, 'the accessible name names the task');
  assert.equal(new Set(docsTaskPaths.map(task => task.question)).size, docsTaskPaths.length, 'each name is distinct');
  assert.match(hub, /role="status" aria-live="polite" aria-atomic="true"[^>]*data-docs-status=/, 'each control has a live status');
  assert.match(hub, /aria-describedby=\{`\$\{task\.anchor\}-status`\}/, 'the control points at its own status');
  assert.match(hub, /role="region" aria-label=\{`Prompt template for: \$\{task\.question\}`\}/, 'the selectable prompt is a labelled region');
  assert.match(hub, /<details class="docs-task-detail" id=\{task\.detailId\} data-docs-details=\{task\.id\}>/, 'the full text is always available to select');
  assert.match(client, /copyPromptText\(text, navigator\.clipboard\?\.writeText/, 'the real clipboard result decides the outcome');
  assert.match(client, /setStatus\(status, docsCopyMessages\.copied/, 'success is written to the control status');
  assert.match(client, /setStatus\(status, docsCopyMessages\.manual/, 'failure is written to the control status');
  assert.match(client, /selectPrompt\(id\)/, 'failure opens and selects the fallback text');
  assert.match(client, /status\.textContent = ''/, 'the status clears so a retry is announced');
});
