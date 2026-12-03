import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const local = (name) => new URL(name, import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const source = await readFile(local('audit-1-corpus.json'));
const sourceHash = digest(source);
if (sourceHash !== (await readFile(local('audit-1.sha256'), 'utf8')).trim()) {
  throw Error('The audit 1 corpus differs from its pin');
}

const { records: audit } = JSON.parse(source);
const archived = new Map(audit.filter(({ frame }) => frame === 'research').map((row) => [row.id, row]));
const rank = (seed, id) => digest(`${seed}:${id}`);
const drafts = audit.filter(({ arm }) => arm === 'draft').sort((left, right) =>
  rank('maestro-dose-position-v1', left.pair).localeCompare(rank('maestro-dose-position-v1', right.pair)));
if (drafts.length !== 17 || new Set(drafts.map(({ pair }) => pair)).size !== drafts.length) {
  throw Error('Expected the 17 independent draft families from audit 1');
}

const totalWords = 140;
const doses = [0, 14, 35, 70, 105, 126, 140];
const records = drafts.flatMap((draft, index) => {
  const human = archived.get(draft.pair);
  const humanTokens = human.text.trim().split(/\s+/u);
  const draftTokens = draft.text.trim().split(/\s+/u);
  if (Math.min(humanTokens.length, draftTokens.length) < totalWords) {
    throw Error(`Insufficient source words for ${draft.pair}`);
  }
  return doses.map((aiWords, doseIndex) => {
    const humanText = humanTokens.slice(0, totalWords - aiWords).join(' ');
    const draftText = draftTokens.slice(0, aiWords).join(' ');
    const aiFirst = (index + doseIndex) % 2 === 0;
    const pieces = aiFirst ? [draftText, humanText] : [humanText, draftText];
    const text = pieces.filter(Boolean).join('\n\n');
    const aiOffset = aiFirst || !humanText ? 0 : humanText.length + 2;
    return {
      id: `${draft.pair}-dose-${aiWords}`, pair: draft.pair, domain: draft.domain,
      words: totalWords, text, sha256: digest(text),
      aiWords, knownAiWordFraction: aiWords / totalWords,
      knownAiCharacterFraction: [...draftText].length / [...text].length,
      aiPosition: !humanText || !draftText ? null : aiFirst ? 'first' : 'last',
      aiSpanUtf16: aiWords ? [aiOffset, aiOffset + draftText.length] : null,
      parents: { human: human.id, draft: draft.id, generator: draft.model },
      attribution: humanText ? human.source : null,
    };
  });
}).sort((left, right) =>
  rank('maestro-dose-submissions-v1', left.id).localeCompare(rank('maestro-dose-submissions-v1', right.id)));
if (new Set(records.map(({ sha256 }) => sha256)).size !== records.length) throw Error('Stress inputs must be unique');
const output = JSON.stringify({
  schema: 1, edition: 'stress-dose-1', sourceHash,
  protocolSha256: digest(await readFile(local('stress-dose-protocol.md'))),
  records,
}, null, 2) + '\n';
await writeFile(local('stress-dose-corpus.json'), output);
await writeFile(local('stress-dose.sha256'), digest(output) + '\n');
