import { mountParty } from './spin-party.mjs';
import { mountOrderFiles } from './spin-order-files.mjs';
import { splitTeams, drawOrder, orderText, readNames, remaining, restoreOrder, withoutPreviousPicks } from '../lib/spin-order.mjs';
import { paintSpinWheel, spinAngleAt, spinDistance, winnerAngle } from './spin-wheel.mjs';
import { paintSlots } from './spin-slots.mjs';

const key = 'spin-order-v1';
/** @typedef {import('../lib/spin-order.mjs').Draw} Draw */
/** @param {string} text */
function item(text) {
  const li = document.createElement('li');
  li.textContent = text;
  return li;
}

/**
 * @param {HTMLElement} root @param {()=>string[]} current @param {MediaQueryList} reduced
 * @param {()=>void} arm @param {(volume:number)=>void} tick @param {()=>void} chime
 */
export function mountOrder(root, current, reduced, arm, tick, chime) {
  /**
   * @overload
   * @param {'files'|'party'} [name] @returns {HTMLDialogElement} */
  /**
   * @overload
   * @param {'file'|'filter'} name @returns {HTMLInputElement} */
  /**
   * @overload
   * @param {'limit'|'people'} name @returns {HTMLSelectElement} */
  /**
   * @overload
   * @param {'list'|'fallback'|'names'} name @returns {HTMLTextAreaElement} */
  /**
   * @overload
   * @param {'canvas'} name @returns {HTMLCanvasElement} */
  /**
   * @overload
   * @param {'meter'} name @returns {HTMLProgressElement} */
  /**
   * @overload
   * @param {'open'|'next'|'all'|'copy'|'save'|'start'|'pairs'|'pass'|'none'|'every'|'manage'} name @returns {HTMLButtonElement} */
  /**
   * @overload
   * @param {string} name @returns {HTMLElement} */
  /** @param {string} [name] */
  function find(name = '') {
    const node = root.querySelector('[data-order' + (name ? '-' + name : '') + ']');
    if (!(node instanceof HTMLElement)) throw Error('Missing order control: ' + name);
    return node;
  }
  const dialog = find();
  const form = find('form');
  const game = find('game');
  const list = find('list');
  const limit = find('limit');
  const skip = find('skip');
  const canvas = find('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;
  const ctx = context;
  const next = find('next');
  const all = find('all');
  const copy = find('copy');
  const save = find('save');
  const results = find('results');
  const groups = find('groups');
  const names = find('names');
  const defaultSummary = find('summary').textContent;
  let teamMode = false;
  /** @type {Draw | undefined} */
  let state;
  let slots = false;
  /** @type {number | undefined} */
  let frame;
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) state = restoreOrder(JSON.parse(saved)) ?? undefined;
  } catch {}
  function summary() {
    if (state)
      find('summary').textContent =
        (state.limit === state.picks.length ? 'Results' : 'Resume') +
        ' · ' +
        state.picks.length +
        ' of ' +
        state.limit;
  }
  summary();

  function validate() {
    const { entries: listed, error } = readNames(list.value);
    const fresh = listed && !teamMode ? withoutPreviousPicks(listed, state ?? null) : listed ?? [];
    const matches = listed ? listed.length - fresh.length : 0;
    const skipping = matches > 0 && skip.getAttribute('aria-pressed') === 'true';
    const available = skipping ? fresh : listed;
    const entries = available && available.length >= 2 ? available : undefined;
    const n = entries?.length ?? 0;
    skip.hidden = !matches;
    find('count').textContent = listed ? listed.length + ' choices' : '';
    find('skipping').textContent = !matches
      ? ''
      : skipping
        ? matches + ' skipped · ' + fresh.length + ' left for this draw.'
        : matches + (matches === 1 ? ' choice was' : ' choices were') + ' picked in the previous draw.';
    find('error').textContent = skipping && !n
      ? 'Add more choices or turn off Skip previous picks. You need at least two.'
      : list.value.trim() ? (error ?? '') : '';
    find('pass').hidden = teamMode;
    find('pass').disabled = !n;
    find('size').hidden = teamMode;
    find('teams').hidden = !teamMode;
    find('single').setAttribute('aria-pressed', String(!teamMode));
    find('split').setAttribute('aria-pressed', String(teamMode));
    find('pairs').disabled = n < 4;
    const teams = teamMode && readNames(names.value).entries;
    let teamError = '';
    if (n && teamMode) {
      if (!teams) teamError = 'Give each team a different name, one per line. Use at least two teams.';
      else if (teams.length > n) teamError = 'You need at least one person per team.';
      if (teamError) find('error').textContent = teamError;
    }
    const sizes = find('sizes');
    sizes.textContent = '';
    if (teams && n && !teamError) {
      const min = Math.floor(n / teams.length);
      sizes.textContent =
        teams.length + ' teams · ' + min + (n % teams.length ? ' or ' + (min + 1) : '') + ' per team';
    }
    find('start').disabled = limit.disabled = !n || !!teamError;
    const before = limit.value;
    limit.replaceChildren(new Option('Everyone', 'all'));
    for (let i = 1; i < n; i++) limit.add(new Option(String(i), String(i)));
    if (Number(before) < n && before) limit.value = before;
    return teamError ? undefined : entries;
  }
  skip.onclick = () => {
    skip.setAttribute('aria-pressed', String(skip.getAttribute('aria-pressed') !== 'true'));
    validate();
  };
  find('single').onclick = () => {
    teamMode = false;
    validate();
  };
  find('split').onclick = () => {
    skip.setAttribute('aria-pressed', 'false');
    teamMode = true;
    validate();
  };
  names.oninput = validate;
  find('pairs').onclick = () => {
    const n = readNames(list.value).entries?.length ?? 0;
    if (n < 4) return;
    names.value = Array.from({ length: Math.floor(n / 2) }, (_, i) => 'Team ' + (i + 1)).join('\n');
    validate();
  };
  /** @param {string[]} entries */
  function edit(entries) {
    skip.setAttribute('aria-pressed', 'false');
    teamMode = Boolean(state?.teams);
    names.value = (state?.teams ?? ['Team 1', 'Team 2']).join('\n');
    list.value = entries.join('\n');
    game.hidden = true;
    form.hidden = false;
    find('back').hidden = find('forget').hidden = !state;
    find('start').textContent = state ? 'Replace previous draw' : 'Start draw';
    validate();
    limit.value = state && state.limit < entries.length ? String(state.limit) : 'all';
    dialog.scrollTop = 0;
  }
  list.oninput = validate;
  find('clear').onclick = () => {
    list.value = '';
    validate();
    list.focus();
  };
  find('current').onclick = () => {
    list.value = current().join('\n');
    validate();
  };
  find('edit').onclick = () => {
    if (!state) return;
    edit(state.entries);
    list.focus();
  };
  find('forget').onclick = () => {
    if (!confirm('Delete the previous draw from this tab?')) return;
    try {
      sessionStorage.removeItem(key);
    } catch {
      find('error').textContent = 'Couldn’t remove the saved draw.';
      return;
    }
    state = undefined;
    find('summary').textContent = defaultSummary;
    groups.replaceChildren();
    results.replaceChildren();
    find('pool').replaceChildren();
    find('fallback').value = '';
    find('result').textContent = '';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    edit([]);
  };
  find('close').onclick = () => dialog.close();
  find('open').disabled = false;
  find('open').onclick = () => {
    slots = root.dataset.display === 'slots';
    dialog.showModal();
    if (state) resume();
    else edit(current());
  };
  dialog.onclose = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
  };
  function persist() {
    try {
      sessionStorage.setItem(key, JSON.stringify(state));
    } catch {
      try {
        sessionStorage.removeItem(key);
      } catch {}
      find('storage').textContent = find('notice').textContent =
        'Keep this page open. This browser couldn’t save the draw.';
    }
    summary();
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    const entries = validate();
    if (!entries) return;
    state = { entries, limit: limit.value === 'all' ? entries.length : Number(limit.value), picks: [] };
    if (teamMode) {
      state.teams = readNames(names.value).entries;
      state.limit = entries.length;
    }
    resume();
    persist();
  };
  find('back').onclick = resume;

  /** @param {string[]} labels @param {number} target */
  function paint(labels, target, progress = 1) {
    const winner = progress === 1 ? target : -1;
    if (slots)
      paintSlots(ctx, labels, { winner, motion: progress < 1 ? { from: -1, target, progress } : undefined });
    else {
      const stop = target < 0 ? 0 : winnerAngle(target, labels.length);
      paintSpinWheel(ctx, labels, progress === 1 ? stop : spinAngleAt(0, spinDistance(0, stop), progress), {
        winner,
      });
    }
  }
  function render() {
    if (!state) return;
    const { entries, picks, limit } = state;
    const done = picks.length === limit;
    const last = picks.at(-1) ?? -1;
    const pool = remaining(state);
    const visible =
      picks.length && pool.length
        ? remaining({ ...state, picks: picks.slice(0, -1) })
        : entries.map((_, i) => i);
    paint(
      visible.map((i) => entries[i]),
      visible.indexOf(last),
    );
    find('view').textContent = slots ? 'Show wheel' : 'Show slots';
    find('progress').textContent = picks.length + ' of ' + limit + (done ? ' · Done' : '');
    find('meter').max = limit;
    find('meter').value = picks.length;
    find('result').textContent = picks.length
      ? picks.length + '. ' + entries[last]
      : entries.length + ' choices';
    find('hint').hidden = Boolean(picks.length);
    results.hidden = Boolean(state.teams);
    groups.hidden = !state.teams;
    find('heading').textContent = state.teams ? 'Teams' : 'Draw order';
    groups.replaceChildren();
    if (state.teams) {
      const active = (picks.length - 1) % state.teams.length;
      find('result').textContent = picks.length
        ? entries[last] + ' → ' + state.teams[active]
        : 'First up · ' + state.teams[0];
      const colours = ['#63fff1', '#ffe864', '#ff9ed6', '#ccff6b', '#c4b1ff'];
      for (const [i, team] of splitTeams({entries, picks, teams: state.teams}).entries()) {
        const block = document.createElement('div');
        block.style.setProperty('--team', colours[i % colours.length]);
        const title = document.createElement('strong');
        title.textContent = team.name + ' · ' + team.members.length;
        const members = document.createElement('ul');
        members.append(...team.members.map(item));
        block.append(title, members);
        groups.append(block);
      }
      if (active >= 0) {
        const block = groups.children[active];
        groups.scrollTop =
          block.getBoundingClientRect().bottom -
          groups.getBoundingClientRect().top +
          groups.scrollTop -
          groups.clientHeight;
      }
    }
    results.replaceChildren(...(state.teams ? [] : picks.map((i) => item(entries[i]))));
    results.scrollTop = results.scrollHeight;
    find('pool').replaceChildren(...pool.map((i) => item(entries[i])));
    find('left').textContent = pool.length + (done ? ' left out' : ' remaining');
    const remainingList = find('left').parentElement;
    if (remainingList) remainingList.hidden = !pool.length;
    next.hidden = done;
    all.hidden = limit - picks.length < 2;
    all.textContent = picks.length ? 'Finish draw' : 'Draw all';
    copy.disabled = save.disabled = !picks.length;
    find('fallback').hidden = true;
    find('notice').textContent = '';
    game.removeAttribute('aria-busy');
    find('manage').disabled = false;
  }
  function resume() {
    form.hidden = true;
    game.hidden = false;
    render();
    dialog.scrollTop = 0;
    (next.hidden ? copy : next).focus({ preventScroll: true });
  }
  find('view').onclick = () => {
    if (frame) return;
    slots = !slots;
    render();
  };
  /** @param {Draw} draw */
  function replaceDraw(draw) {
    state = draw;
    resume();
    persist();
  }
  mountOrderFiles(find, () => state, replaceDraw);
  mountParty(find, validate, () => Boolean(state), replaceDraw);
  /** @param {boolean} batch */
  function draw(batch) {
    if (!state || frame || state.picks.length === state.limit) return;
    arm();
    const pool = remaining(state);
    const { entries } = state;
    const labels = pool.map((i) => entries[i]);
    state = drawOrder(state, batch ? state.limit : 1);
    // Closing mid-spin must never give a second roll for the same place.
    persist();
    const target = pool.indexOf(state.picks.at(-1) ?? -1);
    const start = performance.now();
    let previous = -120;
    /** @param {number} now */
    function move(now) {
      const elapsed = Math.max(now - start, 0);
      const progress = reduced.matches || pool.length === 1 || batch ? 1 : Math.min(1, elapsed / 1150);
      if (progress < 1) {
        if (elapsed - previous > 65 + 130 * progress) {
          tick(0.65);
          previous = elapsed;
        }
        paint(labels, target, progress);
        frame = requestAnimationFrame(move);
      } else {
        frame = undefined;
        render();
        chime();
        if (next.hidden) copy.focus({ preventScroll: true });
      }
    }
    find('result').textContent = 'Drawing…';
    game.setAttribute('aria-busy', 'true');
    find('manage').disabled = true;
    frame = requestAnimationFrame(move);
  }
  next.onclick = () => draw(false);
  all.onclick = () => draw(true);
  game.addEventListener(
    'click',
    (e) => {
      if (frame && e.target instanceof Element && e.target.closest('button')) e.stopPropagation();
    },
    true,
  );
  copy.onclick = async () => {
    const draw = state;
    if (!draw) return;
    const text = orderText(draw);
    const stillOpen = () => state === draw && dialog.open && !game.hidden;
    try {
      await navigator.clipboard.writeText(text);
      if (stillOpen()) find('notice').textContent = draw.teams ? 'Copied teams.' : 'Copied draw order.';
    } catch {
      if (!stillOpen()) return;
      const area = find('fallback');
      area.hidden = false;
      area.value = text;
      area.select();
    }
  };
  save.onclick = () => {
    if (!state) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([orderText(state)], { type: 'text/plain;charset=utf-8' }));
    link.download = state.teams ? 'spin-teams.txt' : 'spin-order.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
}
