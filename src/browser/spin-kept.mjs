import {spinIdPattern} from '../lib/spin-protocol.mjs';

// Separate keys let two tabs keep different results without a read/modify/write race.
const prefix = 'composer-spin-kept:';
/**
 * @typedef {{id:string, question:string, result:string, until:number, slots:boolean}} KeptDraw
 * @param {Pick<Storage,'length'|'key'|'getItem'|'removeItem'>} storage
 * @returns {KeptDraw[]}
 */
export function keptDraws(storage, now = Date.now()) {
  const result = [];
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const id = key.slice(prefix.length);
    if (!spinIdPattern.test(id)) continue;
    /** @type {unknown} */
    let entry;
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      entry = JSON.parse(raw);
    } catch { continue; }
    if (!entry || typeof entry !== 'object' ||
        !('question' in entry) || typeof entry.question !== 'string' ||
        !('result' in entry) || typeof entry.result !== 'string' ||
        !('until' in entry) || typeof entry.until !== 'number' || !Number.isFinite(new Date(entry.until).getTime())) continue;
    if (entry.until <= now) { storage.removeItem(key); continue; }
    result.push({id, question:entry.question, result:entry.result, until:entry.until, slots:'slots' in entry && entry.slots === true});
  }
  return result.sort((a,b) => b.until - a.until);
}

/**
 * @typedef {Pick<import('../lib/spin-protocol.mjs').SpinReceipt,'id'|'status'|'config'|'winner'> & {expiresAt:string}} Session
 * @param {HTMLElement} root
 * @param {((name:'kept')=>HTMLDetailsElement) & ((name:'keep-result')=>HTMLButtonElement) & ((name:string)=>HTMLElement)} get
 * @returns {(session:Session|null, slots:boolean)=>void}
 */
export function mountKeptDraws(root, get) {
  const panel = get('kept'), list = get('kept-list'), save = get('keep-result');
  const shortcut = get('open-kept');
  shortcut.onclick = () => {
    panel.open = true;
    panel.querySelector('summary')?.focus({preventScroll:true});
    panel.scrollIntoView({block:'center',behavior:'instant'});
  };
  /** @type {KeptDraw|null} */
  let current = null;
  function refresh(forgot = false) {
    // A second tab can add or forget a draw while this list has keyboard focus.
    const active = document.activeElement;
    const focusedId = list.contains(active) ? active?.closest('li')?.dataset.keptId : undefined;
    /** @type {HTMLElement|undefined} */
    let restore;
    list.replaceChildren();
    save.hidden = !current;
    panel.hidden = !current;
    try {
      const entries = keptDraws(localStorage);
      panel.hidden = !current && !entries.length;
      get('kept-count').textContent = entries.length ? ' (' + entries.length + ')' : '';
      save.disabled = entries.some(entry => entry.id === current?.id);
      save.textContent = save.disabled ? 'Result kept' : 'Keep this result';
      for (const entry of entries) {
        const item = document.createElement('li');
        item.dataset.keptId = entry.id;
        const link = document.createElement('a');
        const title = document.createElement('strong');
        title.textContent = entry.question;
        const url = new URL(root.dataset.spinPath ?? location.pathname, location.origin);
        url.searchParams.set('session', entry.id);
        if (entry.slots) url.searchParams.set('display','slots');
        link.href = url.href;
        link.append(title, document.createElement('br'), entry.result + ' · until ' + new Date(entry.until).toLocaleDateString());
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Forget';
        remove.setAttribute('aria-label', 'Forget ' + entry.question);
        remove.onclick = () => {
          try {
            localStorage.removeItem(prefix + entry.id);
            refresh(true);
            get('kept-status').textContent = 'Removed from this browser. The draw link still works until it expires.';
          } catch { unavailable(); }
        };
        if (entry.id === focusedId) restore = active instanceof HTMLButtonElement ? remove : link;
        item.append(link,remove);
        list.append(item);
      }
    } catch { unavailable(); }
    if (forgot || focusedId) (restore ?? (panel.hidden ? get('spin-now') : panel.querySelector('summary')))?.focus();
    shortcut.hidden = panel.hidden;
    shortcut.textContent = current && !save.disabled ? 'Keep or revisit' : 'Saved results';
  }
  function unavailable() {
    if (current) get('kept-status').textContent = 'This browser couldn’t update the list. Copy the draw link instead.';
  }
  save.onclick = () => {
    if (!current) return;
    try {
      const {id, ...entry} = current;
      localStorage.setItem(prefix + id, JSON.stringify(entry));
      refresh();
      get('kept-status').textContent = 'Kept in this browser.';
    } catch { unavailable(); }
  };
  window.addEventListener('pageshow', () => refresh());
  window.addEventListener('storage', e => { if (!e.key || e.key.startsWith(prefix)) refresh(); });
  refresh();
  return (session, slots) => {
    if (session?.id !== current?.id) get('kept-status').textContent = '';
    current = session?.status === 'completed' && spinIdPattern.test(session.id) ? {
      id:session.id, question:session.config.question, slots, until:Date.parse(session.expiresAt),
      result:session.winner < 0 ? 'Tie' : session.config.entries[session.winner],
    } : null;
    refresh();
  };
}
