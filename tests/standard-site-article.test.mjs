import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { validateStandardSiteArticle } from "../benchmarks/atproto/validate-standard-site-article.mjs";

const [raw, article, cover] = await Promise.all([
  readFile(new URL("../benchmarks/atproto/standard-site-article.v1.json", import.meta.url), "utf8"),
  readFile(new URL("../src/pages/articles/workers-ai-to-original.md", import.meta.url), "utf8"),
  readFile(new URL("../public/articles/workers-ai-original-20261126.jpg", import.meta.url)),
]);
const fixture = JSON.parse(raw);

test("the synthetic record pair retains its exact published article and web-cover identity", () => {
  const result = validateStandardSiteArticle(fixture, article, cover);
  assert.equal(result.status, "local-only-provisional");
  assert.equal(result.canonical, "https://composer.loftwah.com/articles/workers-ai-to-original");
  assert.equal(result.title, "From Workers AI to a byte-for-byte original");
});

test("the mapping rejects a detached record, altered provenance or fabricated record metadata", () => {
  for (const mutate of [
    (record) => { record.document.site = record.synthetic.documentAtUri; },
    (record) => { record.synthetic.documentAtUri = record.synthetic.documentAtUri.replace(/.$/, "0"); },
    (record) => { record.document.path = "//other.invalid/article"; },
    (record) => { record.document.title = record.web.title = "Different title"; },
    (record) => { record.document.publishedAt = "2026-11-26T04:45:00.000Z"; },
    (record) => { record.document.coverImage = record.web.cover.webUrl; },
    (record) => { record.document.contributors = [{ did: record.synthetic.did }]; },
    (record) => { record.web.cover.sha256 = "0".repeat(64); },
  ]) {
    const changed = structuredClone(fixture);
    mutate(changed);
    assert.throws(() => validateStandardSiteArticle(changed, article, cover));
  }
});
