import { readPack, lookupPack, variantFor } from '../lib/spin-pack-links.mjs';
import { spinChoiceLimit, validateSpinConfig } from '../lib/spin-protocol.mjs';
import { recommendTakeaway } from '../lib/spin-tastes.mjs';
import { spinDefaultPreset, spinPresetById, spinPresetGroups } from '../lib/spin-presets.mjs';

const storageKey = 'composer-spin-wheels-v1';
const foodPresets = new Set(spinPresetGroups.find(group => group.id === 'food').presets.map(preset => preset.id));

const emptyPreferences = () => ({ draft: null, wheels: [], favourites: [], recent: [], suburb: '' });

function loadPreferences() {
  const raw = localStorage.getItem(storageKey);
  if (raw === null) return emptyPreferences();
  const saved = JSON.parse(raw);
  if (!Array.isArray(saved?.wheels) || !Array.isArray(saved.favourites) || !Array.isArray(saved.recent)) {
    throw new Error('Unreadable wheel collection');
  }
  return saved;
}

function readPreferences() {
  try { return loadPreferences(); } catch { return emptyPreferences(); }
}

function wheelCollection(change) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(storageKey, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('collection');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('collection', change ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('collection');
      const read = store.get('wheels');
      let result;
      read.onsuccess = () => {
        try {
          const wheels = read.result ?? loadPreferences().wheels;
          const error = change?.(wheels);
          if (change && !error) store.put(wheels, 'wheels');
          result = { wheels, error };
        } catch {
          transaction.abort();
        }
      };
      transaction.onabort = () => reject(transaction.error);
      transaction.oncomplete = () => resolve(result);
      db.close();
    };
  });
}

const fromPreset = id => ({
  preset: id,
  question: spinPresetById[id].question,
  bestOf: 1,
  choices: spinPresetById[id].entries.map(label => ({ label, enabled: true })),
});

export function nearbySearch(winner) {
  const suburb = readPreferences().suburb;
  const query = [winner, suburb || 'near me'].join(' ');
  return 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query });
}

