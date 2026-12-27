import { dining, distanceKm, packArtwork } from '../lib/spin-dining.mjs';

const fold = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{M}|['’]/gu, '')
    .toLowerCase();
const hint = 'Nearby uses your location once on this device. Check hours in Maps.';

function feedback(get, prefix, place) {
  // Never include a private wheel, coordinates or the search field in a public post.
  const subject = 'Spin food suggestion' + (place ? ' · ' + place.name + ' ' + place.state : '');
  get(prefix + '-x').href =
    'https://twitter.com/intent/tweet?' + new URLSearchParams({ text: '@loftwah ' + subject + ' — ' });
  get(prefix + '-github').href =
    'https://github.com/loftwah/app-composer/issues/new?' +
    new URLSearchParams({
      title: subject,
      body: 'Place and suburb\n\nWhat should change?\n\nMenu or map link (optional)\n',
    });
}

export function mountDining(root, get, display) {
  const dialog = get('local');
  const search = get('food-search');
  const filters = get('food-filters');
  const results = get('food-results');
  const status = get('food-status');
  const locate = get('locate');
  let category = 'All';
  let distances;
  let selected;
  let previousScroll = 0;
  let message = hint;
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
    const terms = fold(search.value.trim()).split(/\s+/);
    const current = dining.find((place) => place.id === selected);
    for (const button of filters.children) {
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
        results.querySelector('[data-place="' + id + '"]')?.focus({ preventScroll: true });
      };
      cards.push(back);
    }
    const sorted = distances ? [...dining].sort((a, b) => distances.get(a) - distances.get(b)) : dining;
    for (const place of sorted) {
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
        (distances ? ' · ' + Math.round(distances.get(place)) + ' km' : '');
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
          results.querySelector('[data-back]').focus({ preventScroll: true });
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
    const fail = () => {
      locate.disabled = false;
      message = 'Location unavailable. Search by suburb or postcode instead.';
      status.textContent = message;
    };
    if (!navigator.geolocation) return fail();
    locate.disabled = true;
    status.textContent = 'Finding the nearest listed areas…';
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locate.disabled = false;
        if (!dialog.open) return;
        selected = undefined;
        search.value = '';
        distances = new Map(dining.map((place) => [place, distanceKm(coords, place)]));
        message = 'Nearest listed areas first. Distances are to area centres. Check hours in Maps.';
        render();
      },
      fail,
      { timeout: 8000, maximumAge: 60000, enableHighAccuracy: false },
    );
  };
  get('local-open').onclick = () => {
    render();
    dialog.showModal();
  };
  dialog.onclose = () => {
    distances = undefined;
    message = hint;
  };
  get('add-place').onclick = () => {
    get('edit-choices')?.click();
    root.querySelector('[name=entry]')?.focus();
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
