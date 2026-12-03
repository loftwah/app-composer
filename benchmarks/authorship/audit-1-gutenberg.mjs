import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [sourceDirectory, destination] = process.argv.slice(2);
if (!sourceDirectory || !destination) {
  throw new Error('Usage: node extract-gutenberg.mjs RAW_SOURCE_DIRECTORY NEW_CANDIDATES.json');
}

const sources = [
  [23, 1845, 'memoir', 'A recollection about childhood and the uncertainty of age', 'Chapter I', 'I was born in Tuckahoe, near Hillsborough'],
  [113, 1911, 'fiction', 'A child notices strange changes while staying in a house', 'Chapter I, There Is No One Left', 'When Mary Lennox was sent to Misselthwaite Manor'],
  [145, 1872, 'fiction', 'A narrator describes two sisters and what their clothes tell people', 'Book I, Miss Brooke, Chapter I', 'Miss Brooke had that kind of beauty'],
  [245, 1883, 'travel writing', 'Geographic and practical observations about a large river', 'Chapter I, The River and Its History', 'THE Mississippi is well worth reading about.'],
  [514, 1868, 'fiction', 'Four sisters discuss gifts during an unusually difficult winter', 'Part 1, Chapter One, Playing Pilgrims', '“Christmas won’t be Christmas without any presents,”'],
  [535, 1879, 'travel writing', 'A traveller describes help preparing for a journey on foot', 'The Donkey, the Pack, and the Pack-Saddle', 'In a little place called Le Monastier'],
  [541, 1920, 'fiction', 'Social customs and practical choices during a winter evening at the opera', 'Book I, Chapter I', 'On a January evening of the early seventies'],
  [944, 1839, 'natural history', 'A voyage reaches a volcanic island and its landscape surprises the travellers', 'Chapter I, St. Jago—Cape de Verd Islands', 'The object of the expedition was to complete the survey'],
  [1661, 1892, 'fiction', 'A narrator considers a detective’s temperament and observes his habits', 'A Scandal in Bohemia, Part I', 'To Sherlock Holmes she is always _the_ woman.'],
  [2376, 1901, 'memoir', 'An autobiographer reconstructs the earliest years of family life from partial memories', 'Chapter I, A Slave Among Slaves', 'I was born a slave on a plantation in Franklin County'],
  [15399, 1789, 'memoir', 'An autobiographer reflects on what makes ordinary lives worth describing', 'Volume I, Chapter I', 'I believe it is difficult for those who publish their own memoirs'],
  [34901, 1859, 'essay', 'An essay discusses the historical conflict between political authority and liberty', 'Chapter I, Introductory', 'The subject of this Essay is not the so-called Liberty of the Will'],
];

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const normalise = (value) => value.normalize('NFC').replace(/\s+/gu, ' ');
const words = (value) => value.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
const licenseUrl = 'https://www.gutenberg.org/policy/license.html';
const australianRightsUrl = 'https://www.library.gov.au/services/copyright-library-collections/how-long-does-copyright-last';

