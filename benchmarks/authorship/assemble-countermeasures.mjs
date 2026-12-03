import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const [rewrites, controls, output, pin] = process.argv.slice(2);
if (!rewrites || !controls || !output || !pin) throw Error('Supply rewrites, controls, a new corpus and a new pin');
const hash = (value) => createHash('sha256').update(value).digest('hex');
const originalBytes = await readFile(new URL('./corpus.json', import.meta.url));
const originals = new Map(JSON.parse(originalBytes).records.map((row) => [row.id, row]));
const registered = hash(await readFile(new URL('./robustness-protocol.json', import.meta.url)));
const generated = JSON.parse(await readFile(rewrites));
const comparison = JSON.parse(await readFile(controls));
if (
  generated.sourceCorpusSha256 !== hash(originalBytes) ||
  comparison.sourceCorpusSha256 !== hash(originalBytes) ||
  generated.protocolSha256 !== registered ||
  generated.records.length !== 8 || comparison.records.length !== 8
) throw Error('Unexpected corpus lineage or control count');

const records = [...generated.records, ...comparison.records];
for (const row of records) {
  const parent = originals.get(row.parent);
  if (!parent || parent.sha256 !== row.parentSha256 || hash(row.text) !== row.sha256) {
    throw Error(`Wrong source lineage for ${row.id}`);
  }
  if (row.words < 50 || row.words > 950) throw Error(`Unsupported input length for ${row.id}`);
}
if (new Set(records.map(({ id }) => id)).size !== 16 || new Set(records.map(({ sha256 }) => sha256)).size !== 16) {
  throw Error('Duplicate record or text bytes');
}
const corpus = JSON.stringify({
  schema: 'composer/authorship-countermeasure-corpus/1',
  edition: 'countermeasure-1',
  split: 'development',
  sourceCorpusSha256: hash(originalBytes),
  protocolSha256: registered,
  generator: generated.generator,
  controls: comparison.selection,
  records,
}, null, 2) + '\n';
await writeFile(output, corpus, { flag: 'wx' });
await writeFile(pin, hash(corpus) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ documents: records.length, sha256: hash(corpus) }));
