import { readOrderFile, writeOrderFile } from '../lib/spin-order-file.mjs';
import { orderText, remaining } from '../lib/spin-order.mjs';

/**
 * @typedef {import('../lib/spin-order.mjs').Draw} Draw
 * @param {((name:'files')=>HTMLDialogElement) & ((name:'file')=>HTMLInputElement) & ((name:string)=>HTMLElement)} find
 * @param {()=>Draw|null|undefined} current
 * @param {(draw:Draw)=>void} replace
 */
export function mountOrderFiles(find, current, replace) {
  const panel = find('files');
  const file = find('file');
  const save = find('backup');
  const roster = find('roster');
  const review = find('review');
  const accept = find('accept');
  const message = find('file-message');
  const heading = find('file-heading');
  /** @type {Draw|undefined} */
  let pending;
  let revision = 0;
  function clear() {
    revision++;
    pending = undefined;
    review.hidden = true;
    message.textContent = '';
    find('file-summary').textContent = '';
    heading.textContent = '';
    file.value = '';
  }
  find('manage').onclick = () => {
    clear();
    const state = current();
    find('export').hidden = !state;
    find('file-current').textContent = state
      ? 'Current draw · ' + state.picks.length + ' of ' + state.limit + ' picked.'
      : 'Open a draw or roster you saved on another device.';
    panel.showModal();
    panel.scrollTop = 0;
  };
  panel.onclose = clear;
  find('file-close').onclick = () => panel.close();
  /** @param {boolean} rosterOnly */
  async function download(rosterOnly) {
    const request = revision;
    try {
      const data = await writeOrderFile(current(), rosterOnly);
      if (request !== revision) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      link.download = rosterOnly ? 'spin-roster.json' : 'spin-draw.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      message.textContent = 'On the other device, open Spin → Draw without repeats → Draw files.';
    } catch {
      if (request === revision)
        message.textContent = 'Couldn’t save this draw. Try saving the text result instead.';
    }
  }
  save.onclick = () => download(false);
  roster.onclick = () => download(true);
  find('import').onclick = () => file.click();
  file.onchange = async () => {
    const source = file.files?.[0];
    if (!source) return;
    clear();
    const request = revision;
    message.textContent = 'Checking file…';
    try {
      const draw = await readOrderFile(source);
      if (request !== revision) return;
      pending = draw;
      message.textContent = '';
      const { entries, picks, limit, teams } = draw;
      const left = remaining(draw).map((i) => entries[i]);
      heading.textContent =
        picks.length === limit ? 'Completed draw' : picks.length ? 'Draw in progress' : 'Fresh roster';
      find('file-summary').textContent = [
        entries.length +
          ' names' +
          (teams ? ' · ' + teams.length + ' teams' : '') +
          ' · ' +
          picks.length +
          ' of ' +
          limit +
          ' picked',
        teams || picks.length ? orderText(draw) : '',
        left.length
          ? (picks.length === limit ? 'Left out' : 'Still in the draw') + '\n' + left.join('\n')
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      accept.textContent = current() ? 'Replace current draw' : 'Open draw';
      find('warning').textContent = current()
        ? 'This replaces the draw in this tab. Save your progress first if you want to keep it.'
        : 'Opening this file replaces the list in the form.';
      review.hidden = false;
      heading.focus();
    } catch (error) {
      if (request === revision) message.textContent = error instanceof Error ? error.message : 'Couldn’t open this draw.';
    }
  };
  accept.onclick = () => {
    if (!pending) return;
    const draw = pending;
    pending = undefined;
    panel.close();
    replace(draw);
  };
}