const candidates = await Promise.all(sources.map(async ([ebook, year, genre, topic, section, anchor]) => {
  const [bytes, metadata] = await Promise.all([
    readFile(join(sourceDirectory, `${ebook}.txt`)),
    readFile(join(sourceDirectory, `${ebook}.rdf`)),
  ]);
  const raw = bytes.toString('utf8');
  const rdf = metadata.toString('utf8');
  const title = normalise(rdf.match(/<dcterms:title>([\s\S]+?)<\/dcterms:title>/u)?.[1] ?? '');
  const creator = rdf.match(/<dcterms:creator>([\s\S]+?)<\/dcterms:creator>/u)?.[1] ?? '';
  const [surname, givenNames] = creator.match(/<pgterms:name>([^<]+)<\/pgterms:name>/u)?.[1]?.split(', ') ?? [];
  const deathYear = Number(creator.match(/<pgterms:deathdate[^>]*>(\d{4})<\/pgterms:deathdate>/u)?.[1]);
  if (!title || !surname || !givenNames || !(year <= deathYear && deathYear < 1955)
    || !rdf.includes('<dcterms:rights>Public domain in the USA.</dcterms:rights>')
    || !rdf.includes('http://purl.org/dc/terms/RFC4646">en</rdf:value>')) {
    throw new Error(`Ineligible catalogue provenance: ${ebook}`);
  }
  const header = raw.match(/^\*\*\* START OF THE PROJECT GUTENBERG EBOOK [^\r\n]+\*\*\*\r?\n/mu);
  const footer = raw.match(/^\*\*\* END OF THE PROJECT GUTENBERG EBOOK [^\r\n]+\*\*\*/mu);
  if (!header || !footer) throw new Error(`Source body markers missing: ${ebook}`);
  const body = normalise(raw.slice(header.index + header[0].length, footer.index));
  const anchorIndex = body.indexOf(anchor);
  if (anchorIndex < 0 || body.indexOf(anchor, anchorIndex + anchor.length) !== -1) {
    throw new Error(`Missing or nonunique prose anchor: ${ebook}`);
  }
  const sentences = [...segmenter.segment(body.slice(anchorIndex, anchorIndex + 12000))];
  // Start after an opening sentence and choose the first complete eligible block.
  const options = [];
  for (let start = 1; start < 14; start++) {
    for (let end = start + 1; end < 30; end++) {
      const startOffset = anchorIndex + sentences[start].index;
      const endOffset = anchorIndex + sentences[end].index;
      const text = body.slice(startOffset, endOffset).trim();
      const wordCount = words(text);
      if (wordCount > 220) break;
      if (wordCount >= 180 && /^[“"']?\p{Lu}/u.test(text) && /[.!?][”’"']?$/u.test(text)
        && (text.match(/“/gu)?.length ?? 0) === (text.match(/”/gu)?.length ?? 0)
        && !/[_\[\]<>*]|Project Gutenberg|\bCHAPTER\b/u.test(text)) {
        options.push({ start, text, startOffset, endOffset: startOffset + text.length, wordCount });
      }
    }
  }
  // Keep each row within two started hundred-word billing blocks where possible.
  const excerpt = options.find(({ wordCount, text }) => wordCount <= 198 && text.split(/\s+/u).length <= 198)
    ?? options[0];
  if (!excerpt) throw new Error(`No qualifying contiguous sentence block: ${ebook}`);
  const { text, wordCount, startOffset, endOffset } = excerpt;
  const sourceUrl = `https://www.gutenberg.org/ebooks/${ebook}`;
  const mirrorUrl = `https://gutenberg.pglaf.org/cache/epub/${ebook}/pg${ebook}`;
  return {
    id: `pg-${ebook}`, domain: 'historical-books', genre, topic, language: 'en',
    title, sourceUrl, textUrl: `${mirrorUrl}.txt`, xmlUrl: `${mirrorUrl}.rdf`,
    sourceSha256: sha256(bytes), metadataSha256: sha256(metadata),
    year, publicationDate: String(year), publicationDatePrecision: 'year',
    publicationDateScope: ebook === 514 ? 'first publication of the selected part' : 'first book publication',
    authors: [{ surname, givenNames, deathYear }],
    license: 'Public domain (US and Australia)', licenseUrl, australianRightsUrl,
    licenseNotice: `The catalogue marks the prose public domain in the US. First published ${year} in the credited author's lifetime. The author died in ${deathYear}, before Australia’s 1955 threshold for previously published works. The excerpt excludes the source headers, licence, and other editorial matter.`,
    locator: { section, anchor, startOffset, endOffset, coordinateSpace: 'UTF-16 code units in NFC, whitespace-collapsed body after the opening marker; end exclusive' },
    text, wordCount, whitespaceWordCount: text.split(/\s+/u).length, sha256: sha256(text),
  };
}));

if (new Set(candidates.map(({ authors }) => JSON.stringify(authors))).size !== candidates.length
  || new Set(candidates.map(({ sha256 }) => sha256)).size !== candidates.length) {
  throw new Error('Duplicate authors or selected passages');
}
await writeFile(destination, `${JSON.stringify({ schemaVersion: 1, candidates }, null, 2)}\n`, { flag: 'wx' });
