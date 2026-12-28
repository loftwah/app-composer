import maestroExample from '../data/release-promotion-maestro.json' with { type: 'json' };
import { promptMatches } from './prompt-search';
import { currentClipboard } from './current-clipboard';
import { promptModules, promptModule, renderPrompt, readPromptDraft, promptStorageKey, type PromptValues } from './prompt-library';

const root = document.querySelector<HTMLElement>('[data-prompt-library]');
if (root) {
  const drafts: Record<string, PromptValues> = {};
  let selected = '';
  let sharedProject = '';
  const clipboard = currentClipboard();
  let exportVersion = 0;
  function invalidateExport() {
    exportVersion++;
    clipboard.invalidate();
  }
  const get = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const all = <T extends HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)];
  const search = get<HTMLInputElement>('#prompt-search');
  const status = get<HTMLElement>('[data-draft-status]');
  const browse = get<HTMLButtonElement>('[data-show-jobs]');
  const tasks = get<HTMLElement>('#prompt-jobs');
  const matches = get<HTMLUListElement>('[data-matches]');
  const rows = all<HTMLLIElement>('[data-task-row]').map(row => ({row, category: row.parentElement!, id: row.dataset.taskRow!}));
  const byId = new Map(rows.map(({id,row}) => [id, row]));
  const guides = get<HTMLDetailsElement>('.prompt-guides');
  function showJobs(visible: boolean) {
    root?.toggleAttribute('data-browsing', visible);
    browse.setAttribute('aria-expanded', String(visible));
  }
  browse.addEventListener('click', () => {
    const open = !root.hasAttribute('data-browsing');
    showJobs(open);
    if (open) search.focus();
  });
  search.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const first = root.querySelector<HTMLAnchorElement>('[data-task-row]:not([hidden]) a');
    if (event.key === 'Enter' && search.value.trim() && first) {
      event.preventDefault();
      first.click();
    }
    if (event.key === 'ArrowDown' && first) {
      event.preventDefault();
      showJobs(true);
      first.focus();
    }
  });
  tasks.addEventListener('keydown', event => {
    if (event.isComposing || !['ArrowUp','ArrowDown'].includes(event.key)) return;
    const items = all<HTMLAnchorElement>('[data-task-row]:not([hidden]) a');
    const current = items.indexOf(document.activeElement as HTMLAnchorElement);
    if (current < 0) return;
    event.preventDefault();
    if (event.key === 'ArrowUp' && current === 0) search.focus();
    else items[current + (event.key === 'ArrowUp' ? -1 : 1)]?.focus();
  });
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !guides.contains(event.target)) guides.open = false;
  });
  guides.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !guides.contains(event.relatedTarget)) guides.open = false;
  });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (guides.open) {
      guides.open = false;
      guides.querySelector('summary')?.focus();
    } else if (event.target instanceof Element && event.target.closest('.prompt-index')) {
      search.value = '';
      filter();
      showJobs(false);
      search.focus();
    }
  });
  function values(id: string): PromptValues { return drafts[id] ?? {}; }
  function showPreview(id: string, template = false) {
    const result = renderPrompt(id, values(id), { template });
    const article = get<HTMLElement>(`[data-prompt-job="${id}"]`);
    article.querySelector<HTMLElement>('[data-prompt-preview]')!.textContent = result.text;
    article.querySelector<HTMLElement>('[data-preview-mode]')!.textContent = template ? 'Template · replace bracketed details' : result.missing.length ? 'Needs your required details' : 'Exactly what you will copy';
    const jump = article.querySelector<HTMLButtonElement>('[data-next-detail]')!;
    jump.textContent = result.missing.length
      ? `Next required detail (${result.missing.length} left)`
      : 'Read the prompt';
    jump.onclick = () => {
      const target = result.missing.length
        ? article.querySelector<HTMLElement>(`textarea[name="${result.missing[0]}"]`)
        : article.querySelector<HTMLElement>('[data-prompt-preview]');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'center', behavior: 'instant' });
    };
    const manual = article.querySelector<HTMLTextAreaElement>('[data-manual] textarea')!;
    manual.value = result.text;
    return result;
  }
  function select(id: string, focus: boolean) {
    invalidateExport();
    if (!promptModule(id)) id = 'setup';
    selected = id;
    showJobs(false);
    guides.open = false;
    for (const article of all<HTMLElement>('[data-prompt-job]')) article.hidden = article.dataset.promptJob !== id;
    for (const link of all<HTMLAnchorElement>('.prompt-tasks [data-prompt-link]')) {
      if (link.dataset.promptLink === id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    get<HTMLElement>(`[data-copy-status="${id}"]`).textContent = '';
    get<HTMLElement>(`[data-manual="${id}"]`).hidden = true;
    showPreview(id);
    if (focus) get<HTMLElement>(`[data-prompt-job="${id}"] h2`).focus();
  }
  function hashId(): string {
    try { const id = decodeURIComponent(location.hash.slice(1)); return promptModule(id)?.id ?? 'setup'; }
    catch { return 'setup'; }
  }
  function filter() {
    const query = search.value.trim();
    const results = promptMatches(query);
    const count = results.length;
    for (const category of all<HTMLElement>('[data-category]')) category.hidden = !!query;
    matches.hidden = !query;
    for (const {row, category} of rows) {
      row.hidden = !!query;
      if (!query) category.append(row);
    }
    if (query) {
      matches.replaceChildren();
      for (const id of results) {
        const row = byId.get(id)!;
        row.hidden = false;
        matches.append(row);
      }
    }
    tasks.scrollTop = 0;
    get<HTMLElement>('.prompt-index').scrollTop = 0;
    get<HTMLElement>('[data-empty]').hidden = count !== 0;
    get<HTMLElement>('.prompt-tasks').hidden = count === 0;
    get<HTMLElement>('#prompt-count').textContent = `${count} ${count === 1 ? 'job' : 'jobs'}${query ? ' found' : ' to choose from'}`;
  }
  function applyDrafts() {
    invalidateExport();
    for (const form of all<HTMLFormElement>('[data-prompt-fields]')) {
      const id = form.dataset.promptFields!;
      for (const field of form.querySelectorAll<HTMLTextAreaElement>('textarea')) {
        field.value = drafts[id]?.[field.name] ?? '';
        field.removeAttribute('aria-invalid');
      }
    }
    for (const item of promptModules) {
      showPreview(item.id);
      get<HTMLElement>(`[data-manual="${item.id}"]`).hidden = true;
      get<HTMLElement>(`[data-copy-status="${item.id}"]`).textContent = '';
    }
  }
  function validCompleted(id: string) {
    const result = showPreview(id);
    for (const field of all<HTMLTextAreaElement>(`[data-prompt-fields="${id}"] textarea`)) field.setAttribute('aria-invalid', String(result.missing.includes(field.name)));
    if (result.missing.length) {
      get<HTMLElement>(`[data-copy-status="${id}"]`).textContent = 'Add the required details, or use Copy template to fill them in with your agent.';
      get<HTMLTextAreaElement>(`[data-prompt-fields="${id}"] textarea[name="${result.missing[0]}"]`).focus();
      return null;
    }
    return result;
  }
  async function copy(id: string, template: boolean) {
    invalidateExport();
    const result = template ? showPreview(id, true) : validCompleted(id);
    if (!result) return;
    const copyStatus = get<HTMLElement>(`[data-copy-status="${id}"]`);
    await clipboard.write(result.text, {
      copied() {
        copyStatus.textContent = template ? 'Template copied. Replace its bracketed details in your agent.' : 'Prompt copied. Paste it into your agent to begin.';
        get<HTMLElement>(`[data-manual="${id}"]`).hidden = true;
      },
      denied() {
        copyStatus.textContent = 'Your browser could not copy this. Select the complete prompt below and copy it manually.';
        get<HTMLElement>(`[data-manual="${id}"]`).hidden = false;
        const manual = get<HTMLTextAreaElement>(`[data-manual="${id}"] textarea`);
        manual.focus();
        manual.select();
      },
    });
  }
  async function sharePrompt(id: string) {
    invalidateExport();
    const version = exportVersion;
    const output = validCompleted(id);
    if (!output) return;
    const message = get<HTMLElement>(`[data-copy-status="${id}"]`);
    get<HTMLElement>(`[data-manual="${id}"]`).hidden = true;
    message.textContent = '';
    try {
      await navigator.share({text: output.text});
      if (version === exportVersion) message.textContent = 'Handed the completed prompt to your device.';
    } catch (error) {
      if (version !== exportVersion) return;
      message.textContent = error instanceof Error && error.name === 'AbortError'
        ? 'Sharing cancelled. Your prompt is still here.'
        : 'Couldn’t share this prompt. Use Copy completed prompt or Download Markdown.';
    }
  }
  if (typeof navigator.share === 'function') {
    for (const button of all<HTMLButtonElement>('[data-share-prompt]')) {
      button.hidden = false;
      button.addEventListener('click', () => void sharePrompt(button.dataset.sharePrompt!));
    }
  }
  const projectFields = all<HTMLTextAreaElement>('[data-prompt-fields] textarea[name="project"]');
  for (const element of all<HTMLElement>('[data-enhanced]')) element.hidden = false;
  root.dataset.enhanced = 'true';
  for (const form of all<HTMLFormElement>('[data-prompt-fields]')) {
    form.addEventListener('submit', event => event.preventDefault());
    form.addEventListener('input', event => {
      invalidateExport();
      const field = event.target;
      if (!(field instanceof HTMLTextAreaElement)) return;
      const id = form.dataset.promptFields!;
      drafts[id] ??= {};
      drafts[id][field.name] = field.value;
      status.textContent = '';
      if (field.name === 'project') {
        for (const peer of projectFields) {
          const peerId = peer.form!.dataset.promptFields!;
          if (peer === field || (peer.value && peer.value !== sharedProject)) continue;
          // A filled job may include permissions, recipients or release details
          // for its original target. Only share project names with untouched jobs.
          if (Object.entries(values(peerId)).some(([key, value]) => key !== 'project' && value.trim())) continue;
          drafts[peerId] ??= {};
          drafts[peerId].project = field.value;
          peer.value = field.value;
        }
        sharedProject = field.value;
      }
      field.removeAttribute('aria-invalid');
      get<HTMLElement>(`[data-copy-status="${id}"]`).textContent = '';
      get<HTMLElement>(`[data-manual="${id}"]`).hidden = true;
      showPreview(id);
    });
  }
  for (const link of all<HTMLAnchorElement>('[data-prompt-link]')) link.addEventListener('click', () => {
    search.value = ''; filter();
    select(link.dataset.promptLink!, true);
  });
  for (const button of all<HTMLButtonElement>('[data-copy-completed]')) button.addEventListener('click', () => void copy(button.dataset.copyCompleted!, false));
  for (const button of all<HTMLButtonElement>('[data-copy-template]')) button.addEventListener('click', () => void copy(button.dataset.copyTemplate!, true));
  for (const button of all<HTMLButtonElement>('[data-download]')) button.addEventListener('click', () => {
    invalidateExport();
    const id = button.dataset.download!;
    const result = validCompleted(id);
    if (!result) return;
    const file = new Blob([`# ${promptModule(id)!.title}\n\n${result.text}\n`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `composer-${id}-prompt.md`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    get<HTMLElement>(`[data-copy-status="${id}"]`).textContent = 'Markdown download prepared from this completed prompt.';
  });
  get<HTMLButtonElement>('[data-save]').addEventListener('click', () => {
    const payload = JSON.stringify({ version: 1, modules: drafts });
    if (!readPromptDraft(payload)) {
      status.textContent = 'Couldn’t save these details. Shorten your entries or download the current prompt.';
      return;
    }
    try {
      localStorage.setItem(promptStorageKey, payload);
      status.textContent = 'Prompt details saved on this device.';
    }
    catch { status.textContent = 'This browser could not save details. They remain in this tab; copy or download the prompt before leaving.'; }
  });
  get<HTMLButtonElement>('[data-restore]').addEventListener('click', () => {
    try {
      const restored = readPromptDraft(localStorage.getItem(promptStorageKey));
      if (!restored) { status.textContent = 'No usable saved prompt details were found. Your current entries are unchanged.'; return; }
      for (const id of Object.keys(drafts)) delete drafts[id];
      Object.assign(drafts, restored); applyDrafts();
      sharedProject = drafts[selected]?.project ?? drafts.setup?.project ?? '';
      status.textContent = 'Saved details restored.';
    } catch { status.textContent = 'This browser could not read saved details. Your current entries are unchanged.'; }
  });
  const clear = get<HTMLDialogElement>('[data-clear-dialog]');
  get<HTMLButtonElement>('[data-reset]').addEventListener('click', () => {
    clear.returnValue = '';
    clear.showModal();
  });
  clear.addEventListener('close', () => {
    if (clear.returnValue !== 'clear') return;
    for (const id of Object.keys(drafts)) delete drafts[id];
    sharedProject = '';
    applyDrafts();
    try { localStorage.removeItem(promptStorageKey); status.textContent = 'Prompt details cleared from this tab and device.'; }
    catch { status.textContent = 'Prompt details cleared from this tab. This browser could not remove saved device data.'; }
  });
  get<HTMLButtonElement>('[data-clear-search]').addEventListener('click', () => {
    search.value = '';
    filter();
    search.focus();
  });
  search.addEventListener('input', () => {
    showJobs(true);
    filter();
  });
  window.addEventListener('hashchange', () => {
    // Link clicks select immediately. A delayed second selection could close a new search.
    const next = hashId();
    if (next === selected) return;
    search.value = '';
    filter();
    select(next, true);
  });
  const promotionExample = hashId() === 'promote-release' &&
    new URLSearchParams(location.search).get('example') === 'maestro';
  if (promotionExample) {
    drafts['promote-release'] = { ...maestroExample };
    applyDrafts();
  }
  select(hashId(), promotionExample);
  filter();
}
