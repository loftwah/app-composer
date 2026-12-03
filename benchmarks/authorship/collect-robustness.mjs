import { createHash } from 'node:crypto';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';

const read = (name) => readFile(new URL(name, import.meta.url));
const sha = (value) => createHash('sha256').update(value).digest('hex');
const words = (text) => text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
const protocolBytes = await read('./robustness-protocol.json');
const protocol = JSON.parse(protocolBytes);
const source = await read('./corpus.json');
const { generator } = JSON.parse(await read('./pilot.json'));
const [output] = process.argv.slice(2);
if (!output) throw Error('Supply a new private output path');
if (sha(source) !== protocol.sourceCorpusSha256) throw Error('Frozen corpus differs');

const ollama = 'http://127.0.0.1:11434';
async function request(path, body) {
  const response = await fetch(`${ollama}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(240_000),
  });
  if (!response.ok) throw Error(`Local Ollama returned HTTP ${response.status}`);
  return response.json();
}
const version = (await request('/api/version')).version;
const pinned = (await request('/api/tags')).models.find(({ name }) => name === generator.model);
if (pinned?.digest !== generator.digest) throw Error('Pinned local generator unavailable');

const drafts = JSON.parse(source).records.filter(({ arm }) => arm === 'draft');
if (drafts.length !== 4) throw Error('Expected four original draft families');
const journal = output + '.attempts.jsonl';
await writeFile(journal, '', { flag: 'wx' });
const append = (event) => appendFile(journal, JSON.stringify({ at: new Date().toISOString(), ...event }) + '\n');
async function generate(draft, method, context) {
  const prompt = `${protocol.arms[method]}\n\n${context}`;
  await append({ event: 'start', pair: draft.pair, method, promptSha256: sha(prompt) });
  const started = performance.now();
  try {
    const result = await request('/api/generate', {
      model: generator.model, prompt, stream: false, think: false,
      options: generator.options, keep_alive: '4m',
    });
    const text = result.response?.normalize('NFC').trim();
    if (!result.done || !text) throw Error('Generator returned no complete response');
    const step = {
      method, text, prompt, sha256: sha(text), words: words(text),
      elapsedMs: Math.round(performance.now() - started),
      stopReason: result.done_reason, recordedAt: result.created_at,
      inputTokens: result.prompt_eval_count, outputTokens: result.eval_count,
    };
    await append({ event: 'generated', pair: draft.pair, ...step });
    return step;
  } catch (error) {
    await append({ event: 'failed', pair: draft.pair, method, error: String(error) });
    throw error;
  }
}
const records = [];
for (const draft of drafts) {
  const [voice, notes] = await Promise.all([
    generate(draft, 'voice', draft.text),
    generate(draft, 'extract', draft.text),
  ]);
  const reconstruct = await generate(draft, 'reconstruct', notes.text);
  for (const step of [voice, reconstruct]) {
    records.push({
      id: `${draft.pair}-${step.method}`, pair: draft.pair, arm: step.method,
      parent: draft.id, parentSha256: draft.sha256, origin: 'AI', rights: 'Generated fictional research fixture, CC0 dedication',
      ...step,
      ...(step.method === 'reconstruct' ? { reconstructionNotes: notes } : {}),
    });
  }
  process.stderr.write(`Collected two rewrites for ${draft.pair}\n`);
}
await writeFile(output, JSON.stringify({
  schema: 'composer/authorship-robustness-corpus/1',
  edition: protocol.edition, split: protocol.split,
  sourceCorpusSha256: protocol.sourceCorpusSha256, protocolSha256: sha(protocolBytes),
  generator: { model: generator.model, digest: generator.digest, ollamaVersion: version, options: generator.options },
  records,
}, null, 2) + '\n', { flag: 'wx' });
