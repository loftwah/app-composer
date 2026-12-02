import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const origin = "https://composer.loftwah.com";
const articlePath = "/articles/workers-ai-to-original";
const coverPath = "/articles/workers-ai-original-20261126.jpg";
const publicationType = "site.standard.publication";
const documentType = "site.standard.document";
const tid = /^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/;

// This checks the fields and relationships chosen for this one fixture.
// The upstream lexicons may allow fields that this local mapping omits.
export function validateStandardSiteArticle(fixture, articleSource, coverBytes) {
  const { schema, status, web, synthetic, publication, document } = fixture;
  assert.equal(schema, "composer.standard-site-article-fixture/1");
  assert.equal(status, "local-only-provisional");

  assert.deepEqual(Object.keys(publication).sort(), ["$type", "name", "url"]);
  assert.deepEqual(Object.keys(document).sort(), ["$type", "description", "path", "publishedAt", "site", "title"]);
  assert.equal(publication.$type, publicationType);
  assert.equal(document.$type, documentType);
  assert.equal(publication.url, origin);
  assert.equal(publication.name, web.publicationName);
  assert.equal(publication.name, "Composer");

  assert.equal(synthetic.did, "did:web:standard-site-fixture.invalid");
  for (const [uri, type] of [[synthetic.publicationAtUri, publicationType], [synthetic.documentAtUri, documentType]]) {
    const prefix = `at://${synthetic.did}/${type}/`;
    assert.ok(uri.startsWith(prefix), "The record URI must use the fixture DID and collection.");
    assert.match(uri.slice(prefix.length), tid);
  }
  assert.equal(document.site, synthetic.publicationAtUri);
  assert.equal(document.path, articlePath);
  const canonical = new URL(document.path, publication.url).href;
  assert.equal(canonical, web.canonical);

  const frontmatter = articleSource.split(/^---$/m)[1];
  const sourceField = (name) => frontmatter.match(new RegExp(`^${name}: "([^"\\n]+)"$`, "m"))?.[1];
  assert.equal(document.title, web.title);
  assert.equal(document.title, sourceField("title"));
  assert.equal(document.description, web.description);
  assert.equal(document.description, sourceField("description"));
  assert.equal(web.publishedDate, sourceField("published"));
  assert.match(web.publishedDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(synthetic.publishedAtPolicy, "utc-midnight-for-date-only-fixture");
  assert.equal(document.publishedAt, `${web.publishedDate}T00:00:00.000Z`);
  assert.equal(new Date(document.publishedAt).toISOString(), document.publishedAt);

  assert.equal(sourceField("cover"), coverPath);
  assert.equal(web.cover.webUrl, origin + coverPath);
  assert.equal(web.cover.alt, sourceField("coverAlt"));
  assert.equal(web.cover.mimeType, "image/jpeg");
  assert.equal(web.cover.bytes, coverBytes.length);
  assert.equal(web.cover.sha256, createHash("sha256").update(coverBytes).digest("hex"));

  return { status, canonical, title: document.title, coverSha256: web.cover.sha256 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [fixture, article, cover] = await Promise.all([
    readFile(new URL("./standard-site-article.v1.json", import.meta.url), "utf8"),
    readFile(new URL("../../src/pages/articles/workers-ai-to-original.md", import.meta.url), "utf8"),
    readFile(new URL("../../public" + coverPath, import.meta.url)),
  ]);
  console.log(JSON.stringify(validateStandardSiteArticle(JSON.parse(fixture), article, cover), null, 2));
}
