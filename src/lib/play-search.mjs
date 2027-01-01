import { experiences, experiencePath } from './share-experiences.ts';

/** @satisfies {Partial<Record<import("./share-experiences.ts").ExperienceId,string>>} */
const topics = {
  'pick-a-door': 'choose a door endings',
  'tech-bingo': 'bingo card developer phrases',
  'this-or-that': 'either or pick a side sweet spicy',
  'developer-type': 'developer personality quiz',
  'language-type': 'programming language quiz',
  'tier-list': 'tier maker rank sort rankings',
  'one-must-go': 'eliminate one',
  'wrong-answers': 'wrong answers only',
  'hot-take-factory': 'opinion card',
  'red-flag-court': 'green flag verdict',
  'tech-tournament': 'tournament bracket champion',
  'cursed-choices': 'would you rather',
};

export const playSearchEntries = (/** @type {(keyof typeof topics)[]} */ (Object.keys(topics))).map((id) => {
  const keywords = topics[id];
  const { title, description } = experiences[id];
  return [title, experiencePath(id), keywords, description];
});
