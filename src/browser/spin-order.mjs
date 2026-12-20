import { drawOrder, orderText, readNames, remaining, restoreOrder } from '../lib/spin-order.mjs';
import { paintSpinWheel, spinAngleAt, spinDistance, winnerAngle } from './spin-wheel.mjs';
import { paintSlots } from './spin-slots.mjs';

const key = 'spin-order-v1';
function item(text) {
  const li = document.createElement('li');
  li.textContent = text;
  return li;
}

export function mountOrder(root, current, reduced, arm, tick, chime) {
  const find = (name) => root.querySelector('[data-order' + (name ? '-' + name : '') + ']');
  const dialog = find();
  const form = find('form');
  const game = find('game');
  const list = find('list');
  const limit = find('limit');
  const canvas = find('canvas');
  const ctx = canvas.getContext('2d');
  const next = find('next');
  const all = find('all');
  const copy = find('copy');
  const save = find('save');
  const results = find('results');
  let state, slots, frame;
  try {
    state = restoreOrder(JSON.parse(sessionStorage.getItem(key)));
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
    const { entries, error } = readNames(list.value);
    const n = entries?.length ?? 0;
    find('count').textContent = n ? n + ' choices' : '';
    find('error').textContent = list.value.trim() ? (error ?? '') : '';
    find('start').disabled = limit.disabled = !n;
    const before = limit.value;
    limit.replaceChildren(new Option('Everyone', 'all'));
    for (let i = 1; i < n; i++) limit.add(new Option(String(i), String(i)));
    if (Number(before) < n && before) limit.value = before;
    return entries;
  }
  function edit(entries) {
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
  find('current').onclick = () => edit(current());
  find('edit').onclick = () => {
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
    find('summary').textContent = 'Pick a shortlist or set the turn order';
    results.replaceChildren();
    find('pool').replaceChildren();
    find('fallback').value = '';
    find('result').textContent = '';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    edit([]);
  };
  find('close').onclick = () => dialog.close();
  find('open').onclick = () => {
    slots = root.dataset.display === 'slots';
    dialog.showModal();
    if (state) resume();
    else edit(current());
  };
  dialog.onclose = () => {
    cancelAnimationFrame(frame);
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
    resume();
    persist();
  };
  find('back').onclick = resume;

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
    const { entries, picks, limit } = state;
    const done = picks.length === limit;
    const last = picks.at(-1);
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
    results.replaceChildren(...picks.map((i) => item(entries[i])));
    results.scrollTop = results.scrollHeight;
    find('pool').replaceChildren(...pool.map((i) => item(entries[i])));
    find('left').textContent = pool.length + (done ? ' left out' : ' remaining');
    find('left').parentElement.hidden = !pool.length;
    next.hidden = done;
    all.hidden = limit - picks.length < 2;
    all.textContent = picks.length ? 'Finish draw' : 'Draw all';
    copy.disabled = save.disabled = !picks.length;
    find('fallback').hidden = true;
    find('notice').textContent = '';
    game.removeAttribute('aria-busy');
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
  function draw(batch) {
    if (frame || state.picks.length === state.limit) return;
    arm();
    const pool = remaining(state);
    const labels = pool.map((i) => state.entries[i]);
    state = drawOrder(state, batch ? state.limit : 1);
    // Closing mid-spin must never give a second roll for the same place.
    persist();
    const target = pool.indexOf(state.picks.at(-1));
    const start = performance.now();
    let previous = -120;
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
    frame = requestAnimationFrame(move);
  }
  next.onclick = () => draw(false);
  all.onclick = () => draw(true);
  game.addEventListener(
    'click',
    (e) => {
      if (frame && e.target.closest('button')) e.stopPropagation();
    },
    true,
  );
  copy.onclick = async () => {
    const text = orderText(state);
    try {
      await navigator.clipboard.writeText(text);
      find('notice').textContent = 'Copied draw order.';
    } catch {
      const area = find('fallback');
      area.hidden = false;
      area.value = text;
      area.select();
    }
  };
  save.onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([orderText(state)], { type: 'text/plain;charset=utf-8' }));
    link.download = 'spin-order.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
}
