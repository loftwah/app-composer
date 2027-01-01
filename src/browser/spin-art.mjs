import {trips} from '../lib/spin-travel.mjs';
import { dining } from '../lib/spin-dining.mjs';
const brandLabels = {
  mcdonalds: ['Maccas', 'McDonald’s', 'McDonalds Australia', 'Maccas Australia'],
  hungryjacks: ['Hungry Jack’s', 'HJs'],
  kfc: ['KFC', 'Kentucky Fried Chicken'],
  carlsjr: ['Carl’s Jr.', 'Carls Jr', 'CarlsJr'],
  gyg: ['Guzman y Gomez', 'GYG'],
  subway: ['Subway'], nandos: ['Nando’s'], schnitz: ['Schnitz'],
  burgerking: ['Burger King'], tacobell: ['Taco Bell'], starbucks: ['Starbucks'],
  ubereats: ['Uber Eats', 'UberEats'], doordash: ['DoorDash'], deliveroo: ['Deliveroo'],
  aldisud: ['ALDI'], ikea: ['IKEA'],
  spotify: ['Spotify'], applemusic: ['Apple Music'], bandcamp: ['Bandcamp'],
  soundcloud: ['SoundCloud'], netflix: ['Netflix'], youtube: ['YouTube'],
  youtubemusic: ['YouTube Music'], twitch: ['Twitch'],
};
const rasterMarks = new Set(['carlsjr', 'gyg', 'schnitz', 'nandos', 'subway']);
const choicesByIcon = {
  zap: ['Power','Rin','Kagamine Rin','Akito Shinonome','Yunah','Misato Katsuragi','Ibuki Mioda'],
  dog: ['Pochita','Denji','Galgali','DJ'],
  cat: ['Meowy','Crambon','Haerin','Kyo','Moka','Natsuki'],
  fox: ['Aki Hayakawa','Fox Devil','Kurama'],
  eye: ['Makima','Future Devil','Kyoko Kirigiri','Mafuyu Asahina','Shinji Ikari','Yoru','Hikaru Indo'],
  candy: ['Kobeni Higashiyama','Mizi','Hanni','Emu Otori','Chihiro Fujisaki','Sayori'],
  shell: ['Beam','Fish Devil','Sea Cucumber Devil','Sua','Nagisa Momoe'],
  ghost: ['Himeno','Ghost Devil','Ryuk','Rem','Evil Morty','Kyubey','Gwen'],
  feather: ['Angel','Angel Devil','Luka','Homura Akemi','Ivan','Danielle','Yuri'],
  cherry: ['Asa Mitaka','Madoka Kaname','Misa Amane','Wonhee','Minori Hanasato','Monika','Sakura Ogami'],
  moon: ['Kishibe','Darkness Devil','Nayuta','L','Yoshiki Tsujinaka','Rei Ayanami','Minju'],
  mic: ['Hatsune Miku','MEIKO','KAITO','Till','Hyuna','Nana Osaki','Megurine Luka','Kagamine Len','Minji','Scott Pilgrim','Reira','Tsukasa Tenma'],
  sparkles: ['Mami Tomoe','Hyein','Iroha','Ramona Flowers','Sayaka Miki','Kyoko Sakura','Makoto Naegi','Mizuki Akiyama'],

  ...brandLabels,
  drumstick: ['Charcoal chicken', 'Chicken and chips', 'Pub parma', 'Kebabs'],
  utensils: ['HSP', 'Mexican', 'Tacos'],
  pizza: ['Pizza', 'Veggie pizza'],
  hamburger: ['Burgers', 'Local burger shop'],
  sandwich: ['Bánh mì', 'Tofu bánh mì', 'Toastie', 'Loaded toastie', 'Wrap', 'Falafel wrap', 'Picnic'],
  fish: ['Fish and chips', 'Sushi', 'Sushi rolls'],
  salad: ['Salad bowl', 'Roast vegetables and couscous'],
  soup: ['Chinese', 'Thai', 'Japanese', 'Vietnamese', 'Indian', 'Soup', 'Miso noodles', 'Mushroom ramen', 'Dumplings', 'Veggie dumplings'],
  bean: ['Bean tacos', 'Chana masala', 'Chickpea curry'],
  'cooking-pot': ['Pesto pasta', 'Cook at home', 'Cook together', 'Egg fried rice', 'Stir-fry', 'Tray bake', 'Fried rice'],
  coffee: ['Reze','Rie Kurebayashi','Nana Komatsu','Flat white', 'Long black', 'Cappuccino', 'Iced latte', 'Piccolo', 'Cold brew'],
  brain: ['Codenames', 'Twenty questions', 'Categories'],
  flag: ['Mario Kart', 'Racing'],
  'gamepad-2': ['Jackbox', 'Overcooked 2', 'It Takes Two', 'Co-op adventure', 'Platformer'],
  'chess-knight': ['Chess', 'Strategy'],
  drama: ['Charades', 'Comedy special', 'Community theatre'],
  layers: ['Uno', 'Patchwork', 'Carcassonne'],
  'messages-square': ['Would you rather', 'Two truths and a lie', 'Call a friend'],
  headphones: ['Name that tune', 'Hip hop', 'Soul', 'House', 'Jazz', 'Indie rock', 'Drum and bass', 'Funk', 'Ambient', 'Make a playlist', 'Play a whole album', 'Trade three songs each', 'Find a local artist', 'Make a two-sided mix'],
  clapperboard: ['A short film', 'An old favourite', 'A new series', 'A documentary', 'Cinema', 'Movie night'],
  'shopping-basket': ['Farmers market', 'A market', 'Community market'],
  mountain: ['Day hike', 'A lookout', 'Creek walk', 'Rock'],
  shirt: ['Op shop', 'Laundry', 'Fold one basket'],
  sprout: ['Garden', 'Botanic gardens'],
  dices: ['Board games'],
  bike: ['Bike ride', 'Bike path'],
  'waves-horizontal': ['Swim', 'Beach walk'],
  trees: ['A park', 'Dog park'],
  'book-open': ['Read a chapter', 'Visit the library', 'A library', 'Library event', 'Second-hand bookshop', 'Paper'],
  camera: ['Take a photo walk', 'Photo composition', 'Street art walk'],
  'map-pin': ['Outdoor court', 'Free gallery'],
  check: ['Yes'],
  'circle-x': ['No'],
  scissors: ['Scissors'],
};
/** @param {string} label */
const normalize = label => label?.toLowerCase().replace(/[’']/g, '').trim().replace(/\s+/g, ' ');
const choiceIcons = new Map(Object.entries(choicesByIcon).flatMap(([icon, labels]) =>
  labels.map(label => [normalize(label), icon]),
));
for(const place of dining) for(const {name,kind} of place.venues) choiceIcons.set(normalize(name),kind);
for(const trip of trips)for(const place of trip.places)if(!choiceIcons.has(normalize(place.name)))choiceIcons.set(normalize(place.name),place.icon);
/** @type {Map<string, {image?: HTMLImageElement, ready: Promise<void>}>} */
const images = new Map();

/** @param {string} label */
const lookup = label => choiceIcons.get(normalize(label));
/** @param {string} name */
const iconUrl = name => `/spin-brand/choices/${name}.${rasterMarks.has(name) ? 'png' : 'svg'}`;

/** @param {string} label */
export function isSpinBrand(label) {
  const name = lookup(label);
  return name !== undefined && Object.hasOwn(brandLabels, name);
}

/** @param {string} label */
export function spinChoiceIconUrl(label) {
  const name = lookup(label);
  return name ? iconUrl(name) : '';
}

/** @param {string} label */
export function spinChoiceIcon(label) {
  const name = lookup(label);
  return name ? images.get(name)?.image : undefined;
}

/** @param {string[]} labels */
export function loadSpinChoiceIcons(labels) {

  const names = new Set(labels.map(lookup).filter(name => name !== undefined));
  const pending = [];
  for (const name of names) {
    let entry = images.get(name);
    if (!entry) {
      const image = new Image();
      image.src = iconUrl(name);
      /** @type {{image?: HTMLImageElement, ready: Promise<void>}} */
      const loading = {
        ready: image.decode().then(() => { loading.image = image; }).catch(() => { images.delete(name); }),
      };
      images.set(name, loading);
      entry = loading;
    }
    if (!entry.image) pending.push(entry.ready);
  }
  return pending.length ? Promise.all(pending) : null;
}
