import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [sourceDir, output] = process.argv.slice(2);
if (!sourceDir || !output) throw Error('Supply pinned source directory and a new output path');
const corpusBytes = await readFile(new URL('./corpus.json', import.meta.url));
const { records } = JSON.parse(corpusBytes);
const { pairs } = JSON.parse(await readFile(new URL('./pilot.json', import.meta.url)));
const sha = (value) => createHash('sha256').update(value).digest('hex');
const words = (text) => text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
const sentence = new Intl.Segmenter('en', { granularity: 'sentence' });
const controls = [];

for (const pair of pairs) {
  const draft = records.find(({ id }) => id === pair.id + '-draft');
  const original = records.find(({ id }) => id === pair.id + '-human');
  if (!draft || !original) throw Error(`Missing development records for ${pair.id}`);
  const reflowed = draft.text.replace(/\s*\n\s*/gu, ' ');
  if (reflowed === draft.text || reflowed.replace(/\s+/gu, ' ') !== draft.text.replace(/\s+/gu, ' ')) {
    throw Error(`Invalid reflow for ${pair.id}`);
  }
  controls.push({
    id: pair.id + '-reflow', pair: pair.id, arm: 'reflow', origin: 'AI', text: reflowed,
    sha256: sha(reflowed), words: words(reflowed), parent: draft.id, parentSha256: draft.sha256,
    rights: draft.rights,
  });
  const source = await readFile(join(sourceDir, pair.id + '.txt'));
  if (sha(source) !== original.sourceSha256) throw Error(`Source edition changed for ${pair.id}`);
  const raw = source.toString('utf8');
  const escape = (token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const anchor = new RegExp(pair.anchor.split(/\s+/u).map(escape).join('\\s+'), 'u');
  const begin = raw.search(anchor);
  if (begin < 0) throw Error(`Source anchor missing for ${pair.id}`);
  let long = '';
  for (const { segment } of sentence.segment(raw.slice(begin))) {
    long += segment;
    if (words(long) >= 750) break;
  }
  const text = long.trimEnd();
  if (words(text) < 750 || words(text) > 950 || !raw.includes(text)) throw Error(`Unexpected long window for ${pair.id}`);
  controls.push({
    id: pair.id + '-long', pair: pair.id, arm: 'long', origin: 'Human', text,
    sha256: sha(text), words: words(text), source: original.source, sourceSha256: original.sourceSha256,
    author: original.author, title: original.title, workFirstPublished: original.workFirstPublished,
    parent: original.id, parentSha256: original.sha256, rights: original.rights,
  });
}

await writeFile(output, JSON.stringify({
  schema: 'composer/authorship-rewrite-controls/1',
  selection: 'All four development families. Replace only line breaks in AI drafts. Take a raw contiguous window from the same pinned human edition until the first whole sentence at or over 750 words.',
  sourceCorpusSha256: sha(corpusBytes), records: controls,
}, null, 2) + '\n', { flag: 'wx' });
