import { inspectRecord, spinDiagnostics } from '../lib/spin-record.mjs';
import { spinModeLabel } from '../lib/spin-protocol.mjs';

const messages = {
  code: 'Paste all 64 characters of the draw code or leave it blank.',
  size: 'Choose a record up to 8 MB with at most 10,000 spins.',
  file: 'Choose a JSON draw record downloaded from Spin.',
  open: 'This draw is still open. Download the record after it closes.',
  different: 'This file has a different draw code. Check which draw it came from.',
  invalid: 'The record failed the check. Ask for the original download.',
  matched: 'The rounds and score match your draw code.',
  consistent: 'The rounds and score agree with the file. No earlier code was supplied.',
};

export function mountSpinRecord(get, current) {
  const file = get('record-file');
  const code = get('record-code');
  const check = get('check-file');
  const status = get('record-status');
  const result = get('record-result');
  const rounds = get('record-rounds');
  const range = get('record-range');
  const page = get('record-page');
  const pageSize = 100;
  let pending;
  let checked;
  // Keep the full verified result, but bound the number of list nodes that
  // WebKit must tear down when a file is replaced or cleared.
  function showPage() {
    if (!checked) return;
    const start = Math.max(page.selectedIndex, 0) * pageSize;
    rounds.start = start + 1;
    rounds.replaceChildren(...checked.rounds.slice(start, start + pageSize).map(round => {
      const row = document.createElement('li');
      row.textContent = checked.config.entries[round.winner] + (round.tieBreak ? ' (tie-break)' : '');
      return row;
    }));
    rounds.scrollTop = 0;
  }
  page.addEventListener('change', showPage);
  function reset() {
    pending?.abort();
    pending = undefined;
    status.textContent = '';
    result.hidden = true;
    get('record-title').textContent = '';
    get('record-score').textContent = '';
    checked = undefined;
    range.hidden = true;
    page.replaceChildren();
    rounds.replaceChildren();
    check.disabled = !file.files.length;
  }
  file.addEventListener('change', reset);
  code.addEventListener('input', reset);
  get('clear-file').addEventListener('click', () => {
    file.value = code.value = '';
    reset();
    file.focus();
  });
  check.addEventListener('click', async () => {
    reset();
    const selected = file.files[0];
    if (!selected) return;
    const task = pending = new AbortController();
    check.disabled = true;
    status.textContent = 'Checking the draw…';
    try {
      const { state, record } = await inspectRecord(selected, code.value, task.signal);
      if (task.signal.aborted) return;
      status.textContent = messages[state];
      if (!record) return;
      const { entries, question, bestOf } = record.config;
      const outcome = record.status === 'abandoned' ? 'Draw abandoned' :
        record.winner < 0 ? 'Tie' : entries[record.winner] + ' won';
      get('record-title').textContent = question;
      const scores = entries.map((label, i) => label + ' · ' + record.totals[i]);
      get('record-score').textContent = [spinModeLabel(bestOf) + ' · ' + outcome, ...scores].join('\n');
      checked = record;
      const count = record.rounds.length;
      if (count > pageSize) {
        for (let i = 0; i < count; i += pageSize) {
          const end = Math.min(count, i + pageSize);
          page.add(new Option((i + 1) + '–' + end + ' of ' + count, String(i)));
        }
        range.hidden = false;
      }
      showPage();
      rounds.parentElement.hidden = !record.rounds.length;
      result.hidden = false;
    } catch {
      if (!task.signal.aborted) status.textContent = 'Spin couldn’t check this file. Try the original download.';
    } finally {
      if (!task.signal.aborted) check.disabled = false;
    }
  });
  for (const kind of ['code', 'report']) {
    const button = get('copy-' + kind);
    button.addEventListener('click', async () => {
      const { session, animation, example, verification } = current();
      if (!session) return;
      const value = kind === 'code' ? session.commitment :
        JSON.stringify(spinDiagnostics(button.dataset.build, session, animation, example, verification), null, 2);
      const feedback = get(kind + '-status');
      try {
        await navigator.clipboard.writeText(value);
        feedback.textContent = kind === 'code' ? 'Draw code copied.' : 'Technical details copied.';
      } catch {
        feedback.textContent = 'Copy this text manually. ' + value;
      }
    });
  }
}
