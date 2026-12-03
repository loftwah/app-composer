import { createHash } from 'node:crypto';
import { appendFile, readFile, writeFile } from 'node:fs/promises';

const protocolBytes = await readFile(new URL('audit-1-protocol.json', import.meta.url));
const protocol = JSON.parse(protocolBytes);
const sha = (value) => createHash('sha256').update(value).digest('hex');
const words = (value) => value.trim().split(/\s+/u).length;
const canonical = (value) => value.trim().replace(/\s+/gu, ' ').normalize('NFC');
const rank = (rows, seed) => [...rows].sort((a, b) => sha(seed + a.id).localeCompare(sha(seed + b.id)));
const generatedRights = 'Fictional English research fixture, CC0 dedication';

async function historical(path, frame, expected) {
  const bytes = await readFile(path);
  const { candidates } = JSON.parse(bytes);
  if (candidates.length !== expected) throw Error(`Expected ${expected} ${frame} excerpts`);
  const ids = new Set();
  const authors = new Set();
  return {
    sourceManifestSha256: sha(bytes),
    records: candidates.map(({ text, ...source }) => {
      const id = source.id;
      const primaryAuthor = canonical(typeof source.authors[0] === 'string'
        ? source.authors[0] : Object.values(source.authors[0]).join(' ')).toLowerCase();
      const size = words(text);
      if (!/^[a-z0-9][a-z0-9._-]+$/u.test(id) || ids.has(id) || authors.has(primaryAuthor)
        || !source.sourceUrl || !source.locator || !source.license || !source.sourceSha256
        || size < protocol.human.words[0] || size > protocol.human.words[1] || sha(text) !== source.sha256) {
        throw Error(`Invalid source excerpt ${id}`);
      }
      ids.add(id);
      authors.add(primaryAuthor);
      return {
        id, pair: id, arm: 'human', origin: 'Human', frame, domain: source.domain,
        words: size, text, sha256: source.sha256, rights: source.license, source,
      };
    }),
  };
}

async function local(path, body) {
  const response = await fetch(`http://127.0.0.1:11434${path}`, {
    ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    redirect: 'error', signal: AbortSignal.timeout(180_000),
  });
  if (!response.ok) throw Error(`Ollama HTTP ${response.status}`);
  return response.json();
}

