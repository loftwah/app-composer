// Focused regression for Get Ready host continuity (#1126). A named coding
// agent survives /ready -> /ready/browser-check -> both return links without
// putting an idea, prompt, account or stored state on the URL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as handoffModule from '../src/lib/ready-handoff.ts';
import { readyReportEvent } from '../src/lib/ready-session.ts';
import { assistanceHandoff, setupPreferenceHandoff } from '../lib/get-ready/preferences.mjs';
import {
  agentContextLine,
  browserCheckHref,
  handoffAgent,
  handoffAgentFromParams,
  handoffQuery,
  readyTaskHref,
  readyTasks,
} from '../src/lib/ready-handoff.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const params = (...entries) => new URLSearchParams(entries);

test('only one allowlisted host id survives; unknown, repeated and generic fall back', () => {
  for (const id of ['opencode', 'codex', 'claude-code', 'cursor', 'antigravity']) {
    assert.equal(handoffAgentFromParams(params(['agent', id])), id);
  }
  assert.equal(handoffAgentFromParams(new URLSearchParams()), 'any');
  assert.equal(handoffAgentFromParams(params(['agent', 'any'])), 'any');
  assert.equal(handoffAgentFromParams(params(['agent', 'bogus'])), 'any');
  assert.equal(handoffAgentFromParams(params(['agent', 'codex'], ['agent', 'cursor'])), 'any');
  assert.equal(handoffAgentFromParams(params(['agent', 'codex'], ['task', 'browser'])), 'codex');
  assert.equal(handoffAgent(null), 'any');
  assert.equal(handoffAgent('Codex'), 'any');
});

test('one canonical query builder keeps generic links byte-identical', () => {
  assert.equal(handoffQuery(), '');
  assert.equal(handoffQuery('setup', 'any'), '?task=setup');
  assert.equal(handoffQuery('browser', 'codex'), '?task=browser&agent=codex');
  assert.equal(handoffQuery(undefined, 'cursor'), '?agent=cursor');
  assert.equal(browserCheckHref(), '/ready/browser-check');
  assert.equal(browserCheckHref('any'), '/ready/browser-check');
  assert.equal(browserCheckHref('codex'), '/ready/browser-check?agent=codex');
  assert.equal(readyTaskHref('browser', 'any'), '/ready?task=browser#agent-start');
  assert.equal(readyTaskHref('setup', 'any'), '/ready?task=setup#agent-start');
  assert.equal(readyTaskHref('browser', 'codex'), '/ready?task=browser&agent=codex#agent-start');
  assert.equal(readyTaskHref('setup', 'codex'), '/ready?task=setup&agent=codex#agent-start');
});

test('only the host id is exposed and nothing is persisted', () => {
  const query = handoffQuery(undefined, 'codex');
  assert.deepEqual([...new URLSearchParams(query.slice(1))], [['agent', 'codex']]);
  const source = read('src/lib/ready-handoff.ts');
  assert.ok(source.includes('conceptContextBlock'), 'the idea stays in the prompt, not the URL');
  assert.ok(!/localStorage|sessionStorage|document\.cookie/.test(source));
});

test('a named host still adds only the existing context line', () => {
  assert.equal(agentContextLine('any'), '');
  assert.equal(
    agentContextLine('codex'),
    'I’m using Codex. Check which tools this session can use in my chosen project. Report what you verified and what remains unverified.',
  );
});

test('Astro and the client use the shared validation and query builder', () => {
  const handoff = read('src/components/ReadyHandoff.astro');
  assert.ok(handoff.includes('handoffAgentFromParams(Astro.url.searchParams)'));
  assert.ok(handoff.includes('browserCheckHref(selectedAgent)'));
  assert.ok(handoff.includes('selected={id===selectedAgent}'));
  assert.ok(handoff.includes("withHandoffAgent(initial.prompt,selectedAgent)"));
  assert.ok(handoff.includes("withHandoffAgent(task.prompt,agentId)"));
  assert.ok(!handoff.includes("agentChoice.hidden=task!==readyTasks.setup"));
  assert.ok(handoff.includes('const agentId=handoffAgent(agentSelector?.value);'));
  assert.ok(handoff.includes('browserCheckAnchor.href=browserCheckHref(agentId)+'));
  assert.ok(handoff.includes("browserTaskAnchor.href=readyTaskHref('browser',agentId);"));
  const ready = read('src/pages/ready.astro');
  assert.ok(ready.includes("readyTaskHref('browser', handoffAgentFromParams(Astro.url.searchParams))"));

  const browserCheck = read('src/pages/ready/browser-check.astro');
  assert.ok(browserCheck.includes('handoffAgentFromParams(Astro.url.searchParams)'));
  assert.ok(browserCheck.includes("readyTaskHref('browser', agent)"));
  assert.ok(browserCheck.includes("readyTaskHref('setup', agent)"));
  assert.ok(browserCheck.includes('Continue to app setup</a>'));
  assert.ok(browserCheck.includes('Back to the browser check in Get Ready</a>'));
});

