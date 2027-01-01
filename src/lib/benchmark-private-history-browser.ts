import { canonicalBenchmarkReport } from './benchmark-report';
import type { parseLocalBenchmarkResult } from './benchmark-local-result';
import type { PrivateBenchmarkRun, PrivateBenchmarkRunSummary, PrivateBenchmarkWorkspace } from './benchmark-private-runs';

type LocalResult = ReturnType<typeof parseLocalBenchmarkResult>;
function portableRun({ report, id, sha256, verification, importedAt }: PrivateBenchmarkRun) {
  return { ...report, privateRun: { id, sha256, verification, importedAt } };
}

const ENDPOINT = '/api/benchmarks/private-runs';

async function request<T>(query = {}, options?: RequestInit): Promise<T> {
  const params = new URLSearchParams(query).toString();
  const response = await fetch(params ? `${ENDPOINT}?${params}` : ENDPOINT, options);
  const data = await response.json();
  if (!response.ok || data?.ok !== true) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'The private history service is unavailable.');
  }
  return data as T;
}

export function mountPrivateBenchmarkHistory(
  getCurrent: () => LocalResult | null,
  openViewer: (result: LocalResult) => void,
  compareViewer: (baseline: LocalResult, current: LocalResult) => boolean,
) {
  const open = document.querySelector<HTMLButtonElement>('#private-history-open');
  const panel = document.getElementById('private-history-controls');
  const workspace = document.querySelector<HTMLSelectElement>('#private-history-workspace');
  const runs = document.querySelector<HTMLSelectElement>('#private-history-run');
  const save = document.querySelector<HTMLButtonElement>('#private-history-save');
  const reopen = document.querySelector<HTMLButtonElement>('#private-history-reopen');
  const compare = document.querySelector<HTMLButtonElement>('#private-history-compare');
  const download = document.querySelector<HTMLButtonElement>('#private-history-download');
  const remove = document.querySelector<HTMLButtonElement>('#private-history-remove');
  const status = document.getElementById('private-history-status');
  if (!open || !panel || !workspace || !runs || !save || !reopen || !compare || !download || !remove || !status) return;

  let busy = false;
  function refreshControls() {
    open!.disabled = busy;
    workspace!.disabled = busy || workspace!.options.length === 0;
    runs!.disabled = busy || runs!.options.length === 0;
    save!.disabled = busy || !workspace!.value || !getCurrent();
    reopen!.disabled = download!.disabled = remove!.disabled = busy || !runs!.value;
    compare!.disabled = busy || !runs!.value || !getCurrent();
  }

  async function operate(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    refreshControls();
    try {
      await action();
    } catch (error) {
      status!.textContent = error instanceof Error ? error.message : 'Private history is unavailable.';
    } finally {
      busy = false;
      refreshControls();
    }
  }

  async function loadRuns(selectedId?: string) {
    runs!.replaceChildren();
    if (!workspace!.value) {
      status!.textContent = workspace!.options.length
        ? 'Choose an owned workspace to continue.'
        : 'You do not have an owned workspace for private runs.';
      return;
    }
    const data = await request<{ runs: PrivateBenchmarkRunSummary[] }>({ workspace: workspace!.value });
    for (const run of data.runs) {
      const option = new Option(`${run.packId ?? 'Local report'} · ${run.generatedAt} · ${run.sha256.slice(0, 12)}`, run.id);
      option.dataset.digest = run.sha256;
      runs!.add(option);
    }
    if (selectedId) runs!.value = selectedId;
    status!.textContent = data.runs.length ? 'Choose a saved result to open or download.' : 'No private runs saved in this workspace.';
  }

  async function currentRun() {
    const id = runs!.value;
    const ownerWorkspace = workspace!.value;
    const digest = runs!.selectedOptions[0]?.dataset.digest;
    const { run } = await request<{ run: PrivateBenchmarkRun }>({ workspace: ownerWorkspace, id });
    const { readPortableBenchmark } = await import('./benchmark-local-result');
    const result = await readPortableBenchmark(portableRun(run));
    if (run.id !== id || run.sha256 !== digest || id !== runs!.value || ownerWorkspace !== workspace!.value)
      throw new Error('The selected report changed. Open private history again.');
    return result;
  }

  open.addEventListener('click', () => void operate(async () => {
    panel.hidden = true;
    status.textContent = 'Loading your owned workspaces…';
    const previous = workspace.value;
    const data = await request<{ workspaces: PrivateBenchmarkWorkspace[] }>();
    const choices = data.workspaces.map(({ id, name }) => new Option(name, id));
    if (choices.length > 1) choices.unshift(new Option('Choose a workspace', ''));
    workspace.replaceChildren(...choices);
    if (previous && data.workspaces.some(({ id }) => id === previous)) workspace.value = previous;
    await loadRuns();
    panel.hidden = false;
  }));
  workspace.addEventListener('change', () => void operate(() => loadRuns()));
  runs.addEventListener('change', refreshControls);

  save.addEventListener('click', () => void operate(async () => {
    const current = getCurrent();
    if (!current || !workspace.value) return;
    status.textContent = 'Saving the open report to this workspace…';
    const data = await request<{ run: PrivateBenchmarkRunSummary }>({ workspace: workspace.value }, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(canonicalBenchmarkReport(current)),
    });
    await loadRuns(data.run.id);
    status.textContent = 'Report saved in your private history.';
  }));

  reopen.addEventListener('click', () => void operate(async () => {
    openViewer(await currentRun());
    status.textContent = 'Saved owner-imported result opened.';
  }));

  compare.addEventListener('click', () => void operate(async () => {
    const current = getCurrent();
    if (!current) return;
    const baseline = await currentRun();
    if (getCurrent() !== current) {
      status.textContent = 'The open report changed. Choose Compare again.';
      return;
    }
    status.textContent = compareViewer(baseline, current)
      ? 'Compared the private baseline with the open report.'
      : 'Choose a run with the same suite and checks.';
  }));

  download.addEventListener('click', () => void operate(async () => {
    const result = await currentRun();
    const { privateRun } = result;
    if (!privateRun) throw new Error('This report has no saved receipt.');
    const { id } = privateRun;
    const file = new Blob([JSON.stringify({ ...canonicalBenchmarkReport(result), privateRun })], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `composer-benchmark-${id}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    status.textContent = 'Portable JSON downloaded.';
  }));

  remove.addEventListener('click', () => void operate(async () => {
    if (!window.confirm('Delete the selected saved run from this workspace?')) return;
    await request({ workspace: workspace.value, id: runs.value }, { method: 'DELETE' });
    await loadRuns();
    status.textContent = 'Saved run deleted from this workspace.';
  }));

  refreshControls();
  return { refreshControls };
}
