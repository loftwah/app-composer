import { packQuestions } from './spin-questions.mjs';
import { spinPresetById } from './spin-presets.mjs';
import { spinTemplate, displayUrl } from './spin-display.mjs';
import { validateSpinConfig, spinChoiceLimit } from './spin-protocol.mjs';

/** @type {Record<string, [string, string]>} */
export const prompts = {
  roadtrip: ['Road trip', 'Who gets the aux cord on a road trip?'],
  flatmate: ['Flatmates', 'Who would I share an apartment with?'],
  escape: ['Escape room', 'Who could get us out of an escape room?'],
  swap: ['Body swap', 'Who would I swap lives with for a day?'],
  party: ['Party', 'Who would throw the best surprise party?'],
  pet: ['Pet duty', 'Who would I trust to look after my pet?'],
  detective: ['Mystery', 'Who solves the mystery before the detective?'],
  karaoke: ['Karaoke', 'Who gets the first song at karaoke?'],
  postcard: ['Postcard', 'Where should I send a postcard from?'],
  camera: ['Photo walk', 'Where should we go for a photo walk?'],
  weekend: ['Weekend', 'Where should we spend a long weekend?'],
  dream: ['Dream trip', 'Where would we go with a free ticket?'],
  foodtour: ['Food tour', 'Where should we go on a food tour?'],
  group: ['Group chat', 'What should I pitch to the group chat?'],
  friday: ['Friday night', 'What’s the plan for Friday night?'],
  shortlist: ['Final two', 'What makes the shortlist?'],
  review: ['Review', 'What should we try and rate out of ten?'],
  dinner: ['Dinner', 'What’s for dinner?'],
  meetup: ['Catch up', 'Where should we meet for a catch-up?'],
  birthday: ['Birthday', 'Where should we celebrate a birthday?'],
  sketch: ['Sketch', 'Who should I sketch in 60 seconds?'],
  closet: ['Closet swap', 'Whose outfit can I recreate from my wardrobe?'],
  band: ['Band AU', 'Who fronts the band?'],
};

/** @param {string} id */
function variants(id) {
  const entries = Object.entries(packQuestions(id));
  return Object.fromEntries(
    entries.map(([key, text]) => [
      Object.hasOwn(prompts, key) && prompts[key][1] !== text ? 'pack-' + key : key,
      text,
    ]),
  );
}
/** @param {string | undefined} id */
export function questionsFor(id) {
  const pack = lookupPack(id);
  if (!pack) return ['group', 'friday', 'shortlist', 'review'].map((key) => prompts[key][1]);
  return [...new Set([pack.question, ...Object.values(variants(pack.id))])];
}
/** @param {string} id @param {string} question */
export function variantFor(id, question) {
  if (lookupPack(id)?.question === question) return undefined;
  return (
    Object.entries(variants(id)).find(([, text]) => text === question)?.[0] ??
    Object.keys(prompts).find((key) => prompts[key][1] === question)
  );
}
/** @param {string | null | undefined} id */
export function lookupPack(id) {
  return id && Object.hasOwn(spinPresetById, id) && spinPresetById[id].entries.length ? spinPresetById[id] : undefined;
}

/** @param {import("./spin-protocol.mjs").SpinConfig} config @param {string | undefined} id */
export function packLink(config, id, slots = false) {
  const pack = lookupPack(id);
  if (!pack) return spinTemplate(config, slots);
  const url = new URL(displayUrl('/?preset=' + pack.id, slots));
  setPackRounds(url, config.bestOf);
  /** @type {{q?: string, e?: (string | number | [number, number])[]}} */
  const diff = {};
  const variant = variantFor(pack.id, config.question);
  if (variant) url.searchParams.set('variant', variant);
  else if (config.question !== pack.question) diff.q = config.question;
  if (config.entries.length !== pack.entries.length || config.entries.some((v, i) => v !== pack.entries[i])) {
    const positions = new Map(pack.entries.map((name, index) => [name, index]));
    diff.e = [];
    for (const name of config.entries) {
      const pos = positions.get(name);
      const prev = diff.e.at(-1);
      if (pos !== undefined && Array.isArray(prev) && prev[1] + 1 === pos) prev[1] = pos;
      else if (pos !== undefined && typeof prev === 'number' && prev + 1 === pos)
        diff.e[diff.e.length - 1] = [prev, pos];
      else diff.e.push(pos ?? name);
    }
  }
  if (Object.keys(diff).length) url.hash = new URLSearchParams({ mix: JSON.stringify(diff) }).toString();
  return url.href;
}

/** @param {URL} url */
export function readPack(url) {
  const pack = lookupPack(url.searchParams.get('preset'));
  if (!pack) return null;
  const rounds = url.searchParams.getAll('rounds');
  if (rounds.length > 1 || !/^(0|[1-9][0-9]*)$/.test(rounds[0] ?? '1')) return null;
  try {
    const raw = new URLSearchParams(url.hash.slice(1)).get('mix');
    const diff = raw === null ? {} : JSON.parse(raw);
    if (
      !diff ||
      typeof diff !== 'object' ||
      Array.isArray(diff) ||
      Object.keys(diff).some((k) => !['q', 'e'].includes(k))
    )
      return null;
    if ('e' in diff && (!Array.isArray(diff.e) || diff.e.length > spinChoiceLimit)) return null;
    const entries = [];
    if (diff.e)
      for (const item of diff.e) {
        if (Array.isArray(item)) {
          const [start, end] = item;
          if (
            item.length !== 2 ||
            !Number.isInteger(start) ||
            !Number.isInteger(end) ||
            start < 0 ||
            start > end ||
            end >= pack.entries.length
          )
            return null;
          entries.push(...pack.entries.slice(start, end + 1));
        } else entries.push(Number.isInteger(item) ? pack.entries[item] : item);
        if (entries.length > spinChoiceLimit) return null;
      }
    const variant = url.searchParams.get('variant') ?? '';
    const choices = variants(pack.id);
    return validateSpinConfig({
      question:
        'q' in diff
          ? diff.q
          : Object.hasOwn(choices, variant)
            ? choices[variant]
            : Object.hasOwn(prompts, variant)
              ? prompts[variant][1]
              : pack.question,
      entries: diff.e ? entries : pack.entries,
      bestOf: Number(rounds[0] ?? 1),
    });
  } catch {
    return null;
  }
}

/** @param {URL} url @param {number} bestOf */
export function setPackRounds(url, bestOf) {
  if (bestOf === 1) url.searchParams.delete('rounds');
  else url.searchParams.set('rounds', String(bestOf));
}
