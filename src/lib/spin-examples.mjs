export const spinExamples = Object.freeze({
  'any-choice-demo': 'Spin demo draw',
  'taste-cloud': 'Takeaway ideas demo draw',
  takeaway: 'Australian takeaway',
  'share-draw': 'First Share film draw',
  'editor-draw': 'Choice editor demo draw',
  'game-night': 'Game night',
  'moss-workshop': 'Moss workshop draw',
  coin: 'Heads or tails',
});

const loaders = {
  'any-choice-demo': () => import('../data/spin-examples/any-choice-demo.json', { with: { type: 'json' } }),
  'taste-cloud': () => import('../data/spin-examples/taste-cloud.json', { with: { type: 'json' } }),
  'editor-draw': () => import('../data/spin-examples/editor-draw.json', { with: { type: 'json' } }),
  'share-draw': () => import('../data/spin-examples/share-draw.json', { with: { type: 'json' } }),
  takeaway: () => import('../data/spin-examples/takeaway.json', { with: { type: 'json' } }),
  'game-night': () => import('../data/spin-examples/game-night.json', { with: { type: 'json' } }),
  'moss-workshop': () => import('../data/spin-examples/moss-workshop.json', { with: { type: 'json' } }),
  coin: () => import('../data/spin-examples/coin.json', { with: { type: 'json' } }),
};

export async function readSpinExample(key) {
  if (!Object.hasOwn(loaders, key)) return null;
  if (import.meta.env?.DEV) {
    const examples = import.meta.glob('../data/spin-examples/*.json', { import: 'default' });
    return examples['../data/spin-examples/' + key + '.json']();
  }
  return (await loaders[key]()).default;
}