export function mountSpinEditor(form, spinButton, onPreview) {
  const find = key => form.querySelector('[data-' + key + ']');
  const { question, bestOf, suburb, paste, entry } = form.elements;
  const prefs = readPreferences();
  const tastes = Array.isArray(prefs.tastes) ? prefs.tastes : [];
  const pickedTastes = new Set(tastes);
  const tasteButtons = [...form.querySelectorAll('[data-taste]')];
  const tasteSuggestions = find('taste-suggestions');
  const tasteAddAll = find('taste-add-all');
  const normalized = label => label.trim().normalize('NFC').toLocaleLowerCase('en-AU');
  const requestedPreset = new URLSearchParams(location.search).get('preset');
  let draft = fromPreset(Object.hasOwn(spinPresetById, requestedPreset) ? requestedPreset : spinDefaultPreset);
  if (prefs.draft?.preset === spinDefaultPreset && prefs.draft.question === 'Which fast food should we get?') {
    prefs.draft.question = spinPresetById[spinDefaultPreset].question;
  }
  let usingDraft = false;
  const template = new URLSearchParams(location.hash.slice(1)).get('wheel');
  let brokenLink = template !== null;
  if (brokenLink) {
    draft = fromPreset('custom');
    try {
      const config = validateSpinConfig(JSON.parse(template));
      if (config) {
        brokenLink = false;
        draft = {
          preset: 'custom', question: config.question, bestOf: config.bestOf,
          choices: config.entries.map(label => ({ label, enabled: true })),
        };
      }
    } catch {}
  }
  if(template === null && (lookupPack(requestedPreset) || new URLSearchParams(location.hash.slice(1)).has('mix'))){
    const config=readPack(new URL(location.href));
    if(config) draft={...draft,question:config.question,bestOf:config.bestOf,choices:config.entries.map(label=>({label,enabled:true}))};
    else { brokenLink=true; draft=fromPreset('custom'); }
  }
  const list = find('choices-list');
  const search = find('choice-search');
  const message = find('editor-message');
  const resume = find('resume-draft');
  const play = form.closest('.play');
  const presets = play.querySelector('[data-spin-presets]');
  const undo = play.querySelector('[data-undo-wheel]');
  let beforeQuickEdit;
  let previousChoices;
  const restore = find('undo-roster');
  const matching = () => {
    const term = normalized(search.value);
    return draft.choices.filter(row => normalized(row.label).includes(term));
  };
  function changeChoices(change, focus) {
    const previous = structuredClone(draft.choices);
    change();
    renderRows(focus);
    update();
    previousChoices = previous;
    restore.disabled = false;
  }
  restore.onclick = () => {
    if (!previousChoices) return;
    draft.choices = previousChoices;
    renderRows();
    update();
    message.textContent = 'Choices restored.';
    (search.closest('label').hidden ? question : search).focus();
  };

  const fastFood = presets.querySelector('[data-quick-chains]');
  const quickPresets = [...presets.querySelectorAll('[data-quick-preset]')];

  const active = () => draft.choices.filter(item => item.enabled && item.label.trim()).map(item => item.label.trim());
  function leaveTemplate() {
    brokenLink = false;
    if (location.hash && /(?:wheel|mix)=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  }

  const persist = (remember = false) => {
    draft.question = question.value;
    draft.bestOf = bestOf.value;
    if (remember === true) {
      prefs.draft = structuredClone(draft);
      usingDraft = true;
      leaveTemplate();
    }
    resume.hidden = usingDraft || !prefs.draft || JSON.stringify(prefs.draft) === JSON.stringify(draft);
    if (remember === true) storeField('draft', prefs.draft);
  };

  const storeField = (field, value) => {
    try {
      const latest = loadPreferences();
      latest[field] = value;
      localStorage.setItem(storageKey, JSON.stringify(latest));
    } catch {
      message.textContent = 'Changes only apply in this tab. Check your browser storage and try again.';
    }
  };

  function discardUndo() {
    previousChoices = undefined;
    restore.disabled = true;
    if (beforeQuickEdit?.paste && !paste.value) find('paste-summary').textContent = '';
    beforeQuickEdit = undefined;
    undo.hidden = true;
    find('undo-paste').hidden = true;
  }

  function update(remember = true, { questionOnly = false } = {}) {
    if (remember !== false) discardUndo();
    const entries = active();
    if (paste.value) previewPaste();
    const count = entries.length;

    find('choice-search').closest('label').hidden=draft.choices.length<=6 && !search.value;
    list.dataset.numbered = String(count > 12);
    const distinct = new Set(entries.map(entry => entry.normalize('NFC').toLocaleLowerCase('en-AU'))).size === count;
    const odds = count < 2 ? 'Enable at least two choices.' :
      `${new Intl.NumberFormat('en-AU', { style: 'percent', maximumFractionDigits: 2 }).format(1 / count)} each`;
    find('choice-odds').textContent = distinct ? odds : 'Use different names for each choice.';
    const valid = validateSpinConfig({ question: question.value, entries, bestOf: Number(bestOf.value) });
    spinButton.disabled = !valid;
    persist(remember !== false);
    const foodIdeas = foodPresets.has(draft.preset) || draft.preset === 'custom';
    find('taste-cloud').hidden = !foodIdeas;
    find('food-ideas').hidden = !foodIdeas;
    find('area').hidden = !foodIdeas;
    const problem = brokenLink ? 'Edit wheel or pick a preset.' :
      !question.value.trim() ? 'Add a question.' :
      count < 2 ? 'Add at least two choices.' :
      !distinct ? 'Use different names.' :
      !valid ? 'Check the question and choices.' : '';
    if(!brokenLink && !form.hidden){
      const url=new URL(location.href);
      const variant=variantFor(draft.preset,draft.question);
      if(variant && lookupPack(draft.preset))url.searchParams.set('variant',variant);
      else url.searchParams.delete('variant');
      if (lookupPack(draft.preset) && (url.searchParams.has('preset') || draft.preset!==spinDefaultPreset || remember)) {
        url.searchParams.set('preset',draft.preset);
        if(Number(bestOf.value)!==1) url.searchParams.set('rounds',bestOf.value);
        else url.searchParams.delete('rounds');
      }else if(draft.preset==='custom'){
        url.searchParams.delete('preset');
        url.searchParams.delete('rounds');
      }
      if(url.href!==location.href) history.replaceState(null,'',url);
    }
    onPreview(entries, problem, brokenLink, draft.preset, questionOnly);
    renderTasteSuggestions();
  }

  function addSuggested(labels) {
    const rows = new Map(draft.choices.map(row => [normalized(row.label), row]));
    const additions = labels.filter(label => !rows.has(normalized(label)));
    if (draft.choices.length + additions.length > spinChoiceLimit) {
      find('taste-status').textContent = `This wheel is limited to ${spinChoiceLimit} choices. Add individual suggestions or remove a choice.`;
      return;
    }
    for (const label of labels) {
      const row = rows.get(normalized(label));
      if (row) row.enabled = true;
    }
    draft.choices.push(...additions.map(label => ({ label, enabled: true })));
    search.value = '';
    renderRows();
    update();
  }

  function renderTasteSuggestions() {
    for (const button of tasteButtons) button.setAttribute('aria-pressed', String(pickedTastes.has(button.dataset.taste)));
    const suggestions = recommendTakeaway([...pickedTastes]);
    const included = new Set(active().map(normalized));
    const available = suggestions.filter(idea => !included.has(normalized(idea.label)));
    find('taste-status').textContent = available.length
      ? `${available.length} ${available.length === 1 ? 'idea' : 'ideas'} to add`
      : suggestions.length ? 'These ideas are already on the wheel.' : '';
    tasteAddAll.hidden = available.length < 2;
    const focused = document.activeElement?.dataset.suggestion;
    tasteSuggestions.replaceChildren(...suggestions.map(idea => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.suggestion = idea.label;
      const onWheel = included.has(normalized(idea.label));
      button.disabled = onWheel;
      button.setAttribute('aria-label', onWheel ? idea.label + ' is on the wheel' : 'Add ' + idea.label);
      button.textContent = onWheel ? idea.label + ' added' : '+ ' + idea.label;
      button.addEventListener('click', () => addSuggested([idea.label]));
      return button;
    }));
    if (focused) {
      const next = [...tasteSuggestions.children].find(button => !button.disabled);
      (next ?? tasteButtons.find(button => pickedTastes.has(button.dataset.taste)))?.focus({preventScroll: true});
    }
  }

  for (const button of tasteButtons) button.addEventListener('click', () => {
    const key = button.dataset.taste;
    if (pickedTastes.has(key)) pickedTastes.delete(key);
    else pickedTastes.add(key);
    storeField('tastes', [...pickedTastes]);
    renderTasteSuggestions();
  });
  tasteAddAll.addEventListener('click', () => {
    addSuggested(recommendTakeaway([...pickedTastes]).map(idea => idea.label));
    if (tasteAddAll.hidden) tasteButtons.find(button => pickedTastes.has(button.dataset.taste))?.focus({preventScroll: true});
  });

  // The wheel numbers include enabled choices hidden by the current search.
  function renumberRows() {
    let rank = 0;
    let row = list.firstElementChild;
    draft.choices.forEach((choice, index) => {
      const included = choice.enabled && choice.label.trim();
      if (included) rank++;
      if (!row || Number(row.dataset.index) !== index) return;
      const order = row.querySelector('[aria-hidden=true]');
      const text = included ? String(rank) : '–';
      if (order.textContent !== text) order.textContent = text;
      row = row.nextElementSibling;
    });
  }

  let renderedMatches = [];
  function renderRows(focus, { searchOnly = false, movedFrom } = {}) {
    const term = normalized(search.value);
    const matches = matching();
    const count = find('filter-count');
    // Search and inclusion changes can reuse controls. Reorders need fresh indices and handlers.
    const sameRows = (searchOnly || focus?.control === 'include') && matches.length === renderedMatches.length &&
      matches.every((choice, i) => choice === renderedMatches[i]);
    find('sample').hidden = matches.filter(row => row.label.trim()).length <= 6;
    if (sameRows && focus) renumberRows();
    if (sameRows && count.hidden === !term) return;
    count.hidden = !term;
    count.textContent = matches.length
      ? `Showing ${matches.length} of ${draft.choices.length}. Select, deselect or pick six from these matches.`
      : 'No matches. Clear the search to see all choices.';
    for (const button of form.querySelectorAll('[data-enable]')) {
      button.disabled = !matches.length;
      button.lastChild.textContent = (button.dataset.enable === 'all' ? ' Select ' : ' Deselect ') + (term ? '' : 'all');
    }
    if (sameRows) return;
    renderedMatches = matches;
    // An adjacent swap changes only two handlers and ranks. Filtered rows can disappear.
    const swap = movedFrom !== undefined && !term && list.children.length === draft.choices.length;
    if (!swap) list.replaceChildren();
    let enabledIndex = 0;
    draft.choices.forEach((choice, index) => {
      if (choice.enabled && choice.label.trim()) enabledIndex++;
      if (swap && index !== movedFrom && index !== focus.index) return;
      if (term && !normalized(choice.label).includes(term)) return;
      const item = document.createElement('li');
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = choice.enabled;
      check.setAttribute('aria-label', 'Include ' + (choice.label || 'choice ' + (index + 1)));
      check.addEventListener('change', () => {
        choice.enabled = check.checked;
        item.dataset.enabled = String(choice.enabled);
        renderRows({ index, control: check.dataset.control });
        if (check.isConnected) check.focus();
        update();
      });
      check.dataset.control = 'include';
      const order = document.createElement('span');
      order.textContent = choice.enabled && choice.label.trim() ? String(enabledIndex) : '–';
      order.setAttribute('aria-hidden', 'true');
      const field = document.createElement('input');
      field.type = 'text';
      field.value = choice.label;
      field.maxLength = 56;
      field.dataset.control = 'label';
      field.setAttribute('aria-label', 'Edit choice ' + (index + 1));
      field.addEventListener('input', () => {
        choice.label = field.value;
        check.setAttribute('aria-label', 'Include ' + (field.value || 'choice ' + (index + 1)));
        update();
      });
      field.addEventListener('change', renumberRows);
      const step = (delta, text, hint) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.dataset.control = delta < 0 ? 'up' : 'down';
        button.setAttribute('aria-label', hint + ' choice ' + (index + 1));
        const target = index + delta;
        button.disabled = target < 0 || target >= draft.choices.length;
        button.addEventListener('click', () => {
          [draft.choices[index], draft.choices[target]] = [draft.choices[target], draft.choices[index]];
          renderRows({ index: target, control: button.dataset.control }, { movedFrom: index });
          update();
        });
        return button;
      };
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove choice ' + (index + 1));
      remove.addEventListener('click', () => {
        changeChoices(() => draft.choices.splice(index, 1),
          { index: Math.min(index, draft.choices.length - 2), control: 'label' });
      });
      label.append(check, order);
      item.dataset.index = String(index);
      item.dataset.enabled = String(choice.enabled);
      item.append(label, field, step(-1, '↑', 'Move up'), step(1, '↓', 'Move down'), remove);
      if (swap) list.children[index].replaceWith(item);
      else list.append(item);
    });
    if (focus) {
      const row = list.querySelector(`[data-index="${focus.index}"]`);
      const preferred = row?.querySelector(`[data-control="${focus.control}"]:not(:disabled)`);
      (preferred ?? row?.querySelector('[data-control=label]') ?? find('add-choice')).focus();
    }
  }

  function renderCollection() {
    const renderOptions = (target, items, placeholder) => {
      target.replaceChildren(new Option(placeholder, ''), ...items);
      target.disabled = items.length === 0;
      target.closest('label').hidden = target.disabled;
    };
    renderOptions(find('saved-wheels'), prefs.wheels.map(wheel => new Option(wheel.title, wheel.id)), 'Open a saved wheel');
    renderOptions(find('favourites'), prefs.favourites.map(id => new Option(spinPresetById[id].label, id)), 'Open a favourite');
    renderOptions(find('recent-wheels'), prefs.recent.map(id => new Option(spinPresetById[id].label, id)), 'Open a recent preset');
    fastFood.setAttribute('aria-pressed', String(draft.preset === spinDefaultPreset));
    for (const button of quickPresets) {
      button.setAttribute('aria-pressed', String(draft.preset === button.dataset.quickPreset));
    }
    find('remove-wheel').hidden = !draft.savedId || !prefs.wheels.some(wheel => wheel.id === draft.savedId);
    find('favourite').hidden = draft.preset === 'custom';
    find('reset').hidden = draft.preset === 'custom';
    const starred = prefs.favourites.includes(draft.preset);
    find('favourite').setAttribute('aria-pressed', String(starred));
    find('favourite').querySelector('span').textContent = starred ? 'Remove favourite' : 'Favourite preset';
  }

  function showDraft(next, resumed = false) {
    discardUndo();
    if (next !== draft || resumed) leaveTemplate();
    draft = next;
    usingDraft = resumed;
    question.value = draft.question || 'What should we pick?';
    bestOf.value = String(draft.bestOf);
    if (!bestOf.value) bestOf.value = '1';
    search.value = '';
    renderRows();
    renderCollection();
    update(false);
  }

  function pick(id, prompt) {
    if (form.hidden || form.inert || !Object.hasOwn(spinPresetById, id)) return;
    prefs.recent = [id, ...prefs.recent.filter(item => item !== id)].slice(0, 8);
    storeField('recent', prefs.recent);
    showDraft({ ...fromPreset(id), question:prompt??spinPresetById[id].question, bestOf: bestOf.value });
    message.textContent = spinPresetById[id].label + ' loaded.';
  }

  play.closest('[data-spin]').addEventListener('wheelpreset', ({ detail }) => pick(detail.id, detail.question));
  fastFood.addEventListener('click', () => pick(spinDefaultPreset));
  resume.addEventListener('click', () => {
    showDraft(structuredClone(prefs.draft), true);
    message.textContent = 'Draft restored.';
    question.focus({ preventScroll: true });
  });
  find('show-order').addEventListener('change', event => {
    list.dataset.reorder = String(event.target.checked);
  });
  function quickEdit(next, status, origin) {
    if (form.hidden || form.inert) return;
    const previous = { draft: structuredClone(draft), usingDraft, origin };
    showDraft(next);
    beforeQuickEdit = previous;
    undo.hidden = false;
    message.textContent = status;
  }

  play.closest('[data-spin]').querySelector('[data-browse-wheels]').addEventListener('wheelmix', event => {
    const wheel = validateSpinConfig(event.detail);
    if (!wheel) return;
    quickEdit({ preset: 'custom', question: wheel.question, bestOf: wheel.bestOf,
      choices: wheel.entries.map(label => ({ label, enabled: true })) }, 'Mixed wheel ready.', event.currentTarget);
    spinButton.focus();
  });
  play.querySelector('[data-new-wheel]').addEventListener('click', event => {
    quickEdit(fromPreset('custom'), '', event.currentTarget);
  });
  play.querySelector('[data-clear-wheel]').addEventListener('click', event => {
    quickEdit({ ...fromPreset('custom'), question: question.value, bestOf: bestOf.value }, 'Choices cleared.', event.currentTarget);
  });
  play.querySelector('[data-reset-wheel]').addEventListener('click', event => {
    quickEdit(fromPreset(spinDefaultPreset), 'Fast food wheel restored.', event.currentTarget);
  });
  undo.addEventListener('click', () => {
    if (!beforeQuickEdit) return;
    const previous = beforeQuickEdit;
    if (previous.paste) {
      // Undo only our paste. Another tab may already have saved a newer draft.
      const latest = readPreferences().draft;
      prefs.draft = JSON.stringify(latest) === JSON.stringify(previous.imported)
        ? previous.priorDraft : latest;
      if (prefs.draft !== latest) storeField('draft', prefs.draft);
    }
    showDraft(previous.draft, previous.usingDraft);
    if (previous.paste) {
      if (!paste.value) paste.value = previous.paste;
      previewPaste();
    }
    previous.origin.focus({ preventScroll: true });
    message.textContent = 'Wheel restored.';
  });
  for (const button of quickPresets) button.addEventListener('click', () => pick(button.dataset.quickPreset));
  find('reset').addEventListener('click', () => pick(draft.preset));
  find('favourites').addEventListener('change', event => pick(event.target.value));
  find('recent-wheels').addEventListener('change', event => pick(event.target.value));
  find('favourite').addEventListener('click', () => {
    const id = draft.preset;
    prefs.favourites = prefs.favourites.includes(id) ?
      prefs.favourites.filter(item => item !== id) : [...prefs.favourites, id];
    renderCollection();
    storeField('favourites', prefs.favourites);
  });
  find('saved-wheels').addEventListener('change', event => {
    const wheel = prefs.wheels.find(item => item.id === event.target.value);
    if (wheel) showDraft(structuredClone(wheel.draft));
  });

  function refreshWheels(wheels) {
    prefs.wheels = wheels;
    renderCollection();
  }

  async function readWheels() {
    try {
      const { wheels } = await wheelCollection();
      refreshWheels(wheels);
    } catch {
      message.textContent = 'Couldn’t open saved wheels. Check your browser storage and try again.';
    }
  }

  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(storageKey) : null;
  channel?.addEventListener('message', readWheels);
  window.addEventListener('pageshow', event => {
    if (event.persisted) void readWheels();
  });
  find('saved-wheels').closest('details').addEventListener('toggle', event => {
    if (event.currentTarget.open) void readWheels();
  });

  const wheelActions = ['save', 'duplicate', 'remove'].map(action => {
    const button = find(action + '-wheel');
    button.addEventListener('click', () => void changeWheel(action));
    return button;
  });

  async function changeWheel(action) {
    const remove = action === 'remove';
    const duplicate = action === 'duplicate';
    const title = question.value.trim();
    if (remove && !draft.savedId) {
      message.textContent = 'Open a saved wheel to remove that copy.';
      return;
    }
    if (!remove && (!title || active().length < 2)) {
      message.textContent = 'Give the wheel a question and two choices before saving it.';
      return;
    }
    for (const button of wheelActions) button.disabled = true;
    message.textContent = '';
    const original = draft;
    const next = structuredClone(draft);
    const remember = usingDraft;
    try {
      const { wheels, error } = await wheelCollection(wheels => {
        const index = wheels.findIndex(wheel => wheel.id === next.savedId);
        if (!duplicate && next.savedId && (index < 0 || wheels[index].draft.revision !== next.revision)) {
          return 'This wheel changed or was removed in another tab. Reopen it or save a copy.';
        }
        if (remove) {
          wheels.splice(index, 1);
          delete next.savedId;
          delete next.revision;
        } else {
          const create = duplicate || !next.savedId;
          if (create && wheels.length >= 24) {
            return 'You have 24 saved wheels. Open one and remove it to save another.';
          }
          if (create) next.savedId = crypto.randomUUID();
          next.revision = crypto.randomUUID();
          const wheel = { id: next.savedId, title: duplicate ? title + ' (copy)' : title, draft: next };
          if (create) wheels.unshift(wheel);
          else wheels[index] = wheel;
        }
      });
      refreshWheels(wheels);
      if (error) {
        message.textContent = error;
        return;
      }
      channel?.postMessage('changed');
      if (remember) prefs.draft = next;
      try {
        const latest = loadPreferences();
        latest.wheels = [];
        if (remember) latest.draft = next;
        localStorage.setItem(storageKey, JSON.stringify(latest));
      } catch {}
      if (remove) {
        delete original.savedId;
        delete original.revision;
      } else {
        original.savedId = next.savedId;
        original.revision = next.revision;
      }
      renderCollection();
      message.textContent = remove ? 'Saved copy removed. Your current draft is still open.' :
        duplicate ? 'Copy saved on this device.' : 'Wheel saved on this device.';
    } catch {
      message.textContent = remove ? 'Couldn’t remove this wheel. Check your browser storage and try again.' :
        'Couldn’t save this wheel. Check your browser storage and try again.';
    } finally {
      for (const button of wheelActions) button.disabled = false;
    }
  }

  find('sample').onclick = () => changeChoices(() => {
    const pool = matching().filter(row => row.label.trim());
    for (const row of pool) row.enabled = false;
    for (let i = 0; i < 6 && pool.length; i++) {
      pool.splice(Math.floor(Math.random() * pool.length), 1)[0].enabled = true;
    }
    message.textContent = 'Six choices picked.';
  });
  for (const button of form.querySelectorAll('[data-enable]')) button.onclick = () => changeChoices(() => {
    message.textContent = '';
    for (const row of matching()) row.enabled = button.dataset.enable === 'all';
  });

  function addChoices(values) {
    if (draft.choices.length + values.length > spinChoiceLimit) {
      message.textContent = `A wheel can hold ${spinChoiceLimit} choices. Remove an entry to make room.`;
      return false;
    }
    draft.choices.push(...values.map(label => ({ label, enabled: true })));
    search.value = '';
    renderRows();
    update();
    return true;
  }
  function addEntry() {
    const value = entry.value.trim();
    if (value && addChoices([value])) {
      entry.value = '';
      message.textContent = value + ' added.';
    }
    entry.focus();
  }
  find('add-choice').addEventListener('click', addEntry);
  entry.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      addEntry();
    }
  });
  function previewPaste() {
    const summary = find('paste-summary');
    const append = find('paste-choices');
    const replace = find('replace-choices');
    append.disabled = replace.disabled = true;
    summary.textContent = '';
    if (!paste.value.trim()) return;
    const values = new Map();
    let repeated = 0;
    for (const cell of paste.value.split(/[\r\n\t]/)) {
      const label = cell.normalize('NFC').trim();
      if (!label) continue;
      if (label.length > 56 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(label)) {
        summary.textContent = 'Use plain text with up to 56 characters per choice.';
        return;
      }
      const key = normalized(label);
      if (values.has(key)) repeated++;
      else values.set(key, label);
      if (values.size > spinChoiceLimit) {
        summary.textContent = `A wheel holds up to ${spinChoiceLimit} different choices. Shorten your list.`;
        return;
      }
    }
    const existing = new Set(draft.choices.map(item => normalized(item.label)));
    const fresh = [...values].filter(([key]) => !existing.has(key)).map(([, label]) => label);
    const room = spinChoiceLimit - draft.choices.length;
    append.disabled = !fresh.length || fresh.length > room;
    replace.disabled = values.size < 2;
    summary.textContent = [
      `${values.size} unique · ${fresh.length} new to this wheel.`,
      repeated ? `Skipped ${repeated} repeated ${repeated === 1 ? 'entry' : 'entries'}.` : '',
      replace.disabled ? 'Replace needs two different choices.' : '',
      room < fresh.length ? `Only ${room} spaces left. Replace the list or add fewer choices.` : '',
    ].filter(Boolean).join(' ');
    return { fresh, all: [...values.values()] };
  }
  paste.addEventListener('input', previewPaste);
  function importList(event) {
    const plan = previewPaste();
    if (!plan || form.hidden || form.inert || event.currentTarget.disabled) return;
    const adding = event.currentTarget === find('paste-choices');
    const choices = (adding ? plan.fresh : plan.all).map(label => ({ label, enabled: true }));
    const source = paste.value;
    paste.value = '';
    quickEdit({ preset: 'custom', question: question.value, bestOf: bestOf.value,
      choices: adding ? [...draft.choices, ...choices] : choices },
      adding ? 'New choices added.' : 'Wheel choices replaced.', event.currentTarget);
    if (!beforeQuickEdit) return;
    beforeQuickEdit.paste = source;
    beforeQuickEdit.priorDraft = readPreferences().draft;
    persist(true);
    beforeQuickEdit.imported = prefs.draft;
    previewPaste();
    find('paste-summary').textContent = `${draft.choices.length} choices on the wheel.`;
    find('undo-paste').hidden = false;
    find('undo-paste').focus({ preventScroll: true });
  }
  find('paste-choices').addEventListener('click', importList);
  find('replace-choices').addEventListener('click', importList);
  find('undo-paste').addEventListener('click', () => {
    if (!beforeQuickEdit) return;
    undo.click();
    paste.focus();
  });

  list.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.matches('input[type="text"]')) event.preventDefault();
  });
  search.addEventListener('input', () => renderRows(undefined, { searchOnly: true }));
  question.addEventListener('input', () => update(true, { questionOnly: true }));
  question.addEventListener('keydown', event => {
    if (event.key === 'Enter') event.preventDefault();
  });
  bestOf.addEventListener('input', () => {
    discardUndo();
    update(usingDraft);
  });
  suburb.value = prefs.suburb;
  suburb.addEventListener('input', () => storeField('suburb', suburb.value.trim()));
  showDraft(draft);
  void readWheels();
  return {
    active,
    lineup() {
      return draft.choices.filter(item => item.label.trim()).map(item => ({
        label: item.label.trim(), enabled: item.enabled,
      }));
    },
    applyLineup(rows) {
      if (form.hidden || form.inert) return false;
      const next = structuredClone(draft);
      const choices = next.choices.filter(item => item.label.trim());
      if (choices.length !== rows.length || choices.some((item, i) => item.label.trim() !== rows[i].label)) return false;
      choices.forEach((item, i) => { item.enabled = rows[i].enabled; });
      quickEdit(next, 'Choices updated.', play.querySelector('[data-pack-badge]'));
      return true;
    },
  };
}
