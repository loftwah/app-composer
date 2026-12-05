'use strict';

const searchField = document.querySelector('#search');
const categoryField = document.querySelector('#category');
const ballotField = document.querySelector('#weights');
const rankingBody = document.querySelector('#ranking');
const result = document.querySelector('#result');
const buildMatches = document.querySelector('#build-matches');
const buildCards = [...document.querySelectorAll('.peer tbody tr')].map(row => ({
  name: row.querySelector('strong').textContent,
  card: row.querySelector('.row-link'),
}));
const copyButton = document.querySelector('#share-view');
const copyStatus = document.querySelector('#share-status');
const showBallot = document.querySelector('#show-ballot');
const defaultRowCount = 12;
let expanded = false;
let sharingTeam = new URLSearchParams(location.search).get("compose") === "team";

function teamLink(href) {
  const path = href.split(/[?#]/, 1)[0];
  return path + (sharingTeam ? '?compose=team' : '') + '#team-share';
}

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
    logo.loading = 'lazy';
    logo.src = 'art/marks/' + entry.mark;
    logo.alt = '';
    logo.width = 72;
    logo.height = 72;
    badge.append(logo);
    const brand = element('span', '', 'brand-name');
    brand.append(badge, title);
    person.append(brand, element('span', entry.category, 'category'), element('p', entry.reason, 'why'));
    const actions = element('td', '', 'entry-actions');
    const card = element('a', 'Share card', 'row-link');
    card.href = teamLink('cards/' + entry.mark.replace(/\.png$/, '.html'));
    card.setAttribute('aria-label', 'Share card for ' + entry.name);
    actions.append(card);
    row.append(rank, person, element('td', entry.points.toFixed(1), 'num'), actions);
    return row;
  });
  const abbreviated = !expanded && !query && !category;
  const shown = abbreviated ? rows.slice(0, defaultRowCount) : rows;
  rankingBody.replaceChildren(...shown);
  showBallot.hidden = !abbreviated;
  const matchingBuildCards = query ? buildCards.filter(entry => entry.name.toLowerCase().includes(query)) : [];
  buildCards.forEach(entry => {
    entry.card.href = teamLink(entry.card.getAttribute('href'));
  });
  buildMatches.hidden = !matchingBuildCards.length;
  buildMatches.replaceChildren();
  if (matchingBuildCards.length) {
    buildMatches.append('CI & build · ');
    matchingBuildCards.forEach((entry, index) => {
      if (index) buildMatches.append(' · ');
      const link = element('a', entry.name + ' · Share result');
      link.href = entry.card.href;
      buildMatches.append(link);
    });
  }
  result.textContent = visible.length ? `${shown.length} of ${visible.length} shown · ${weights.join(' / ')}% weights`
    : matchingBuildCards.length ? 'See the CI & build result below.' : 'No matches. Try another name or category.';
  copyStatus.textContent = '';
}

function getState() {
  return new URLSearchParams({ ballot: ballotField.value, category: categoryField.value, q: searchField.value });
}

function readState(scroll = false) {
  const state = new URLSearchParams(location.hash.slice(1));
  const selected = state.get('ballot') || 'main';
  ballotField.value = Object.hasOwn(ballots, selected) ? selected : 'main';
  const category = state.get('category') || '';
  categoryField.value = Array.from(categoryField.options, option => option.value).includes(category) ? category : '';
  searchField.value = state.get('q') || '';
  draw();
  if (scroll && location.hash.startsWith('#ballot=')) document.querySelector('#leaderboard').scrollIntoView();
}

copyButton.addEventListener('click', async () => {
  const address = new URL(document.querySelector('link[rel=canonical]').href);
  address.searchParams.set('v', document.querySelector('meta[name=loftwah-share-revision]').content);
  address.hash = getState().toString();
  copyStatus.textContent = 'View code: ' + address.hash;
  try {
    if (location.protocol === 'file:') {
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

showBallot.addEventListener('click', () => {
  expanded = true;
  draw();
  rankingBody.querySelector('tr:nth-child(13) .row-link')?.focus();
});
searchField.addEventListener('input', draw);
categoryField.addEventListener('change', draw);
ballotField.addEventListener('change', draw);
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#ballot=')) readState(true);
});
readState(true);

const findTeam = document.querySelector('[data-find-team]');
findTeam.addEventListener('click', () => {
  sharingTeam = true;
  draw();
  searchField.focus({ preventScroll: true });
});