async function generate(researchPath, output) {
  const { records } = await historical(researchPath, 'research', protocol.human.plosPerDiscipline * protocol.human.plosDisciplines);
  const domains = [...new Set(records.map(({ domain }) => domain))].sort();
  if (domains.length !== protocol.human.plosDisciplines) throw Error('Unexpected number of PLOS disciplines');
  const assignments = domains.flatMap((domain) => {
    const cohort = records.filter((row) => row.domain === domain).sort((a, b) => a.source.doi.localeCompare(b.source.doi));
    if (cohort.length !== protocol.human.plosPerDiscipline) throw Error(`Incomplete discipline ${domain}`);
    return cohort.slice(0, protocol.familiesPerDiscipline).map((parent, index) => ({
      parent, index, model: protocol.generators[index % protocol.generators.length],
    }));
  });
  const tagList = (await local('/api/tags')).models;
  const version = (await local('/api/version')).version;
  const models = Object.fromEntries(protocol.generators.map((name) => {
    const model = tagList.find((tag) => tag.name === name);
    if (!model?.digest || (name === protocol.generators[0] && !model.digest.startsWith('c1c8eff'))) {
      throw Error(`Registered model unavailable: ${name}`);
    }
    return [name, model.digest];
  }));
  const journal = `${output}.attempts.jsonl`;
  await writeFile(journal, '', { flag: 'wx', mode: 0o600 });
  const append = (event) => appendFile(journal, JSON.stringify({ at: new Date().toISOString(), ...event }) + '\n');
  const requests = { total: 0, rejected: 0 };

  async function passage({ parent, model, prompt, seed, arm }) {
    const id = `${parent.pair}-${arm}`;
    for (let attempt = 0; attempt < protocol.generation.attempts; attempt += 1) {
      const options = { ...protocol.options, seed: seed + attempt };
      const request = { id, model, arm, attempt: attempt + 1, options, prompt, promptSha256: sha(prompt) };
      requests.total += 1;
      await append({ event: 'started', ...request });
      const start = performance.now();
      try {
        const result = await local('/api/generate', {
          model, prompt, stream: false, think: false, options, keep_alive: '3m',
        });
        const text = typeof result.response === 'string' ? canonical(result.response) : '';
        const size = text ? words(text) : 0;
        const elapsedMs = Math.round(performance.now() - start);
        const eligible = result.done && result.done_reason === 'stop'
          && size >= protocol.generation.words[0] && size <= protocol.generation.words[1];
        await append({ event: eligible ? 'accepted' : 'ineligible', ...request, text, size, elapsedMs, reason: result.done_reason });
        if (eligible) {
          process.stderr.write(`${arm} ${id} · ${size} words · ${elapsedMs}ms\n`);
          return {
            id, pair: parent.pair, domain: parent.domain, arm, origin: 'AI', words: size, text, sha256: sha(text),
            rights: generatedRights, parent: parent.id, parentSha256: parent.sha256,
            model, digest: models[model], options, prompt, promptSha256: sha(prompt),
            elapsedMs, attempt: attempt + 1, recordedAt: result.created_at, outputTokens: result.eval_count,
          };
        }
      } catch (error) {
        await append({ event: 'failed', ...request, message: String(error) });
      }
      requests.rejected += 1;
    }
    throw Error(`No eligible generation for ${id}; retained attempts in the local journal`);
  }

  const drafts = [];
  for (const model of protocol.generators) {
    for (const job of assignments.filter((item) => item.model === model)) {
      const seed = protocol.generation.seedBase + assignments.indexOf(job) * 4;
      const draft = await passage({
        ...job, seed, arm: 'draft', prompt: `${protocol.draft}\n\nTopic cue: ${job.parent.source.title}`,
      });
      drafts.push({ draft, seed, index: job.index });
    }
  }
  const families = [];
  for (const { draft, seed, index } of drafts) {
    const rewrite = await passage({
      parent: draft, model: protocol.editor, seed: seed + 2, arm: 'rewrite', prompt: `${protocol.rewrite}\n\n${draft.text}`,
    });
    families.push({ draft, rewrite, index });
  }
  await writeFile(output, JSON.stringify({ version, models, families, requests }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
}

function prefix(text) {
  const tokens = [...text.matchAll(/\S+/gu)];
  const { maxWordsPerParent: max, minWordsPerParent: min } = protocol.mixed;
  const maxLength = tokens[max]?.index ?? text.length;
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  const candidates = [...segmenter.segment(text)].filter(({ segment, index }) => index + segment.trimEnd().length <= maxLength);
  const last = candidates.at(-1);
  const complete = last && text.slice(0, last.index + last.segment.length).trim();
  const end = complete && words(complete) >= min ? complete.length : maxLength;
  return text.slice(0, end).trim();
}

function mix(human, draft, index) {
  const ordered = index % 2 ? [draft, human] : [human, draft];
  const parts = ordered.map((parent) => ({ parent, text: prefix(parent.text) }));
  const text = parts.map((part) => part.text).join('\n\n');
  let offset = 0;
  const spans = parts.map((part) => {
    const start = offset;
    const end = start + part.text.length;
    offset = end + 2;
    return { start, end, words: words(part.text), parent: part.parent.id, parentSha256: part.parent.sha256, origin: part.parent.origin };
  });
  return {
    id: `${human.id}-mixed`, pair: human.id, arm: 'mixed', origin: 'Mixed', domain: human.domain,
    text, words: words(text), sha256: sha(text), spans, rights: human.rights + ' and generated CC0 prose',
    insertedAiFraction: spans.find((span) => span.origin === 'AI').words / words(text),
  };
}

async function assemble(researchPath, booksPath, generatedPath, output) {
  const research = await historical(researchPath, 'research', protocol.human.plosPerDiscipline * protocol.human.plosDisciplines);
  const books = await historical(booksPath, 'books', protocol.human.gutenberg);
  const { version, models, families, requests } = JSON.parse(await readFile(generatedPath));
  if (families.length !== protocol.familiesPerDiscipline * protocol.human.plosDisciplines) throw Error('Missing generated families');
  const unique = [...research.records, ...books.records];
  for (const { draft, rewrite, index } of families) {
    const parent = research.records.find((row) => row.id === draft.parent);
    if (!parent || parent.sha256 !== draft.parentSha256 || rewrite.parentSha256 !== draft.sha256
      || sha(draft.text) !== draft.sha256 || sha(rewrite.text) !== rewrite.sha256) throw Error(`Broken lineage: ${draft.id}`);
    unique.push(draft, rewrite, mix(parent, draft, index));
  }
  if (new Set(unique.map((row) => row.id)).size !== unique.length
    || new Set(unique.map((row) => sha(canonical(row.text)))).size !== unique.length
    || unique.some((row) => (row.text.match(/[\p{L}\p{M}\p{N}]+/gu)?.length ?? 0) > 300)) {
    throw Error('Duplicate family ID or text, or a record exceeds the registered planning limit');
  }
  const ordered = rank(unique, protocol.scanOrderSeed);
  const repeatSource = [
    ...ordered.filter((row) => row.frame === 'research').slice(0, protocol.repeats.research),
    ...ordered.filter((row) => row.frame === 'books').slice(0, protocol.repeats.books),
    ...ordered.filter((row) => row.arm === 'draft').slice(0, protocol.repeats.drafts),
    ...ordered.filter((row) => row.arm === 'rewrite').slice(0, protocol.repeats.rewrites),
    ...ordered.filter((row) => row.arm === 'mixed').slice(0, protocol.repeats.mixed),
  ];
  const repeats = rank(repeatSource, protocol.repeatOrderSeed).map(({ id, pair, origin, domain, text, sha256, rights }) => ({
    id: `${id}-repeat`, pair, origin, domain, text, sha256, rights, words: words(text), arm: 'repeat', repeatOf: id,
  }));
  const release = {
    schema: 'composer/authorship-audit-corpus/1', edition: protocol.edition, split: protocol.split,
    protocolSha256: sha(protocolBytes),
    sourceManifests: { research: research.sourceManifestSha256, books: books.sourceManifestSha256 },
    collection: { ollamaVersion: version, models, requests },
    records: [...ordered, ...repeats],
  };
  await writeFile(output, JSON.stringify(release, null, 2) + '\n', { flag: 'wx' });
}

const [mode, ...inputs] = process.argv.slice(2);
if (mode === 'generate' && inputs.length === 2) await generate(...inputs);
else if (mode === 'assemble' && inputs.length === 4) await assemble(...inputs);
else throw Error('Use generate PLOS.json NEW_DRAFTS.json or assemble PLOS.json GUTENBERG.json DRAFTS.json NEW_CORPUS.json');
