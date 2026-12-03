import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const local = (name) => new URL(name, import.meta.url);
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const source = await readFile(local('audit-1-corpus.json'));
const sourceHash = sha(source);
if (sourceHash !== (await readFile(local('audit-1.sha256'), 'utf8')).trim()) throw Error('Audit 1 corpus pin changed');

const { records: audit } = JSON.parse(source);
const archived = new Map(audit.filter(({ frame }) => frame === 'research').map((row) => [row.id, row]));
const prior = JSON.parse(await readFile(local('stress-dose-corpus.json')));
const priorHashes = new Map(prior.records.map((row) => [row.sha256, row.id]));
const drafts = audit.filter(({ arm }) => arm === 'draft');
if (drafts.length !== 17 || new Set(drafts.map(({ pair }) => pair)).size !== 17) throw Error('Expected 17 source families');

const records = [];
for (const draft of drafts) {
  const human = archived.get(draft.pair);
  const archivalWords = human.text.trim().split(/\s+/u);
  const generatedWords = draft.text.trim().split(/\s+/u);
  for (const words of [140, 180]) {
    for (const share of [10, 25]) {
      const aiWords = words * share / 100;
      if (archivalWords.length < words - aiWords || generatedWords.length < aiWords) throw Error(draft.pair);
      const h = archivalWords.slice(0, words - aiWords).join(' ');
      const a = generatedWords.slice(0, aiWords).join(' ');
      for (const position of ['first', 'last']) {
        const text = (position === 'first' ? [a, h] : [h, a]).join('\n\n');
        const sha256 = sha(text);
        const from = position === 'first' ? 0 : h.length + 2;
        records.push({
          id: `${draft.pair}-n${words}-p${share}-${position}`, pair: draft.pair, words, share, aiWords, position, text, sha256,
          priorId: priorHashes.get(sha256) ?? null, aiSpanUtf16: [from, from + a.length],
          attribution: human.source, parents: { human: human.id, draft: draft.id, generator: draft.model },
        });
      }
    }
  }
}
records.sort((a, b) => sha(`maestro-position-context-v1:${a.id}`).localeCompare(sha(`maestro-position-context-v1:${b.id}`)));
if (new Set(records.map((row) => row.sha256)).size !== 136 || records.filter((row) => row.priorId).length !== 34) {
  throw Error('Expected 136 distinct submissions and 34 exact historical repeats');
}
const output = JSON.stringify({
  schema: 1, edition: 'position-context-1', sourceHash,
  protocolSha256: sha(await readFile(local('position-context-protocol.md'))), records,
}, null, 2) + '\n';
await writeFile(local('position-context-corpus.json'), output);
await writeFile(local('position-context.sha256'), sha(output) + '\n');
