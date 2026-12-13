import { spinPresetById } from './spin-presets.mjs';
import { spinTemplate, displayUrl } from './spin-display.mjs';
import { validateSpinConfig, spinChoiceLimit } from './spin-protocol.mjs';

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

const casts = new Set(
  'chainsaw-man chainsaw-man-anime chainsaw-man-closet chainsaw-man-devils madoka-magica nana the-summer-hikaru-died evangelion death-note alien-stage danganronpa danganronpa-2 danganronpa-v3 ddlc project-sekai south-park rick-and-morty total-drama-island scott-pilgrim vocaloid newjeans illit youtube youtube-tech youtube-cosplay tech-twitter'.split(
    ' ',
  ),
);
export function questionsFor(id) {
  const keys = casts.has(id)
    ? 'roadtrip sketch flatmate escape swap band closet party pet detective karaoke'
    : id?.startsWith('trip-')
      ? 'weekend camera foodtour postcard dream'
      : id?.startsWith('eat-')
        ? 'meetup dinner birthday group review'
        : 'group friday shortlist review';
  const pack = lookupPack(id);
  return [pack?.question, ...keys.split(' ').map((k) => prompts[k][1])].filter(
    (v, i, a) => v && a.indexOf(v) === i,
  );
}
export function variantFor(id, question) {
  if (lookupPack(id)?.question === question) return undefined;
  return Object.keys(prompts).find((key) => prompts[key][1] === question);
}
export function lookupPack(id) {
  return Object.hasOwn(spinPresetById, id) && spinPresetById[id].entries.length ? spinPresetById[id] : undefined;
}

export function packLink(config, id, slots = false) {
  const pack = lookupPack(id);
  if (!pack) return spinTemplate(config, slots);
  const url = new URL(displayUrl('/?preset=' + id, slots));
  if (config.bestOf !== 1) url.searchParams.set('rounds', String(config.bestOf));
  const diff = {};
  const variant = variantFor(id, config.question);
  if (variant) url.searchParams.set('variant', variant);
  else if (config.question !== pack.question) diff.q = config.question;
  if (config.entries.length !== pack.entries.length || config.entries.some((v, i) => v !== pack.entries[i])) {
    const positions = new Map(pack.entries.map((name, index) => [name, index]));
    diff.e = [];
    for (const name of config.entries) {
      const pos = positions.get(name);
      const prev = diff.e.at(-1);
      if (pos !== undefined && Array.isArray(prev) && prev[1] + 1 === pos) prev[1] = pos;
      else if (pos !== undefined && Number.isInteger(prev) && prev + 1 === pos)
        diff.e[diff.e.length - 1] = [prev, pos];
      else diff.e.push(pos ?? name);
    }
  }
  if (Object.keys(diff).length) url.hash = new URLSearchParams({ mix: JSON.stringify(diff) }).toString();
  return url.href;
}

export function readPack(url) {
  const pack = lookupPack(url.searchParams.get('preset'));
  if (!pack) return null;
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
    const variant = url.searchParams.get('variant');
    return validateSpinConfig({
      question: 'q' in diff ? diff.q : Object.hasOwn(prompts, variant) ? prompts[variant][1] : pack.question,
      entries: diff.e ? entries : pack.entries,
      bestOf: Number(url.searchParams.get('rounds') ?? 1),
    });
  } catch {
    return null;
  }
}
