import {spinIdPattern} from '../lib/spin-protocol.mjs';

// Separate keys let two tabs keep different results without a read/modify/write race.
const prefix = 'composer-spin-kept:';
export function keptDraws(storage, now = Date.now()) {
  const result = [];
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const id = key.slice(prefix.length);
    if (!spinIdPattern.test(id)) continue;
    let entry;
    try { entry = JSON.parse(storage.getItem(key)); } catch { continue; }
    if (!entry || typeof entry.question !== 'string' || typeof entry.result !== 'string' ||
        !Number.isFinite(entry.until)) continue;
    if (entry.until <= now) { storage.removeItem(key); continue; }
    result.push({id, question:entry.question, result:entry.result, until:entry.until, slots:entry.slots === true});
  }
  return result.sort((a,b) => b.until - a.until);
}

export function mountKeptDraws(root, get) {
  const panel = get('kept'), list = get('kept-list'), save = get('keep-result');
  const shortcut = get('open-kept');
  shortcut.onclick = () => {
    panel.open = true;
    panel.querySelector('summary').focus({preventScroll:true});
    panel.scrollIntoView({block:'center',behavior:'instant'});
  };
  let current;
  function refresh() {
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
        const link = document.createElement('a');
        const title = document.createElement('strong');
        title.textContent = entry.question;
        const url = new URL(root.dataset.spinPath, location.origin);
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
            refresh();
            (panel.hidden ? get('spin-now') : panel.querySelector('summary')).focus();
            get('kept-status').textContent = 'Removed from this browser. The draw link still works until it expires.';
          } catch { unavailable(); }
        };
        item.append(link,remove);
        list.append(item);
      }
    } catch { unavailable(); }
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
  window.addEventListener('pageshow', refresh);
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
