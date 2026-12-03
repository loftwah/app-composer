import { createHash } from 'node:crypto';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

const protocol = JSON.parse(await readFile(new URL('./pilot.json', import.meta.url)));
const [sourceDir, output] = process.argv.slice(2);
if (!sourceDir || !output) throw Error('Usage: node collect.mjs SOURCE_DIR NEW_CORPUS.json');

const sha = (value) => createHash('sha256').update(value).digest('hex');
const words = (value) => value.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
const generator = protocol.generator;
const ollama = 'http://127.0.0.1:11434';
const json = async (route, request) => {
  const response = await fetch(ollama + route, { ...request, signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw Error(`Local Ollama ${route} returned HTTP ${response.status}`);
  return response.json();
};
const version = (await json('/api/version')).version;
const model = (await json('/api/tags')).models.find(({ name }) => name === generator.model);
if (model?.digest !== generator.digest) throw Error('The pinned local model is unavailable');

const texts = await Promise.all(protocol.pairs.map(async (pair) => {
  const source = await readFile(join(sourceDir, pair.ebook + '.txt'));
  const provenance = await readFile(join(sourceDir, pair.ebook + '.url'), 'utf8');
  const prose = source.toString('utf8').normalize('NFC').replace(/\s+/gu, ' ');
  const start = prose.indexOf(pair.anchor);
  if (start === -1) throw Error(`Opening anchor missing for ${pair.id}`);
  const anchorText = prose.slice(start);
  const sentences = new Intl.Segmenter('en', { granularity: 'sentence' }).segment(anchorText);
  let excerpt = '';
  for (const { segment } of sentences) {
    excerpt += segment;
    if (words(excerpt) >= 150) break;
  }
  if (words(excerpt) < 150 || words(excerpt) > 240) throw Error(`Historical excerpt outside window for ${pair.id}`);
  return { pair, source: provenance.trim(), sourceSha256: sha(source), text: excerpt.trim() };
}));

const prompt = async (input) => {
  const start = performance.now();
  const result = await json('/api/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: generator.model, prompt: input, stream: false, think: false,
      options: generator.options, keep_alive: '1m',
    }),
  });
  if (!result.done || !result.response?.trim()) throw Error('Local generation returned no complete prose');
  return {
    text: result.response.trim().normalize('NFC'),
    prompt: input,
    promptSha256: sha(input),
    recordedAt: result.created_at,
    stopReason: result.done_reason,
    inputTokens: result.prompt_eval_count,
    outputTokens: result.eval_count,
    elapsedMs: Math.round(performance.now() - start),
  };
};

const attempts = output + '.attempts.jsonl';
await writeFile(attempts, '', { flag: 'wx' });
const event = (value) => appendFile(attempts, JSON.stringify(value) + '\n');
const records = [];
const record = async (pair, arm, data) => {
  const row = {
    id: `${pair.id}-${arm}`, pair: pair.id, arm,
    words: words(data.text), sha256: sha(data.text), ...data,
  };
  records.push(row);
  await event({ status: 'collected', ...row });
};
const generate = async (pair, arm, input) => {
  await event({ status: 'started', pair: pair.id, arm, prompt: input, at: new Date().toISOString() });
  try {
    return await prompt(input);
  } catch (error) {
    await event({ status: 'failed', pair: pair.id, arm, error: String(error) });
    throw error;
  }
};
for (const { pair, source, sourceSha256, text } of texts) {
  await record(pair, 'human', {
    text, author: pair.author, title: pair.title, workFirstPublished: pair.year,
    source, sourceSha256, rights: 'Original public-domain text, USA and Australia',
  });
  const draft = await generate(pair, 'draft', `${generator.draftInstruction}\n\nBrief: ${pair.brief}`);
  await record(pair, 'draft', { ...draft, rights: 'Newly generated research fixture, CC0 dedication' });
  const edit = await generate(pair, 'edit', `${generator.editInstruction}\n\nPassage:\n${draft.text}`);
  await record(pair, 'edit', {
    ...edit, parent: `${pair.id}-draft`, parentSha256: sha(draft.text),
    rights: 'Newly generated research fixture, CC0 dedication',
  });
  process.stderr.write(`Collected all three arms for ${pair.id}\n`);
}

if (new Set(records.map(({ sha256 }) => sha256)).size !== records.length) {
  throw Error('An exact duplicate requires disposition before scoring');
}
await writeFile(output, JSON.stringify({
  schema: 'composer/authorship-corpus/1', edition: protocol.edition, split: 'development',
  recordedAt: new Date().toISOString(), generator: { ...generator, ollamaVersion: version },
  providerCharges: 0, records,
}, null, 2) + '\n', { flag: 'wx' });
