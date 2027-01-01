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

function knownExample(key: unknown): key is keyof typeof spinExamples {
  return typeof key === 'string' && Object.hasOwn(spinExamples, key);
}

export function spinExampleFrom(params: URLSearchParams) {
  const keys = params.getAll('example');
  return !params.has('session') && keys.length === 1 && knownExample(keys[0]) ? keys[0] : '';
}

export async function readSpinExample(key: unknown): Promise<unknown> {
  if (!knownExample(key)) return null;
  if (import.meta.env) {
    const files = import.meta.glob('../data/spin-examples/*.json', { import: 'default' });
    return files[`../data/spin-examples/${key}.json`]();
  }
  return (await import(`../data/spin-examples/${key}.json`, { with: { type: 'json' } })).default;
}