test('the local Markdown download shares copy gating and keeps private input out of its name', () => {
  const handoff = read('src/components/ReadyHandoff.astro');
  assert.match(handoff, /import \{[^}]*\bDownload\b[^}]*\} from '@lucide\/astro';/);
  assert.ok(handoff.includes('class="button secondary" data-download-ready disabled'));
  assert.ok(handoff.includes("prompt.closest('details')!.open=true;"));
  assert.match(handoff, /const setDisabled=[\s\S]*?button.disabled=value;\s*downloadButton.disabled=value;/);
  assert.ok(handoff.includes('setDisabled(false);'));

  const download = handoff.slice(handoff.indexOf("downloadButton.addEventListener('click'"));
  assert.ok(download.includes('attempt++;'), 'a clipboard write still in flight is retired');
  assert.ok(download.includes("const text=prompt.textContent??'';"), 'the rendered text is saved verbatim');
  assert.ok(download.includes("new Blob([text],{type:'text/markdown;charset=utf-8'})"));
  assert.ok(download.includes("anchor.download='ready-handoff.md';"), 'one fixed safe filename');
  assert.ok(download.includes('window.setTimeout(()=>URL.revokeObjectURL(url),1000);'));
  assert.ok(!/anchor\.download[^;]*concept/i.test(download));
  assert.ok(!/localStorage|sessionStorage|fetch\(/.test(download));
});

