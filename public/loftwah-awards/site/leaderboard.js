'use strict';

const searchField = document.querySelector('#search');
const categoryField = document.querySelector('#category');
const ballotField = document.querySelector('#weights');
const rankingBody = document.querySelector('#ranking');
const result = document.querySelector('#result');
const copyButton = document.querySelector('#share-view');
const copyStatus = document.querySelector('#share-status');

const ballots = {
  main: [30, 25, 20, 15, 10],
  builders: [50, 10, 25, 10, 5],
  signal: [15, 35, 10, 10, 30],
  momentum: [15, 15, 15, 45, 10],
};

function element(tag, text, className) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (className) item.className = className;
  return item;
}

function score(weights, ratings) {
  return ratings.reduce((sum, rating, i) => sum + rating * weights[i], 0) / 10;
}

function draw() {
  const query = searchField.value.trim().toLowerCase();
  const category = categoryField.value;
  const weights = ballots[ballotField.value];
  const ordered = BALLOT.map(entrant => ({ ...entrant, points: score(weights, entrant.ratings) }))
    .sort((a, b) => b.points - a.points || a.order - b.order)
    .map((entrant, index) => ({ ...entrant, rank: index + 1 }));
  const visible = ordered.filter(entry => (!category || category === entry.category) &&
    `${entry.name} ${entry.reason}`.toLowerCase().includes(query));
  const rows = visible.map(entry => {
    const row = document.createElement('tr');
    const rank = element('th', String(entry.rank).padStart(2, '0'));
    rank.scope = 'row';
    const person = document.createElement('td');
    const title = document.createElement('strong');
    const source = element('a', entry.name);
    source.href = entry.url;
    title.append(source);
    const badge = element('span', '', 'brand-mark row');
    const logo = element('img', '');
    logo.src = 'art/marks/' + entry.mark;
    logo.alt = '';
    logo.width = 72;
    logo.height = 72;
    badge.append(logo);
    const brand = element('span', '', 'brand-name');
    brand.append(badge, title);
    person.append(brand, element('span', entry.category, 'category'), element('p', entry.reason, 'why'));
    row.append(rank, person, element('td', entry.points.toFixed(1), 'num'));
    return row;
  });
  rankingBody.replaceChildren(...rows);
  result.textContent = visible.length ? `${visible.length} of 100 · ${weights.join(' / ')}% weights`
    : 'No matches. Try another name or category.';
  copyStatus.textContent = '';
}

function getState() {
  return new URLSearchParams({ ballot: ballotField.value, category: categoryField.value, q: searchField.value });
}

function readState() {
  const state = new URLSearchParams(location.hash.slice(1));
  const selected = state.get('ballot') || 'main';
  ballotField.value = Object.hasOwn(ballots, selected) ? selected : 'main';
  const category = state.get('category') || '';
  categoryField.value = Array.from(categoryField.options, option => option.value).includes(category) ? category : '';
  searchField.value = state.get('q') || '';
  draw();
}

copyButton.addEventListener('click', async () => {
  const address = new URL(location.href);
  address.hash = getState().toString();
  copyStatus.textContent = 'View code: ' + address.hash;
  try {
    if (address.protocol === 'file:') {
      await navigator.clipboard.writeText('Ballot view code: #' + getState().toString());
      copyStatus.textContent = 'View code copied. Paste it after the file name on another copy.';
    } else {
      await navigator.clipboard.writeText(address.toString());
      copyStatus.textContent = 'View link copied.';
    }
  } catch {
    // The visible view code remains available for manual copying.
  }
});

searchField.addEventListener('input', draw);
categoryField.addEventListener('change', draw);
ballotField.addEventListener('change', draw);
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#ballot=')) readState();
});
readState();
