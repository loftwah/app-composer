import { rotations } from './spin-rotation.mjs';
import {packQuestions} from './spin-questions.mjs';
import {trips} from './spin-travel.mjs';
import { dining, diningById } from './spin-dining.mjs';
import { packs } from './spin-packs.mjs';
/** @type {Array<[string, string, Array<[string, string, string, string[]]>]>} */
const groups = [
  ...rotations,
  ...packs,
  ['travel','Travel',trips.map(({id,label,question,places})=>[id,label,question,places.map(p=>p.name)])],
  ['local', 'Local restaurants', dining.flatMap(({name,state,menus})=>menus.map(/** @returns {import("./spin-packs.mjs").Pack} */ ({id,label,entries})=>{
    /** @type {Record<string, string>} */
    const prompts = {Desserts:'Where should we get dessert', Cafés:'Where should we grab coffee', Takeaway:'Where should we get takeaway', Pizza:'Where should we get pizza', Burgers:'Where should we get burgers', 'Dine in':'Where should we eat out'};
    const prompt = prompts[label] ?? 'Where should we eat';
    return [id,name+' · '+label+' · '+state,prompt+' in '+name+'?',entries];
  }))],
  ['food', 'Food & drink', [
    ['takeaway', 'Australian takeaway roulette', 'What takeaway should we get?', [
      'Maccas', 'Hungry Jack’s', 'KFC', 'Carl’s Jr.', 'Fish and chips', 'Pizza', 'Kebabs', 'HSP', 'Charcoal chicken',
      'Local burger shop', 'Chinese', 'Indian', 'Thai', 'Vietnamese', 'Japanese', 'Sushi', 'Subway', 'Nando’s',
      'Guzman y Gomez', 'Schnitz', 'Mexican', 'Chicken and chips', 'Bánh mì', 'Pub parma',
    ]],
    ['fast-food', 'Fast food', 'What’s for dinner?', ['Maccas', 'Hungry Jack’s', 'KFC', 'Carl’s Jr.', 'Subway', 'Nando’s', 'Guzman y Gomez', 'Schnitz']],
    ['fast-food-three', 'Maccas, Hungry Jack’s & KFC', 'What’s for dinner?', ['Maccas', 'Hungry Jack’s', 'KFC']],
    ['restaurants','Restaurants nearby','Where should we eat nearby?', ['Ramen restaurant','Korean BBQ','Wood-fired pizza','Dumpling house','Lebanese restaurant','Thai restaurant','Sushi train','Burger bar','Indian restaurant','Vietnamese restaurant','Mexican restaurant','Fish and chips']],
    ['cafes','Cafés nearby','What are we looking for?', ['Cat café','Bubble tea','Matcha café','Korean bakery','Gelato','Waffles','Japanese pancakes','Croissants']],
    ['dinner', 'Dinner', 'What’s for dinner?', ['Pizza', 'Thai', 'Tacos', 'Burgers', 'Pasta', 'Dumplings']],
    ['lunch', 'Lunch', 'What’s for lunch?', ['Bánh mì', 'Sushi rolls', 'Salad bowl', 'Toastie', 'Soup', 'Wrap']],
    ['breakfast', 'Breakfast', 'What’s for brekkie?', ['Eggs on toast', 'Porridge', 'Pancakes', 'Yoghurt and fruit', 'Breakfast roll']],
    ['summer-beer', 'Australian summer beers · 18+', 'Which Australian beer goes with the barbecue?', [
      'Coopers Australian Lager', 'Stone & Wood Pacific Ale', 'Balter XPA', 'Little Creatures Pale Ale',
      'Great Northern Original', 'Hahn SuperDry', 'James Boag’s Premium Lager', 'Coopers Pale Ale',
      '4 Pines Pacific Ale', 'James Squire 150 Lashes', 'Heaps Normal Quiet XPA', 'Carlton Zero',
    ]],
    ['coffee', 'Coffee', 'What coffee should I get?', ['Flat white', 'Long black', 'Cappuccino', 'Iced latte', 'Piccolo', 'Cold brew']],
    ['dessert', 'Dessert', 'What’s for dessert?', ['Gelato', 'Sticky date pudding', 'Brownie', 'Cheesecake', 'Apple crumble', 'Chocolate mousse']],
    ['cuisine', 'Cuisine', 'Which cuisine sounds good?', ['Italian', 'Japanese', 'Korean', 'Lebanese', 'Vietnamese', 'Indian', 'Chinese', 'Thai', 'Mexican', 'Greek']],
    ['home-or-order', 'Cook or order', 'Cook at home or order in?', ['Cook at home', 'Order in']],
    ['cook', 'Cook something', 'What should I cook?', ['Stir-fry', 'Pesto pasta', 'Chickpea curry', 'Tray bake', 'Fried rice', 'Tacos', 'Roast vegetables and couscous']],
    ['pantry-dinner', 'Pantry dinner', 'What can we cook from the pantry?', ['Egg fried rice', 'Pesto pasta', 'Bean tacos', 'Miso noodles', 'Chickpea curry', 'Loaded toastie']],
    ['vegetarian-takeaway', 'Vegetarian takeaway', 'What vegetarian takeaway should we get?', ['Falafel wrap', 'Veggie pizza', 'Veggie dumplings', 'Chana masala', 'Mushroom ramen', 'Tofu bánh mì']],
  ]],
  ['entertainment', 'Entertainment', [
    ['watch', 'What to watch', 'What should we watch?', ['A short film', 'A comedy special', 'An old favourite', 'A new series', 'A documentary', 'A live concert']],
    ['movies', 'Movie genres', 'What kind of film tonight?', ['Comedy', 'Science fiction', 'Thriller', 'Animation', 'Mystery', 'Drama', 'Action']],
    ['music', 'Music genres', 'What should we listen to?', ['Hip hop', 'Soul', 'House', 'Jazz', 'Indie rock', 'Drum and bass', 'Funk', 'Ambient']],
    ['game', 'Game night', 'What should we play?', ['Codenames', 'Mario Kart', 'Jackbox', 'Chess', 'Charades', 'Uno']],
    ['two-player', 'Game night for two', 'What should we play with two?', ['Chess', 'Patchwork', 'Carcassonne', 'Mario Kart', 'Overcooked 2', 'It Takes Two']],
    ['party-no-gear', 'Party games without gear', 'What should we play with no gear?', ['Charades', 'Twenty questions', 'Name that tune', 'Would you rather', 'Two truths and a lie', 'Categories']],
    ['listening-night', 'Listening night', 'How should we listen tonight?', ['Play a whole album', 'Trade three songs each', 'Find a local artist', 'Revisit an old favourite', 'Put on a live set', 'Make a two-sided mix']],
    ['play', 'What to play', 'What kind of game should I play?', ['Platformer', 'Puzzle', 'Strategy', 'Racing', 'Co-op adventure', 'Rhythm game']],
    ['weekend-show', 'Weekend entertainment', 'What should we go see?', ['Live music', 'Cinema', 'Comedy night', 'Local footy', 'A gallery', 'Community theatre']],
  ]],
  ['everyday', 'Everyday life', [
    ['today', 'Something to do', 'What should I do today?', ['Read a chapter', 'Take a photo walk', 'Call a friend', 'Make a playlist', 'Cook something new', 'Visit the library']],
    ['exercise', 'Get moving', 'How should I get moving?', ['Walk', 'Bike ride', 'Swim', 'Yoga', 'Strength session', 'Dance']],
    ['weekend', 'Weekend plans', 'What should we do this weekend?', ['Farmers market', 'Picnic', 'Day hike', 'Op shop', 'Garden', 'Board games']],
    ['hour-outdoors', 'An hour outdoors', 'Where should we spend an hour outside?', ['Creek walk', 'Bike path', 'Botanic gardens', 'Beach walk', 'Outdoor court', 'Dog park']],
    ['low-cost-day', 'Low-cost day out', 'What should we do without spending much?', ['Second-hand bookshop', 'Library event', 'Free gallery', 'Picnic', 'Community market', 'Street art walk']],
    ['chores', 'Household chores', 'Which chore gets done first?', ['Laundry', 'Vacuum', 'Wash dishes', 'Change sheets', 'Clean the bathroom', 'Take the bins out']],
    ['go', 'Somewhere to go', 'Where should we go?', ['A park', 'A bakery', 'A lookout', 'A library', 'A market', 'A pub']],
    ['date', 'Date night', 'What should we do for date night?', ['Cook together', 'Dessert out', 'Mini golf', 'Movie night', 'Sunset walk', 'Live music']],
    ['learn', 'Learn something', 'What should I learn next?', ['Basic guitar chords', 'Make fresh pasta', 'Photo composition', 'First-aid basics', 'A language lesson', 'Draw a still life']],
  ]],
  ['quick', 'Quick decisions', [
    ['yes', 'Yes or no', 'Should we do it?', ['Yes', 'No']],
    ['coin', 'Heads or tails', 'Call it!', ['Heads', 'Tails']],
    ['rock-paper-scissors', 'Rock, paper, scissors', 'What should I throw?', ['Rock', 'Paper', 'Scissors']],
    ['time-block', 'Pick a time block', 'How long should we give it?', ['5 minutes', '10 minutes', '15 minutes', '20 minutes', '30 minutes']],
    ['number', 'Pick a number', 'Pick a number from 1 to 10', Array.from({ length: 10 }, (_, i) => String(i + 1))],
    ['first', 'Who goes first?', 'Who goes first?', ['Player one', 'Player two', 'Player three', 'Player four']],
    ['person', 'Pick a person', 'Whose turn is it?', ['Me', 'You', 'The person on my left', 'The person on my right']],
    ['team', 'Pick a team', 'Which team goes first?', ['Red team', 'Blue team', 'Green team', 'Gold team']],
    ['custom', 'Custom wheel', '', []],
  ]],
];