function readyHandoffFixture(shareText = () => {}) {
  const fixture = read('src/components/ReadyHandoff.astro').split('<script>')[1].split('</script>')[0];
  const script = ts.transpileModule(fixture.replace(/^import .*;$/gm, ''), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const field = (props = {}) => new EventTargetWithState(props);
  const address = { value: 'partial-host' };
  const picker = field({ value: 'setup' });
  const button = field();
  const download = field();
  const share = field();
  const prompt = field();
  const message = field();
  const recheck = field({ dataset: { readyRecheckTask: 'resume' } });
  const concept = field({ value: 'A fictional pub roster' });
  const revisionDraft = field({ value: '' });
  const revisionField = field({ hidden: true });
  const phoneCheck = field();
  const research = field();
  const progressActions = field({ hidden: true });
  const initTab = field({ hidden: true });
  const initLink = field({ querySelector: () => initTab });
  const window = field();
  const selector = {
    '[data-ready-task]': picker,
    '[data-ready-agent]': field({ value: 'codex' }),
    '[data-ready-concept-input]': concept,
    '[data-ready-revision]': revisionField,
    '[data-ready-revision-input]': revisionDraft,
    '[data-copy-ready]': button,
    '[data-download-ready]': download,
    '[data-share-ready]': share,
    '[data-ready-prompt]': prompt,
    '[data-ready-message]': message,
    '[data-ready-help]': field(),
    '[data-ready-copy-label]': field(),
    '[data-browser-check-link]': field({ querySelector: () => field() }),
  };
  const form = { elements: { namedItem: (name) => name === 'setup-hostname' ? address : { value: 'existing-domain' } } };
  const container = {
    dataset: { useSetupPreferences: 'true' },
    querySelector: (key) => selector[key] ?? null,
    closest: () => ({ querySelector: (key) => ({
      '[data-ready-phone-task-link]': phoneCheck,
      '[data-ready-research-task-link]': research,
    })[key] ?? null }),
  };
  let copied;
  runInNewContext(script, {
    ...handoffModule, setupPreferenceHandoff, assistanceHandoff,
    currentAssistance: () => ({ version: 1, level: 'easy' }),
    DOMException, readyReportEvent,
    navigator: { share: shareText, clipboard: { writeText: async (value) => { copied = value; } } },
    document: {
      querySelector: (key) => ({
        '[data-setup-preferences]': form,
        '[data-ready-recheck-task]': recheck,
        '[data-progress-actions]': progressActions,
      })[key] ?? null,
      querySelectorAll: (key) => ({
        '[data-ready-handoff]': [container],
        '[data-ready-open-init]': [initLink],
      })[key] ?? [],
    },
    window,
  });
  return { address, picker, button, download, share, prompt, message, recheck, concept, revisionDraft, revisionField, phoneCheck, research, progressActions, initTab, initLink, window, copied: () => copied };
}

test('the research shortcut carries only a read-only draft request and leaves the setup draft in place', async () => {
  const shared = [];
  const { address, picker, button, share, prompt, research, copied } = readyHandoffFixture((data) => shared.push(data.text));
  address.value = 'setup.example.com';
  await picker.listeners.change();
  assert.equal(research.href, '/ready?task=research&agent=codex#agent-start');
  research.listeners.click({ button: 0, preventDefault() {} });
  assert.equal(picker.value, 'research');
  await button.listeners.click();
  await share.listeners.click();
  assert.equal(shared[0], copied());
  assert.match(copied(), /research question I already asked/);
  assert.match(copied(), /one concrete check you actually completed/);
  assert.match(copied(), /Do not publish it/);
  assert.doesNotMatch(copied(), /setup\.example\.com|fictional pub roster|my chosen project/);
  picker.value = 'setup';
  await picker.listeners.change();
  assert.match(prompt.textContent, /setup\.example\.com[\s\S]*fictional pub roster/);
});

test('an existing-app change travels only with its own copied or shared handoff', async () => {
  const shared = [];
  const { address, picker, button, share, prompt, concept, revisionDraft, revisionField, initLink, copied } =
    readyHandoffFixture((data) => shared.push(data.text));
  address.value = 'first-app.example.com';
  picker.value = 'revise';
  await picker.listeners.change();
  assert.equal(revisionField.hidden, false);
  revisionDraft.value = 'Move the swap to 3 pm.\nKeep the current address.';
  await revisionDraft.listeners.input();
  await button.listeners.click();
  await share.listeners.click();
  assert.equal(shared[0], copied());
  assert.match(copied(), /> Move the swap to 3 pm\.\n> Keep the current address\./);
  assert.match(copied(), /same repository, account, deployment target/);
  assert.doesNotMatch(copied(), /fictional pub roster|first-app\.example\.com/);

  for (const task of ['check', 'research', 'setup']) {
    picker.value = task;
    await picker.listeners.change();
    assert.equal(revisionField.hidden, true);
    assert.doesNotMatch(prompt.textContent, /Move the swap/);
    assert.equal(revisionDraft.value, 'Move the swap to 3 pm.\nKeep the current address.');
  }
  assert.match(prompt.textContent, /fictional pub roster/);
  concept.value = '';
  await concept.listeners.input();
  assert.equal(initLink.target, '_blank', 'navigating away keeps the unsent change in its tab');
  picker.value = 'revise';
  await picker.listeners.change();
  assert.match(prompt.textContent, /Move the swap to 3 pm/);
});

test('an incomplete first address gates setup but never prevents read-only recovery', async () => {
  const { address, picker, button, download, share, prompt, recheck, copied } = readyHandoffFixture();
  for (const task of ['setup', 'resume', 'check', 'browser', 'setup']) {
    if (task === 'resume') {
      recheck.listeners.click({ button: 0, preventDefault() {} });
      assert.equal(picker.value, 'resume');
    } else {
      picker.value = task;
      await picker.listeners.change();
    }
    assert.equal(button.disabled, task === 'setup', task);
    assert.equal(download.disabled, task === 'setup', task);
    assert.equal(share.disabled, task === 'setup', task);
    if (task === 'check' || task === 'resume') {
      await button.listeners.click();
      assert.equal(copied(), prompt.textContent);
      assert.match(copied(), /explicitly confirmed existing target/);
      assert.doesNotMatch(copied(), /partial-host|fictional pub roster/);
    }
  }
  address.value = 'hello.example.com';
  await picker.listeners.change();
  assert.equal(button.disabled, false);
  assert.match(prompt.textContent, /hello\.example\.com/);
  assert.match(prompt.textContent, /A fictional pub roster/);
  for (const task of ['check', 'resume']) {
    picker.value = task;
    await picker.listeners.change();
    await button.listeners.click();
    assert.match(copied(), /explicitly confirmed existing target/);
    assert.doesNotMatch(copied(), /hello\.example\.com|First-address preference|fictional pub roster/);
  }
});

test('the device share result sends the user back to their agent, with copy available', async () => {
  let resolveShare;
  const shares = [];
  const { picker, button, download, share, prompt, message, copied } = readyHandoffFixture((data) => {
    shares.push(Object.entries(data));
    return new Promise((resolve) => { resolveShare = resolve; });
  });
  picker.value = 'check';
  picker.listeners.change();
  const pending = share.listeners.click();
  await share.listeners.click();
  assert.deepEqual(shares, [[['text', prompt.textContent]]]);
  assert.equal(share.attributes.get('aria-disabled'), 'true');
  assert.equal(button.disabled, false);
  assert.equal(download.disabled, false);
  resolveShare();
  await pending;
  assert.equal(message.textContent, 'Open your coding agent and check that the handoff is there.');
  assert.equal(share.attributes.has('aria-disabled'), false);

  const laterShare = share.listeners.click();
  await button.listeners.click();
  resolveShare();
  await laterShare;
  assert.equal(copied(), prompt.textContent);
  assert.equal(message.dataset.state, 'copied');
});

test('an aborted device share leaves the draft ready to copy or download', async () => {
  const { address, picker, button, download, share, prompt, message } = readyHandoffFixture(async () => {
    throw new DOMException('Share was cancelled', 'AbortError');
  });
  address.value = 'hello.example.com';
  picker.listeners.change();
  const draft = prompt.textContent;
  await share.listeners.click();
  assert.equal(message.textContent, 'You can try sharing again, or copy or download the handoff.');
  assert.equal(prompt.textContent, draft);
  assert.equal(button.disabled, false);
  assert.equal(download.disabled, false);
});

class EventTargetWithState {
  dataset = {};
  listeners = {};
  attributes = new Map();
  constructor(props) { Object.assign(this, props); }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
  focus() {}
}

test('the free-first sheet preserves the ready draft through the shared reference-tab route', () => {
  const link = read('src/pages/ready.astro').split('\n').find((line) => line.includes('Read the free-first cheat sheet'));
  assert.match(link, /<a href=\{'\/ready\/start-for-free' \+ guideQuery\} data-ready-agent-link data-ready-setup-guide>Read the free-first cheat sheet<span data-ready-guide-tab hidden>/);

  const sheet = read('src/pages/ready/start-for-free.astro');
  assert.match(sheet, /searchParams\.get\('view'\) === 'reference'/);
  assert.match(sheet, /referenceView && <p>[^<]*original Get Ready tab[^<]*<\/p>/);
  assert.match(sheet, /!referenceView && <a class="button" href=\{readyTaskHref\('setup', selectedAgent\)\}>Get the setup prompt<\/a>/);
  assert.match(sheet, /href="\/ready\/start-for-free\.md" download="start-for-free\.md"/);
});

test('Get Ready asks for a brief same-chat result before any optional report', () => {
  for (const task of ['setup', 'revise', 'check', 'resume']) {
    const { prompt } = readyTasks[task];
    assert.match(prompt, /Reply in this same chat first/);
    assert.match(prompt, /measured elapsed time and cost/);
    assert.match(prompt, /which check proved it/);
    assert.match(prompt, /reply here when it’s complete/);
    assert.match(prompt, /For optional detail, offer the redacted progress report/);
    assert.doesNotMatch(prompt, /give me the redacted JSON so I can paste/i);
  }
  assert.doesNotMatch(readyTasks.browser.prompt, /For optional detail, offer the redacted progress report/);
});

test('an existing-app change uses the same target and ignores first-app address choices', async () => {
  const { address, picker, button, prompt, copied } = readyHandoffFixture();
  picker.value = 'revise';
  address.value = 'https://wrong-first-address.example.test/';
  await picker.listeners.change();
  assert.equal(button.disabled, false);
  await button.listeners.click();
  assert.equal(copied(), prompt.textContent);
  assert.match(copied(), /same repository, account, deployment target and current live source/);
  assert.match(copied(), /keep the check read-only/);
  assert.match(copied(), /update-owned-reference/);
  assert.match(copied(), /changed behaviour at the same HTTPS address/);
  assert.match(copied(), /--update-owned-reference --use-saved-release/);
  assert.match(copied(), /run a read-only check on the same target first/);
  assert.doesNotMatch(copied(), /wrong-first-address|fictional pub roster|genuinely new app/);
  assert.equal(readyTaskHref('revise', 'codex'), '/ready?task=revise&agent=codex#agent-start');
});

test('saved progress can be rechecked after any interruption without assuming sign-in', () => {
  const { label, prompt } = readyTasks.resume;
  assert.equal(label, 'Recheck saved progress');
  assert.match(prompt, /^Recheck my saved Get Ready progress after an interruption\./);
  assert.doesNotMatch(prompt, /I have finished the account sign-in step/);
  assert.match(prompt, /Find the private receipt in this actual workspace/);
  assert.match(prompt, /Do not automatically retry an unfinished operation/);
  assert.match(prompt, /If no matching receipt exists, say so and inspect the current environment read-only/);
});

test('setup uses the existing idea and verifies the target before starter creation', async () => {
  const { address, picker, button, prompt, copied } = readyHandoffFixture();
  address.value = 'hello.example.com';
  await picker.listeners.change();
  await button.listeners.click();
  assert.equal(copied(), prompt.textContent);
  assert.match(copied(), /Use my idea if it is already in this chat or included below/);
  assert.match(copied(), /Start with a read-only check of the selected workspace/);
  assert.match(copied(), /continue an existing app only in the intended, authorised project/);
  assert.match(copied(), /For a genuinely new app in a confirmed empty workspace/);
  assert.match(copied(), /ask once before writing/);
  assert.match(copied(), /> A fictional pub roster/);
  assert.doesNotMatch(copied(), /Prepare my environment before asking for an app idea/);
});

test('Init stays in a separate tab while an idea or report is open', () => {
  const { concept, progressActions, initTab, initLink, window } = readyHandoffFixture();
  assert.equal(initLink.target, '_blank');
  assert.equal(initLink.rel, 'noopener');
  assert.equal(initTab.hidden, false);

  concept.value = '';
  concept.listeners.input();
  assert.equal(initLink.target, '_self');
  assert.equal(initTab.hidden, true);

  progressActions.hidden = false;
  window.listeners[readyReportEvent]();
  assert.equal(initLink.target, '_blank');
  assert.equal(initTab.hidden, false);

  progressActions.hidden = true;
  window.listeners[readyReportEvent]();
  assert.equal(initLink.target, '_self');
  assert.equal(initLink.rel, '');
  assert.equal(initTab.hidden, true);
});

test('all Get Ready links to Init share the state-preserving behavior', () => {
  const ready = read('src/pages/ready.astro');
  const links = ready.match(/<a href=\{initHref\}[^>]*>.*?<\/a>/g);
  assert.equal(links.length, 2);
  const reportLink = read('src/components/ReadyProgress.astro').match(/<a [^>]*data-ready-init\s[^>]*>.*?<\/a>/)[0];
  for (const link of [...links, reportLink]) {
    assert.match(link, /data-ready-open-init(?:\s|>)/);
    assert.match(link, /data-ready-init-tab hidden/);
  }
});

test('the phone workspace link chooses a read-only check in place', () => {
  const { concept, picker, phoneCheck, prompt } = readyHandoffFixture();
  assert.equal(phoneCheck.href, '/ready?task=check&agent=codex#agent-start');
  phoneCheck.listeners.click({ button: 0, ctrlKey: true, preventDefault: assert.fail });
  assert.equal(picker.value, 'setup');
  let handled = false;
  phoneCheck.listeners.click({ button: 0, preventDefault() { handled = true; } });
  assert.equal(handled, true);
  assert.equal(picker.value, 'check');
  assert.equal(concept.value, 'A fictional pub roster');
  assert.match(prompt.textContent, /verify whether this session can read the selected workspace/);
  assert.match(prompt.textContent, /whether work can continue after I leave the chat/);
  assert.match(prompt.textContent, /say that persistence is unknown/);
  assert.match(prompt.textContent, /Do not install tools, create repositories, change origins or DNS, or deploy/);
  assert.doesNotMatch(prompt.textContent, /A fictional pub roster/);
});
