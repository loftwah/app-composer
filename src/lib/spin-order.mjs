/** @typedef {{entries:string[], limit:number, picks:number[], teams?:string[]}} Draw */
import { spinChoiceLimit, unbiasedIndex, validateSpinConfig } from './spin-protocol.mjs';

/** @param {string} text */
export function readNames(text) {
  const entries = text
    .split(/\r\n?|\n/)
    .map((s) => s.trim().normalize('NFC'))
    .filter(Boolean);
  if (entries.length < 2 || entries.length > spinChoiceLimit)
    return { error: 'Enter 2 to ' + spinChoiceLimit + ' names, one per line.' };
  const seen = new Set();
  for (const [i, label] of entries.entries()) {
    const key = label.toLocaleLowerCase('en-AU');
    if (seen.has(key)) return { error: 'Name ' + (i + 1) + ' repeats. Add an initial to tell them apart.' };
    if (label.length > 56) return { error: 'Shorten name ' + (i + 1) + ' to 56 characters.' };
    seen.add(key);
  }
  const valid = validateSpinConfig({ entries, question: 'Draw order', bestOf: 1 });
  return valid ? { entries } : { error: 'Remove hidden control characters from the list.' };
}

/** @param {unknown} value */
export function restoreOrder(value) {
  if (!value || typeof value !== 'object' || !('entries' in value) || !('picks' in value) || !('limit' in value)) return null;
  if (!Array.isArray(value.entries) || !Array.isArray(value.picks)) return null;
  const { entries, limit } = value;
  if (value.picks.length > entries.length) return null;
  const picks = [...value.picks];
  const valid = validateSpinConfig({ entries, question: 'Draw order', bestOf: 1 });
  if (
    !valid ||
    typeof limit !== 'number' || !Number.isInteger(limit) ||
    limit < 1 ||
    limit > entries.length ||
    picks.length > limit ||
    new Set(picks).size !== picks.length ||
    picks.some((i) => !Number.isInteger(i) || i < 0 || i >= entries.length)
  )
    return null;
  if ('teams' in value && value.teams !== undefined) {
    const validTeams = validateSpinConfig({ entries: value.teams, question: 'Teams', bestOf: 1 });
    if (!validTeams || limit !== entries.length || validTeams.entries.length > entries.length) return null;
    return { entries: valid.entries, limit, picks, teams: validTeams.entries };
  }
  return { entries: valid.entries, limit, picks };
}

// Use the same spelling rules as readNames. Indexes belong to the old draw,
// so editing or reordering the new list must never exclude a different choice.
/** @param {string[]} entries @param {Draw|null} previous */
export function withoutPreviousPicks(entries, previous) {
  if (!previous?.picks.length || previous.teams) return entries;
  /** @param {string} label */
  const key = (label) => label.trim().normalize('NFC').toLocaleLowerCase('en-AU');
  const picked = new Set(previous.picks.map((index) => key(previous.entries[index])));
  return entries.filter((entry) => !picked.has(key(entry)));
}

/** @param {Draw} state */
export function remaining({ entries, picks }) {
  const drawn = new Set(picks);
  return entries.map((_, i) => i).filter((i) => !drawn.has(i));
}

/** @param {Draw} state */
export function drawOrder(state, count = 1, random = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  const pool = remaining(state);
  const picks = [...state.picks];
  while (picks.length < state.limit && count > 0) {
    const index = pool.length === 1 ? 0 : unbiasedIndex(random(), pool.length);
    if (index < 0) continue;
    picks.push(pool.splice(index, 1)[0]);
    count--;
  }
  return { ...state, picks };
}

/** @param {Omit<Required<Draw>,'limit'>} state */
export function splitTeams({ teams, entries, picks }) {
  const groups = teams.map((name) => ({ name, members: /** @type {string[]} */ ([]) }));
  picks.forEach((id, i) => groups[i % teams.length].members.push(entries[id]));
  return groups;
}

/** @param {Draw} state */
export function orderText({ entries, picks, teams }) {
  if (teams)
    return splitTeams({ teams, entries, picks })
      .map(({ name, members }) => [name, ...members.map((label) => '• ' + label)].join('\n'))
      .join('\n\n');
  return picks.map((id, i) => i + 1 + '. ' + entries[id]).join('\n');
}