export const spinPresetGroups = groups.map(([id, label, presets]) => ({
  id, label, presets: presets.map(([id, label, question, entries]) => ({ id, label, question, entries })),
}));

export const spinPresetById = Object.fromEntries(spinPresetGroups.flatMap(group => group.presets.map(preset => [preset.id, preset])));

export const spinDefaultPreset = 'fast-food';

/** @param {string} value */
const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, '');
const travelTerms=new Map(trips.map(t=>[t.id,[t.area,'travel holiday trip destinations',...t.places.map(p=>p.start)].join(' ')]));
/** @type {Record<string, string[]>} */
const collections = {
  Travel: ['travel'], 'Local restaurants':['local','food'], 'Food & drink':['food'],
  'Music & playlists':['music'], 'K-pop & Vocaloid':['music','fandom'],
  'Arcade & multiplayer':['games'], 'Games & rhythm':['games','fandom'],
  'Movies & comfort TV':['watch'], 'Movie & TV nights':['watch'],
  'Anime & creative nights':['fandom'], 'Anime & manga':['watch','fandom'],
  'Cartoons & comics':['watch','fandom'], 'Cosplay & conventions':['fandom','creative'],
  'Quick decisions':['quick'], 'Everyday life':['everyday'], 'YouTube & Tech Twitter':['watch'],
};
/** @type {Record<string, string[]>} */
const extraTags = {
  'listening-night':['music'], bookshelf:['everyday'], 'weekend-show':['watch'],
  'trip-food':['food'], 'trip-wonders':['outdoors'], 'trip-islands':['outdoors'],
  'trip-countries':['world'], 'trip-capitals':['world'], 'trip-landmarks':['world'],
  'aux-cord':['travel'], 'sing-along':['music','creative'], 'beat-starter':['creative'],
  'arcade-build':['creative'], 'japan-day':['travel'], 'sketchbook':['creative'],
  'channel-surf':['watch'], 'rabbit-hole':['watch'], 'anime-club':['watch'],
  'hour-outdoors':['outdoors'], weekend:['outdoors'], game:['games'], 'two-player':['games'],
  'party-no-gear':['games'], play:['games'], music:['music'], watch:['watch'], movies:['watch'],
};
export const explorerTags = ['quick','travel','food','local','watch','music','games','creative','fandom','everyday','outdoors','world'];
const wheels = spinPresetGroups.flatMap(group => group.presets
  .filter(preset => preset.entries.length)
  .map(preset => ({ ...preset, group: group.label, tags:[...(collections[group.label]??[]),...(extraTags[preset.id]??[])] })));

