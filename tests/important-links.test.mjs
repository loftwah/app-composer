import test from "node:test";
import assert from "node:assert/strict";
import { adminLinkGroups } from "../src/lib/important-admin-links.mjs";
import { listImportantLinks } from "../src/lib/important-links.mjs";
import { composerOrigin, maestroPublicOrigin, publicPagePaths } from "../src/lib/public-pages.mjs";

test("the public directory returns only canonical published destinations", () => {
  const directory = listImportantLinks();
  assert.equal(directory.url, maestroPublicOrigin + "/tour#important-links");
  const urls = directory.groups.flatMap(({ links }) => links.map(({ url }) => url));
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(urls.includes(composerOrigin + "/prompts"));
  for (const value of urls) {
    const url = new URL(value);
    assert.ok([composerOrigin, maestroPublicOrigin].includes(url.origin), value);
    assert.ok(publicPagePaths.includes(url.pathname), value);
    assert.equal(url.search, "", value);
  }
  for (const { url } of adminLinkGroups.flatMap(({ links }) => links)) {
    assert.ok(!urls.includes(url), url);
  }
});
