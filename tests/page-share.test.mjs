import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { currentShareURL } from "../public/brand/page-share-url.mjs";
import { maintainPublicUiAssets } from "../scripts/public-ui-assets.mjs";

test("emitted page URLs keep their published revision and omit drafts", async () => {
  const metadata = ["Example", "Public", ""];
  const published = await currentShareURL(
    "https://example.test/public/?draft=1#private",
    ...metadata,
  );
  assert.equal(
    published,
    "https://example.test/public/?share=33ec17c4cbeb55e3",
  );
  await assert.rejects(
    currentShareURL("https://user@example.test/", ...metadata),
  );
});

test("a shared refresh preserves the controller that records Linkarooie share actions", (t) => {
  const root = mkdtempSync(join(tmpdir(), "linkarooie-share-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ name: "@loftwah/composer-showcase" }),
  );
  const brand = join(root, "public/brand");
  mkdirSync(join(brand, "apps"), { recursive: true });
  for (const name of [
    "page-share-url.mjs",
    "page-share.mjs",
    "page-share.css",
    "theme-control.css",
  ])
    writeFileSync(join(brand, name), "app-owned");
  maintainPublicUiAssets([root], { write: true });
  assert.equal(
    readFileSync(join(brand, "page-share.mjs"), "utf8"),
    "app-owned",
  );
  assert.deepEqual(
    readFileSync(join(brand, "page-share-url.mjs")),
    readFileSync("public/brand/page-share-url.mjs"),
  );
});