export const wheelCount = wheels.length;

/** @param {Pick<typeof wheels[number], "id" | "label" | "question">} wheel @param {string} query */
export function matchingQuestion(wheel, query) {
  const label=fold(wheel.label);
  const terms=fold(query.trim()).replace(/#\w+/g,'').split(/\s+/).filter(term=>term && !label.includes(term));
  if(!terms.length)return wheel.question;
  return Object.values(packQuestions(wheel.id)).find(text=>terms.every(term=>fold(text).includes(term)))??wheel.question;
}

// Keep useful starting points close, regardless of the size of each category.
export const exploreRows = [
  { label: 'Start here', ids: ['dinner', 'today', 'movie-night', 'coin', 'trip-countries', 'aux-cord', 'multiplayer', 'comfort-tv'] },
  { label: 'Quick picks', ids: ['yes', 'coin', 'number', 'first', 'team', 'person', 'time-block', 'rock-paper-scissors'] },
  { label: 'Food', ids: ['fast-food', 'takeaway', 'cook', 'dessert', 'breakfast', 'lunch', 'coffee', 'pantry-dinner'] },
  { label: 'Travel', ids: ['trip-countries','trip-capitals','trip-landmarks','trip-food','trip-wonders','trip-islands','trip-world','trip-australia'] },
  { label: 'Go out', ids: ['low-cost-day', 'weekend', 'date', 'hour-outdoors', 'go', 'trip-perth', 'trip-sydney', 'trip-surf-coast'] },
  { label: 'Stay in', ids: ['two-player', 'tv-night', 'listening-night', 'game', 'party-no-gear', 'movie-mystery', 'cozy-games', 'watch-party'] },
  { label: 'Watch', ids: ['comfort-tv', 'cult-comedy', 'animation-night', 'tech-films', 'anime-club', 'statham', 'channel-surf', 'final-destination'] },
  { label: 'Listen', ids: ['electro', 'aux-cord', 'pop-crossing', 'rap-rotation', 'album-pick', 'bass-lines', 'study-sounds', 'malo'] },
  { label: 'Play', ids: ['multiplayer', 'retro-games', 'roblox', 'quakeworld', 'score-attack', 'two-player', 'rhythm-games', 'cozy-games'] },
  { label: 'Create', ids: ['sketchbook', 'beat-starter', 'arcade-build', 'sing-along', 'cosplay-remix', 'together', 'cosplay-colours', 'learn'] },
  { label: 'Get moving', ids: ['time-block', 'chores', 'learn', 'exercise', 'today', 'hour-outdoors', 'cook', 'weekend'] },
  { label: 'Fandoms', ids: ['chainsaw-man', 'project-sekai', 'kpop', 'cosplay', 'anime-night', 'vocaloid', 'south-park', 'danganronpa'] },
];

const startingOrder = new Set(exploreRows.flatMap(row => row.ids));
/** @type {Record<string, string>} */
const suggestions = {
  'trip-countries': 'country countries random country picker world international vacation bucket list overseas',
  'trip-landmarks': 'world wonders monuments famous locations sightseeing attractions',
  'trip-islands': 'tropical beach getaway island hopping',
  'trip-food': 'street food markets foodie dining culinary',
  'trip-capitals': 'capital cities city break sightseeing',
  'trip-wonders': 'nature waterfalls northern lights national parks hiking',
  'summer-beer': 'aussie australia summer beer beers lager bbq barbecue pale ale craft brews zero',
  bookshelf: 'what should i read books reading list',
  'anime-club': 'what anime should i watch anime manga',
  'retro-games': 'playstation arcade gaming',
  'comfort-tv': 'comfort shows background tv cartoons what should we watch',
  quakeworld: 'quake world qwtf maps tf',
  'bass-lines': 'dnb d&b edm',
  electro: 'edm electro house dnb drum and bass',
  'rap-rotation': 'hip hop rap',
  'beat-starter': 'hip hop music production',
  'sing-along': 'japanese pop jpop kpop',
  'japan-day': 'anime store hopping japanese culture taiko',
  'channel-surf': 'youtube creators programming',
  'aux-cord': 'songs roadtrip playlist',
  coin: 'flip a coin toss a coin coin flip tiebreaker',
  yes: 'yes no maybe should i',
  first: 'who starts pick a player',
  person: 'pick a name random name picker',
  today: 'i am bored im bored boredom nothing to do',
  'low-cost-day': 'something free cheap budget',
  'time-block': 'focus timer procrastinating',
  chores: 'clean house tasks to do list',
  dinner: 'what should i eat what should we eat hungry food tonight',
  'movie-night': 'what should i watch netflix movie film tonight',
  game: 'what should i play games',
  date: 'date ideas couples',
};
const order = [...new Set([...startingOrder, ...wheels.map(wheel => wheel.id)])];
const priority = new Map(order.map((id, index) => [id, index]));
/** @type {Map<string, string>} */
const index = new Map();
/** @param {typeof wheels[number]} wheel */
function searchText(wheel) {
  const cached = index.get(wheel.id);
  if (cached !== undefined) return cached;
  const text = fold([
    wheel.id.replaceAll('-', ' '), wheel.label, wheel.question, wheel.group,
    diningById.get(wheel.id)?.postcode, ...Object.values(packQuestions(wheel.id)),
    travelTerms.get(wheel.id), suggestions[wheel.id], ...wheel.entries,
  ].join(' '));
  index.set(wheel.id, text);
  return text;
}

export function findWheels(query = '', group = '') {
  const wordsAndTags = fold(query.trim()).replace(/[?!]+$/, '').split(/\s+/);
  const tags = wordsAndTags.filter(word=>word.startsWith('#')).map(word=>word.slice(1));
  const needle = wordsAndTags.filter(word=>!word.startsWith('#')).join(' ');
  const terms = needle.split(/\s+/);
  // Match word starts for ordinary words. Retain punctuation in names like K-pop.
  const words = terms.map(term => /^[a-z0-9]+$/.test(term)
    ? new RegExp('(?:^|[^a-z0-9])' + term)
    : null);
  /** @param {typeof wheels[number]} wheel */
  function rank(wheel) {
    const title = fold(wheel.label);
    if (title === needle || wheel.id === needle) return 0;
    const question = fold(wheel.question);
    if (title.startsWith(needle) || question.replace(/[?!]+$/, '') === needle) return 1;
    if (title.includes(needle) || wheel.entries.some(entry => fold(entry) === needle)) return 2;
    if (question.includes(needle) || suggestions[wheel.id]?.includes(needle)) return 3;
    return 4;
  }
  const matches = wheels.filter(wheel => (!group || group === wheel.group) && tags.every(tag=>wheel.tags.includes(tag))
    && (!needle || terms.every((term, i) => words[i] ? words[i].test(searchText(wheel)) : searchText(wheel).includes(term))));
  if ((!needle && group) || matches.length < 2) return matches;
  // Calculate relevance once per match. Priority remains the tie-breaker.
  /** @param {typeof wheels[number]} wheel */
  const position = wheel => priority.get(wheel.id) ?? priority.size;
  if (!needle) return matches.sort((a,b) => position(a) - position(b));
  return matches.map(wheel => ({ wheel, rank: rank(wheel) }))
    .sort((a, b) => a.rank - b.rank || position(a.wheel) - position(b.wheel))
    .map(match => match.wheel);
}
