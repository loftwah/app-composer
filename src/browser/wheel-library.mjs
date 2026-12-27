import { packArtwork } from '../lib/spin-dining.mjs';
import { validateSpinConfig, spinChoiceLimit } from '../lib/spin-protocol.mjs';
import { spinTemplate } from '../lib/spin-display.mjs';
import { findWheels, matchingQuestion, spinPresetGroups } from '../lib/spin-presets.mjs';
export function mountLibrary(root) {
  // Native lazy loading eagerly fetches the entire horizontal rail below the wheel.
  const covers = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.src = target.dataset.cover;
      covers.unobserve(target);
    }
  }, { rootMargin: '120px' });
  for (const cover of root.querySelectorAll('[data-cover]')) covers.observe(cover);
  const dialog = root.querySelector('[data-library]');
  const setup = root.querySelector('[data-setup]');
  const trigger = root.querySelector('[data-browse-wheels]');
  const search = dialog.querySelector('input');
  const category = dialog.querySelector('select');
  const results = dialog.querySelector('section');
  const panel = dialog.querySelector('[data-mix-panel]');
  const mode = dialog.querySelector('[data-mix]');
  const question = panel.querySelector('input');
  const picks = panel.querySelector('[data-mix-picks]');
  const use = panel.querySelector('[data-mix-use]');
  const reset = panel.querySelector('[data-mix-reset]');
  const selection = new Map();
  const visibleChoices = new Map();
  const key = (value) => value.normalize('NFC').toLowerCase();
  const config = () =>
    validateSpinConfig({
      question: question.value.trim() || question.placeholder,
      entries: [...selection.values()],
      bestOf: Number(root.querySelector('[name="bestOf"]').value),
    });
  function updateControls() {
    use.disabled = !config();
    reset.disabled = !selection.size && !question.value;
  }
  function showChoice(button, chosen) {
    button.setAttribute('aria-pressed', String(chosen));
    button.textContent = (chosen ? '✓ ' : '') + button.dataset.choice;
    button.disabled = !chosen && selection.size >= spinChoiceLimit;
  }
  function toggleChoice(id, label) {
    const wasFull = selection.size >= spinChoiceLimit;
    if (selection.has(id)) selection.delete(id);
    else if (!wasFull) selection.set(id, label);
    else return;

    // Different packs can offer the same choice, including case variants.
    for (const button of visibleChoices.get(id) ?? []) showChoice(button, selection.has(id));
    const full = selection.size >= spinChoiceLimit;
    if (wasFull !== full) {
      for (const [other, buttons] of visibleChoices) {
        if (other === id || selection.has(other)) continue;
        for (const button of buttons) button.disabled = full;
      }
    }
    updatePicks();
  }
  function updatePicks() {
    const count = selection.size;
    use.textContent = count < 2 ? 'Pick at least two' : 'Use ' + count + ' choices';
    updateControls();
    picks.replaceChildren(
      ...Array.from(selection, ([id, label], i) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = label + ' ×';
        chip.setAttribute('aria-label', 'Remove ' + label);
        chip.onclick = () => {
          toggleChoice(id, label);
          (picks.children[Math.min(i, selection.size - 1)] ?? question).focus();
        };
        return chip;
      }),
    );
    if (!panel.hidden && results.childElementCount)
      dialog.querySelector('output').textContent =
        count === spinChoiceLimit
          ? spinChoiceLimit + ' choices. Remove one to add another.'
          : count + ' of ' + spinChoiceLimit + ' selected';
  }
  function groupFor(wheel) {
    const group = document.createElement('div');
    group.className = 'mix-group';
    const heading = document.createElement('strong');
    heading.textContent = wheel.label;
    group.append(heading);
    for (const label of wheel.entries) {
      const option = document.createElement('button');
      option.type = 'button';
      option.dataset.choice = label;
      const id = key(label);
      if (!visibleChoices.has(id)) visibleChoices.set(id, []);
      visibleChoices.get(id).push(option);
      showChoice(option, selection.has(id));
      option.onclick = () => {
        toggleChoice(id, label);
        picks.scrollLeft = picks.scrollWidth;
      };
      group.append(option);
    }
    return group;
  }
  mode.onclick = () => {
    panel.hidden = !panel.hidden;
    mode.setAttribute('aria-pressed', String(!panel.hidden));
    render();
  };
  reset.onclick = () => {
    selection.clear();
    question.value = '';
    render();
  };
  question.oninput = updateControls;
  use.onclick = () => applyWheel(config());
  function applyWheel(wheel) {
    if (!wheel) return;
    dialog.close();
    if (setup.hidden) {
      location.assign(spinTemplate(wheel, root.dataset.display === 'slots'));
    } else {
      trigger.dispatchEvent(new CustomEvent('wheelmix', { detail: wheel }));
      returnToGame();
    }
  }
  const mine = dialog.querySelector('[data-mine]');
  const empty = dialog.querySelector('[data-empty]');
  const surprise = dialog.querySelector('[data-surprise]');

  function returnToGame() {
    const spin = root.querySelector('[data-spin-now]');
    if (spin.hidden) return;
    spin.focus({ preventScroll: true });
    const stage = root.querySelector('[data-wheel-panel]');
    if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function choose(id, prompt) {
    dialog.close();
    root.dispatchEvent(new CustomEvent('wheelpreset', { detail: { id, question: prompt } }));
    returnToGame();
  }
  function card(wheel) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.id = wheel.id;
    const heading = document.createElement('strong');
    heading.textContent = wheel.label;
    const entries = document.createElement('span');
    const prompt = matchingQuestion(wheel, search.value);
    entries.textContent =
      prompt === wheel.question
        ? wheel.entries.slice(0, 6).join(' · ') + (wheel.entries.length > 6 ? ' …' : '')
        : prompt;
    const count = document.createElement('small');
    count.textContent = wheel.entries.length + ' choices' + (wheel.tags.length ? ' · #'+wheel.tags[0] : '');
    const query=search.value.replace(/#\w+/g,'').trim().toLowerCase();
    const hit=query && wheel.entries.find(item=>item.toLowerCase().includes(query));
    if(hit && !entries.textContent.includes(hit)) entries.textContent = [hit,...wheel.entries.filter(item=>item!==hit).slice(0,3)].join(' · ');
    const cover = new Image(420, 221);
    cover.loading = 'lazy';
    cover.alt = '';
    cover.src = packArtwork(wheel.id, true);
    button.append(cover, heading, count, entries);
    button.onclick = () => choose(wheel.id, prompt);
    return button;
  }
  function collection() {
    const items = [];
    for (const [field, label] of [
      ['saved-wheels', 'Saved'],
      ['favourites', 'Favourite'],
      ['recent-wheels', 'Recent'],
    ]) {
      const source = root.querySelector('[data-' + field + ']');
      for (const option of source.options) {
        if (!option.value || !key(option.text).includes(key(search.value.trim()))) continue;
        const button = document.createElement('button');
        button.type = 'button';
        const title = document.createElement('strong');
        title.textContent = option.text;
        const type = document.createElement('small');
        type.textContent = label;
        button.append(type, title);
        button.onclick = () => {
          dialog.close();
          source.value = option.value;
          source.dispatchEvent(new Event('change'));
          returnToGame();
        };
        items.push(button);
      }
    }
    return items;
  }
  function listEntries(value) {
    const delimiter = /[\r\n]/.test(value) ? /[\r\n]+/ : /,|\s+vs\.?\s+/i;
    return value
      .split(delimiter)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  function listOption(value) {
    const entries = listEntries(value);
    if (entries.length < 2) return;
    const wheel = validateSpinConfig({
      question: question.placeholder,
      entries,
      bestOf: Number(setup.elements.bestOf.value),
    });
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.list = '';
    button.disabled = !wheel;
    const heading = document.createElement('strong');
    heading.textContent = wheel
      ? 'Use these ' + entries.length + ' choices'
      : 'Use up to ' + spinChoiceLimit + ' different choices of 56 characters or fewer.';
    const preview = document.createElement('span');
    preview.textContent = entries.join(' · ');
    button.append(heading, preview);
    button.onclick = () => applyWheel(wheel);
    return button;
  }
  let pasted = '';
  search.onpaste = (event) => {
    const text = event.clipboardData?.getData('text/plain');
    if (!text || !panel.hidden || mine.getAttribute('aria-pressed') === 'true') return;
    if (!/[\r\n]/.test(text) && text.length <= search.maxLength) return;
    if (listEntries(text).length < 2) return;
    event.preventDefault();
    pasted = text;
    search.value = text.trim().replace(/[\r\n]+/g, ', ');
    render();
  };
  const tags = [...dialog.querySelectorAll('[data-filter-tag]')];
  for (const button of tags) button.onclick=()=>{
    const tag='#'+button.dataset.filterTag;
    const words=search.value.trim().split(/\s+/).filter(Boolean);
    search.value=(words.some(word=>word.toLowerCase()===tag) ? words.filter(word=>word.toLowerCase()!==tag) : [...words,tag]).join(' ');
    if(search.value)search.value+=' ';
    render();
  };
  // Only create cards near the viewport. Keep the entire match set for
  // Surprise me, including wheels below the current scroll position.
  let matches = [];
  let next = 0;
  function appendBatch() {
    if (next >= matches.length) return;
    const batch = matches.slice(next, next + 24);
    next += batch.length;
    results.append(...batch.map(panel.hidden ? card : groupFor));
  }
  results.addEventListener('scroll', () => {
    if (results.scrollHeight - results.scrollTop - results.clientHeight < 600) appendBatch();
  });
  results.addEventListener('focusin', event => {
    if (results.lastElementChild?.contains(event.target)) appendBatch();
  });
  function render() {
    const personal = mine.getAttribute('aria-pressed') === 'true';
    category.disabled = mode.disabled = personal;
    mine.disabled = !panel.hidden;
    matches = personal ? [] : findWheels(search.value, category.value);
    next = 0;
    const buttons = personal ? collection() : [];
    const list = !personal && panel.hidden && listOption(pasted || search.value);
    if (list) buttons.unshift(list);
    const filters=search.value.toLowerCase().split(/\s+/);
    for(const tag of tags)tag.setAttribute('aria-pressed',String(filters.includes('#'+tag.dataset.filterTag)));
    dialog.querySelector('.search-tags').hidden=personal || Boolean(list) || !panel.hidden;
    const count = buttons.length + matches.length;
    dialog.querySelector('output').textContent = count + (count === 1 ? ' result' : ' results');
    empty.hidden = count > 0;
    empty.querySelector('strong').textContent =
      personal && !search.value
        ? 'Saved wheels, favourites and recent picks will appear here.'
        : 'No matches yet';
    surprise.disabled = !count || !panel.hidden || Boolean(list);
    visibleChoices.clear();
    results.replaceChildren(...buttons);
    appendBatch();
    if (!panel.hidden) updatePicks();
    results.scrollTop = 0;
  }
  search.onkeydown = (event) => {
    if (event.isComposing) return;
    if (event.key === 'ArrowDown') results.querySelector('button')?.focus();
    if (event.key === 'Enter' && panel.hidden && results.childElementCount === 1) {
      event.preventDefault();
      results.firstElementChild.click();
    }
  };
  search.oninput = () => {
    pasted = '';
    render();
  };
  category.onchange = render;
  mine.onclick = () => {
    mine.setAttribute('aria-pressed', String(mine.getAttribute('aria-pressed') !== 'true'));
    pasted = category.value = search.value = '';
    render();
  };
  dialog.querySelector('[data-library-clear]').onclick = () => {
    pasted = category.value = search.value = '';
    mine.setAttribute('aria-pressed', 'false');
    render();
    search.focus();
  };
  function open(group = '') {
    dialog.querySelector('.search-tags').scrollLeft=0;
    category.value = group;
    pasted = search.value = '';
    panel.hidden = true;
    mode.setAttribute('aria-pressed', 'false');
    mine.hidden = setup.hidden;
    mine.setAttribute('aria-pressed', 'false');
    render();
    dialog.showModal();
    if (matchMedia('(pointer:fine)').matches) search.focus();
    else dialog.querySelector('form button').focus();
  }
  trigger.onclick = root.querySelector('[data-all-packs]').onclick = () => open();
  root.querySelector('[data-travel]').onclick = () => open('Travel');
  dialog.querySelector('[data-explore-local]').onclick = () => {
    dialog.close();
    root.querySelector('[data-local-open]').click();
  };
  for (const create of dialog.querySelectorAll('[data-create]'))
    create.onclick = () => {
      dialog.close();
      root.querySelector('[data-new-wheel]').click();
      if (
        !setup.hidden &&
        search.value.trim() &&
        search.value.length <= 100 &&
        listEntries(search.value).length < 2
      ) {
        const input = setup.elements.question;
        input.value = search.value.replace(/#\w+/g,'').trim() || 'What should we pick?';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.select();
      }
    };
  const random = (items) => items[Math.floor(Math.random() * items.length)];
  surprise.onclick = () => {
    if (!matches.length) return random([...results.children])?.click();
    const eligible = matches.filter(wheel => wheel.id !== 'summer-beer' || matches.length === 1);
    const id = current();
    const pool = eligible.filter(wheel => wheel.id !== id);
    const wheel = random(pool.length ? pool : eligible);
    choose(wheel.id, matchingQuestion(wheel, search.value));
  };
  const current = () =>
    root.querySelector('[data-pack-link][data-current]')?.dataset.packLink ??
    new URL(location.href).searchParams.get('preset');
  root.querySelector('[data-random-wheel]').onclick = () => {
    const id = current();
    const wheels = findWheels().filter((w) => w.id !== id && w.id !== 'summer-beer');
    // Sample a category first so a long list of suburbs doesn't dominate.
    const group = random([...new Set(wheels.map((w) => w.group))]);
    choose(random(wheels.filter((w) => w.group === group)).id);
  };
  for (const tab of root.querySelectorAll('[data-shelf]'))
    tab.onclick = () => {
      for (const button of root.querySelectorAll('[data-shelf]'))
        button.setAttribute('aria-pressed', String(button === tab));
      for (const row of root.querySelectorAll('[data-shelf-row]'))
        row.hidden = row.dataset.shelfRow !== tab.dataset.shelf;
    };
  for (const link of root.querySelectorAll('[data-pack-link]'))
    link.onclick = (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || setup.hidden) return;
      event.preventDefault();
      choose(link.dataset.packLink);
    };
  const url = new URL(location.href);
  const requested = url.searchParams.get('explore');
  const group = spinPresetGroups.find(item => item.id === requested);
  if ((requested === '1' || group) && !setup.hidden) {
    url.searchParams.delete('explore');
    history.replaceState(history.state, '', url);
    queueMicrotask(() => open(group?.label));
  }
}
