import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  planWeekenderRepair,
  guidePath,
} from "../scripts/lib/weekender-media.mjs";
const origin = "http://localhost:4451";
function fixture() {
  const files = ["tree.webp", "flowers.webp", "guide.txt"].map(
    (filename, id) => {
      const bytes = Buffer.from(filename);
      return {
        id,
        filename,
        url: origin + "/wp-content/uploads/" + filename,
        alt: "",
        caption: "credit",
        mime: id === 2 ? "text/plain" : "image/webp",
        bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    },
  );
  const media = files.slice(0, 2).map((file) => ({
    ...file,
    id: String(file.id).repeat(26),
    status: "ready",
    mimeType: file.mime,
    url: "/_emdash/api/media/file/" + file.filename,
  }));
  const articles = Array.from({ length: 4 }, (_, i) => ({
    id: i + 7,
    title: "Article " + i,
    slug: "story-" + i,
    status: "publish",
    featuredImage: i % 2,
  }));
  const entries = articles.map((row, i) => ({
    _rev: "v1",
    item: {
      id: String(i + 2).repeat(26),
      status: "published",
      slug: row.slug,
      data: {
        title: row.title,
        featured_image: {
          provider: "external",
          src: files[row.featuredImage].url,
        },
        content: [
          {
            markDefs: [
              { _type: "link", href: files[2].url },
              { _type: "link", href: "/another" },
            ],
          },
        ],
      },
    },
  }));
  return {
    inventory: { fictional: true, site: { origin }, media: files, articles },
    media,
    entries,
    read: async (path) =>
      Buffer.from(path === guidePath ? "guide.txt" : path.split("/").at(-1)),
  };
}
test("Plan four repairs, resume after one, then leave every saved entry alone", async () => {
  const f = fixture();
  const original = structuredClone(f.entries);
  const plans = await planWeekenderRepair(f);
  assert.deepEqual(f.entries, original);
  assert.equal(plans.length, 4);
  for (const [i, change] of plans.entries()) {
    assert.equal(change._rev, "v1");
    assert.equal(change.data.content[0].markDefs[0].href, guidePath);
    assert.equal(change.data.content[0].markDefs[1].href, "/another");
    Object.assign(f.entries[i].item.data, change.data);
    assert.equal((await planWeekenderRepair(f)).length, 3 - i);
  }
  const image = f.entries[0].item.data.featured_image;
  delete image.src;
  image.meta = { storageKey: "tree.webp" };
  assert.deepEqual(await planWeekenderRepair(f), []);
});
test("Refuse changed bytes or credits, duplicate media and conflicting edits", async () => {
  for (const change of [
    (f) => (f.read = async () => Buffer.from("other.txt")),
    (f) => (f.media[0].caption = "another author"),
    (f) => f.media.push(f.media[0]),
    (f) => (f.entries[0].item.draftRevisionId = "later"),
    (f) => (f.entries[0].item.status = "draft"),
    (f) => (f.entries[0].item.data.featured_image.src = "/changed.webp"),
    (f) => (f.media[0].url = "https://example.org/tree.webp"),
    (f) => (f.entries[0].item.data.content[0].markDefs[0].href = "/new"),
    (f) => (f.entries[0]._rev = null),
  ]) {
    const f = fixture();
    change(f);
    await assert.rejects(planWeekenderRepair(f));
  }
});

test("a retry with reviewed IDs stops on a revised or replaced story", async () => {
  const f = fixture();
  f.matches = f.entries.map(({ item, _rev }, i) => ({
    wordpressId: f.inventory.articles[i].id,
    id: item.id,
    revision: _rev,
  }));
  const [first] = await planWeekenderRepair(f);
  Object.assign(f.entries[0].item.data, first.data);
  f.entries[0]._rev = "v2";
  await assert.rejects(planWeekenderRepair(f), /identities and revisions/);
  f.matches[0].revision = "v2";
  assert.equal((await planWeekenderRepair(f)).length, 3);
  f.entries[1].item.id = "8".repeat(26);
  await assert.rejects(planWeekenderRepair(f), /identities and revisions/);
});
