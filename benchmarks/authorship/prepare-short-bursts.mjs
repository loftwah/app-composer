import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const local = (name) => new URL(name, import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const source = await readFile(local('audit-1-corpus.json'));
const sourceHash = digest(source);
if (sourceHash !== (await readFile(local('audit-1.sha256'), 'utf8')).trim()) throw Error('Audit source pin mismatch');
const { records: audit } = JSON.parse(source);
const archived = new Map(audit.filter(({ frame }) => frame === 'research').map((row) => [row.id, row]));
const words = (text) => text.trim().split(/\s+/u);
const rank = (seed, id) => digest(`${seed}:${id}`);
const families = audit.filter((row) => row.arm === 'draft' && words(row.text).length >= 150
  && words(archived.get(row.pair).text).length >= 150)
  .sort((left, right) => rank('maestro-burst-families-v1', left.pair)
    .localeCompare(rank('maestro-burst-families-v1', right.pair))).slice(0, 8);
if (families.length !== 8) throw Error('Expected eight eligible families');

const slices = { prefix55: [0, 55], first75: [0, 75], second75: [75, 150], joined150: [0, 150] };
const records = families.flatMap((draft) => [archived.get(draft.pair), draft].flatMap((parent) =>
  Object.entries(slices).map(([condition, [start, end]]) => {
    const text = words(parent.text).slice(start, end).join(' ');
    return {
      id: `${parent.id}-${condition}`, parent: parent.id, pair: draft.pair, origin: parent.origin,
      condition, parentSha256: parent.sha256, words: end - start, text, sha256: digest(text),
      ...(parent.source ? { attribution: parent.source } : { generator: parent.model }),
    };
  }))).sort((left, right) =>
  rank('maestro-burst-order-v1', left.id).localeCompare(rank('maestro-burst-order-v1', right.id)));
if (new Set(records.map(({ sha256 }) => sha256)).size !== 64) throw Error('Expected 64 distinct submissions');
const payload = JSON.stringify({
  schema: 1, sourceHash, protocolSha256: digest(await readFile(local('short-bursts-protocol.md'))), records,
}, null, 2) + '\n';
await writeFile(local('short-bursts-corpus.json'), payload);
await writeFile(local('short-bursts.sha256'), digest(payload) + '\n');
