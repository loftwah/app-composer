// Root Hz, decay, drive, metal brightness, tempo and sixteenth swing.
export const kits = {
  'Night Bus': [null, null, null, null, 142, 0.12],
  'Block Party': [null, null, null, null, 106, 0.24],
  'Jazz Club': [null, null, null, null, 104, 0.32],
  'Tape Room': [null, null, null, null, 86, 0.21],
  Carnival: [null, null, null, null, 122, 0.1],
  Stomp: [null, null, null, null, 98, 0.08],
  'Boom Bap': [65, 0.83, 2, 0.65, 92, 0.16],
  Trap: [44, 1.35, 1.4, 1, 140, 0],
  'Acid House': [55, 0.98, 2.4, 0.95, 124, 0.09],
  Warehouse: [49, 1.28, 5, 0.78, 135, 0],
  Jungle: [73, 0.7, 2.7, 1.14, 168, 0.06],
  'Dusty Vinyl': [58, 0.78, 1.65, 0.39, 82, 0.23],
  'Miami Bass': [41, 1.65, 1.45, 1.2, 128, 0.05],
  'UK Garage': [62, 0.73, 1.25, 0.91, 132, 0.27],
  'Bit Crush': [82, 0.56, 3, 0.6, 115, 0],
  'Dub Space': [46, 1.48, 1.15, 0.47, 74, 0.15],
  'Neon Disco': [69, 1.06, 1.85, 1.3, 118, 0.07],
  Hardcore: [52, 1.1, 9, 1.08, 178, 0],
  'Found Rhythm': [60, 0.95, 1.6, 0.7, 83, 0.18],
};
// Display names only. Session keys and sample credits stay independent.
export const grooveNames = {
  'Night Bus': 'Central Heating',
  'Block Party': 'Grandmaster Flash Drive',
  'Jazz Club': 'Miles Mayonnaise',
  'Tape Room': 'J Dilla Pickle',
  Carnival: 'Bad Bunnings',
  Stomp: 'The Black Eyed Knees',
  'Boom Bap': 'Wu-Tang Clam',
  Trap: 'A$AP Rocky Road',
  'Acid House': 'Fatboy Slim Dusty',
  Warehouse: 'Carl Crocs',
  Jungle: 'Roni Supersize',
  'Dusty Vinyl': 'MF BROOM',
  'Miami Bass': '2 Live Croutons',
  'UK Garage': 'Craig David Attenborough',
  'Bit Crush': 'Aphex Twin Pack',
  'Dub Space': 'Lee Scratch ’n’ Sniff',
  'Neon Disco': 'The Brie Gees',
  Hardcore: 'Gabber Streisand',
  'Found Rhythm': 'Questlove Laundry',
};

const names = [
  'Kick',
  'Snare',
  'Hi-hat',
  'Open hat',
  'Clap',
  'Rim',
  'Sub',
  'Crash',
  'High tom',
  'Mid tom',
  'Floor tom',
  'Shaker',
  'Clave',
  'Bell',
  'Ride',
  'Zap',
];
const categories = [
  'kick',
  'snare',
  'hat',
  'open-hat',
  'clap',
  'rim',
  'bass',
  'crash',
  'tom',
  'tom',
  'tom',
  'shaker',
  'clave',
  'bell',
  'ride',
  'fx',
];
/** @type {Partial<Record<keyof typeof kits, string[]>>} */
export const kitTitles = {
  'Found Rhythm': [
    'Washer thump',
    'Ball bounce',
    'Clipper snap',
    'Chain swish',
    'Dryer clunk',
    'Spoon tick',
    'Spin thump',
    'Tote zip',
    'Pot lid',
    'Kettle lid',
    'Detergent box',
    'Coin rattle',
    'Scissors snip',
    'Door bell',
    'Fence rattle',
    'Chair pump',
  ],
};
const lengths = [510, 310, 82, 480, 295, 135, 920, 1150, 280, 350, 450, 129, 112, 415, 730, 320];
/** @type {Partial<Record<keyof typeof kits, number[]>>} */
const kitLengths = {
  'Found Rhythm': [560, 420, 130, 620, 480, 180, 900, 520, 380, 460, 560, 420, 160, 700, 620, 420],
};
/** @template T
 * @param {keyof typeof kits} kit
 * @param {readonly T[]} [samples]
 */
export function kitPads(kit, samples = []) {
  const [, decay] = kits[kit];
  const titles = kitTitles[kit] ?? names;
  const sizes = kitLengths[kit] ?? lengths;
  return titles.map(
    (title, drum) =>
      samples[drum] ?? {
        id: kit.toLowerCase().replaceAll(' ', '-') + '-' + drum,
        kit,
        drum,
        title,
        ms: Math.max(65, Math.round(sizes[drum] * (decay ?? 0))),
        category: categories[drum],
        ...(drum === 2 || drum === 3 ? { choke: 'hat' } : {}),
      },
  );
}
