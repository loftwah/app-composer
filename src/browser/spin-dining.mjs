import { dining, distanceKm, packArtwork } from '../lib/spin-dining.mjs';

/**
 * @typedef {typeof dining[number]} Area
 * @typedef {((name:'local')=>HTMLDialogElement) & ((name:'food-search')=>HTMLInputElement) &
 *   ((name:'locate')=>HTMLButtonElement) &
 *   ((name:'food-x'|'food-github'|'local-x'|'local-github'|'guide'|'more-guide')=>HTMLAnchorElement) &
 *   ((name:string)=>HTMLElement)} Find
 * @param {string} text
 */
const fold = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{M}|['’]/gu, '')
    .toLowerCase();
const hint = 'Nearby uses your location once on this device. Check hours in Maps.';

/** @param {Find} get @param {'food'|'local'} prefix @param {Area} [place] */
function feedback(get, prefix, place) {
  // Never include a private wheel, coordinates or the search field in a public post.
  const subject = 'Spin food suggestion' + (place ? ' · ' + place.name + ' ' + place.state : '');
  get(`${prefix}-x`).href =
    'https://twitter.com/intent/tweet?' + new URLSearchParams({ text: '@loftwah ' + subject + ' — ' });
  get(`${prefix}-github`).href =
    'https://github.com/loftwah/app-composer/issues/new?' +
    new URLSearchParams({
      title: subject,
      body: 'Place and suburb\n\nWhat should change?\n\nMenu or map link (optional)\n',
    });
}

/**
 * @param {HTMLElement} root @param {Find} get @param {(url: URL) => string} display
 * @returns {(place: Area | undefined, locked: boolean) => void}
 */
export function mountDining(root, get, display) {
  const dialog = get('local');
  const search = get('food-search');
  const filters = get('food-filters');
  const results = get('food-results');
  const status = get('food-status');
  const locate = get('locate');
  let category = 'All';
  const areas = dining.map((place) => ({ place, km: undefined }));
  /** @type {{place: Area, km: number}[] | undefined} */
  let nearby;
  let locationRevision = 0;
  /** @type {string | undefined} */
  let selected;
  let previousScroll = 0;
  let message = hint;
  /** @param {string} id */
  const link = (id) => display(new URL(root.dataset.spinPath + '?preset=' + id, location.origin));
  const categories = ['All', 'Dine in', 'Takeaway', 'Desserts', 'Cafés', 'Pizza', 'Burgers'];
  feedback(get, 'food');
  for (const label of categories) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = () => {
      category = label;
      render();
    };
    filters.append(button);
  }
  function render() {
    locationRevision++;
    locate.disabled = false;
    const terms = fold(search.value.trim()).split(/\s+/);
    const current = dining.find((place) => place.id === selected);
    for (const button of filters.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.textContent === category));
      button.disabled = Boolean(
        current &&
        button.textContent !== 'All' &&
        !current.menus.some((menu) => menu.label === button.textContent),
      );
    }
    const cards = [];
    const browse = !selected && !search.value.trim() && category === 'All';
    results.toggleAttribute('data-browse', browse);
    if (selected) {
      const back = document.createElement('button');
      back.type = 'button';
      back.dataset.back = '';
      back.textContent = '← All areas';
      back.onclick = () => {
        const id = selected;
        selected = undefined;
        category = 'All';
        render();
        results.scrollTop = previousScroll;
        const previous = results.querySelector('[data-place="' + id + '"]');
        if (previous instanceof HTMLButtonElement) previous.focus({ preventScroll: true });
      };
      cards.push(back);
    }
    for (const { place, km } of nearby ?? areas) {
      if (selected && selected !== place.id) continue;
      const region = {
        WA: 'Perth',
        NSW: 'Sydney',
        VIC: place.id === 'eat-torquay' ? 'Surf Coast' : 'Melbourne',
      }[place.state];
      const area = fold([place.name, place.postcode, place.state, region].join(' '));
      const menus = place.menus.filter((menu) => {
        const tags =
          { Cafés: 'coffee brunch cafe', Desserts: 'dessert sweets', Takeaway: 'take away' }[menu.label] ??
          '';
        const haystack = area + ' ' + fold(menu.label + ' ' + tags + ' ' + menu.entries.join(' '));
        return (
          (category === 'All' || category === menu.label) && terms.every((term) => haystack.includes(term))
        );
      });
      if (!menus.length) continue;
      const card = document.createElement('div');
      card.className = 'area-card';
      const cover = new Image(600, 315);
      cover.loading = 'lazy';
      cover.alt = '';
      cover.src = packArtwork(menus[0].id, true);
      const title = document.createElement('strong');
      title.textContent =
        place.name +
        ' · ' +
        place.state +
        (km === undefined ? '' : ' · ' + Math.round(km) + ' km');
      if (browse) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.place = place.id;
        const summary = document.createElement('small');
        summary.textContent = place.venues.length + ' places · ' + menus.length + ' wheels';
        button.append(cover, title, summary);
        button.onclick = () => {
          previousScroll = results.scrollTop;
          selected = place.id;
          render();
          const back = results.querySelector('[data-back]');
          if (back instanceof HTMLButtonElement) back.focus({ preventScroll: true });
        };
        card.append(button);
        cards.push(card);
        continue;
      }
      const start = document.createElement('a');
      start.href = link(menus[0].id);
      start.append(cover, title);
      card.append(start);
      for (const menu of menus) {
        const a = document.createElement('a');
        a.href = link(menu.id);
        a.dataset.menu = menu.id;
        const count = document.createElement('small');
        count.textContent = menu.entries.length + ' places';
        const label =
          place.id === 'eat-torquay'
            ? ({ Takeaway: 'Fish & chips', Desserts: 'Ice cream' }[menu.label] ?? menu.label)
            : menu.label;
        a.setAttribute('aria-label', place.name + ' · ' + label + ' · ' + count.textContent);
        a.title = menu.entries.join(' · ');
        a.append(label, count);
        card.append(a);
      }
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'See the places';
      const list = document.createElement('ol');
      for (const name of new Set(menus.flatMap((m) => m.entries))) {
        const row = document.createElement('li');
        row.textContent = name;
        list.append(row);
      }
      details.append(summary, list);
      card.append(details);
      cards.push(card);
    }
    results.replaceChildren(...cards);
    results.scrollTop = 0;
    status.textContent =
      cards.length > Number(Boolean(selected))
        ? message
        : 'No matches. Try All, a nearby suburb or another postcode.';
  }
  search.oninput = () => {
    selected = undefined;
    render();
  };
  locate.onclick = () => {
    const id = ++locationRevision;
    const fail = () => {
      if (id !== locationRevision || !dialog.open) return;
      locate.disabled = false;
      message = 'Location unavailable. Search by suburb or postcode instead.';
      status.textContent = message;
    };
    if (!navigator.geolocation) return fail();
    locate.disabled = true;
    status.textContent = 'Finding the nearest listed areas…';
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== locationRevision || !dialog.open) return;
        selected = undefined;
        search.value = '';
        nearby = dining
          .map((place) => ({ place, km: distanceKm(coords, place) }))
          .sort((a, b) => a.km - b.km);
        message = 'Nearest listed areas first. Distances are to area centres. Check hours in Maps.';
        render();
      },
      fail,
      { timeout: 8000, maximumAge: 60000, enableHighAccuracy: false },
    );
  };
  get('local-open').onclick = () => {
    nearby = undefined;
    message = hint;
    render();
    dialog.showModal();
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    nearby = undefined;
    results.replaceChildren();
  };
  get('add-place').onclick = () => {
    get('edit-choices')?.click();
    const entry = root.querySelector('[name=entry]');
    if (entry instanceof HTMLElement) entry.focus();
  };
  return (place, locked) => {
    if (!place) return;
    get('guide').href = place.directory;
    get('more-guide').hidden = place.source === place.directory;
    get('more-guide').href = place.source;
    get('add-place').hidden = locked;
    feedback(get, 'local', place);
  };
}
