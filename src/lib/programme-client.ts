import { isProgramme, programmeFile, readProgramme } from "./programme-transfer.mjs";
import { programmePage } from "./programme-page";

type Entries = Record<string, unknown>;

export function programmeTools(current: () => Entries, replace: (entries: Entries) => void) {
  const find = <T extends HTMLElement = HTMLElement>(key: string) =>
    document.querySelector<T>('[data-gig-' + key + ']')!;
  const status = find('status');
  const review = find('review');
  const file = find<HTMLInputElement>('import');
  let revision = 0;
  let pending: Entries | undefined;
  let undo: Entries | undefined;
  let active = false;

  function clearReview() {
    revision++;
    pending = undefined;
    review.hidden = true;
    find('summary').textContent = '';
    status.textContent = '';
  }

  function changed() {
    clearReview();
    undo = undefined;
    find('undo').hidden = true;
  }

  function modelChanged(model: unknown) {
    changed();
    active = isProgramme(model);
    find('tools').hidden = !active;
    find('shortcuts').hidden = !active;
    document.querySelector('[data-entry-heading]')!.textContent = active ? 'Make a gig poster' : 'Try the form';
    file.value = '';
  }

  function download(html: boolean) {
    if (!active) return;
    clearReview();
    try {
      const entry = programmeFile(current());
      const blob = new Blob([html ? programmePage(entry.values) : JSON.stringify(entry, null, 2)],
        {type: html ? 'text/html;charset=utf-8' : 'application/json'});
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = html ? 'programme.html' : 'programme-editable.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      status.textContent = html
        ? 'Open programme.html in a browser to check the poster. Keep the editable file for changes.'
        : 'Check your downloads for programme-editable.json. Open it here to continue on another device.';
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Check the event details and try again.';
    }
  }
  find('page').addEventListener('click', () => download(true));
  find('download').addEventListener('click', () => download(false));
  file.addEventListener('change', async () => {
    clearReview();
    const selected = file.files?.[0];
    file.value = '';
    if (!active || !selected) return;
    const attempt = revision;
    try {
      if (selected.size > 131072) throw Error('Choose a programme file up to 128 KiB.');
      const text = await selected.text();
      if (attempt !== revision) return;
      const entry = readProgramme(text);
      pending = entry;
      find('summary').textContent = [entry.title,entry.gig_date,entry.venue].join(' · ');
      review.hidden = false;
      find('cancel').focus();
    } catch (error) {
      if (attempt === revision) status.textContent =
        (error instanceof Error ? error.message : 'Unable to read this file.') + ' Your current entries are unchanged.';
    }
  });
  find('cancel').addEventListener('click', () => {
    clearReview();
    status.textContent = 'Kept your current entries.';
    file.focus();
  });
  find('apply').addEventListener('click', () => {
    if (!active || !pending) return;
    const previous = structuredClone(current());
    replace(pending);
    undo = previous;
    clearReview();
    find('undo').hidden = false;
    find('undo').focus();
    status.textContent = 'Opened the programme. You can undo this until your next edit.';
  });
  find('undo').addEventListener('click', () => {
    if (!active || !undo) return;
    replace(undo);
    changed();
    status.textContent = 'Restored your previous entries.';
    file.focus();
  });
  window.addEventListener('pagehide', clearReview);
  return {changed, modelChanged};
}
