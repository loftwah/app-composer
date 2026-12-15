import { experiences, experiencePath } from './share-experiences.ts';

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

export const playSearchEntries = Object.entries(topics).map(([id, keywords]) => {
  const { title, description } = experiences[id];
  return [title, experiencePath(id), keywords, description];
});
