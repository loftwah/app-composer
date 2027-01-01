import test from "node:test";
import assert from "node:assert/strict";
import { planPublisherReconciliation } from "../lib/wordpress/reconcile.mjs";
const a = "01M5S4HZ774APJ27KHHCGQ0S50",
  b = "01M5S47X1322YPDDT7C3F2R0CD";
function fixture() {
  return {
    sourceOrigins: ["https://old.example.test", "https://source.example.test"],
    source: {
      media: [
        {
          id: 1,
          url: "https://source.example.test/wp-content/uploads/photo.webp",
          sha256: "a".repeat(64),
          alt: "Source description",
          caption: "Source caption",
        },
      ],
      articles: [
        {
          id: 2,
          slug: "story",
          url: "https://source.example.test/2026/story/",
          featuredImage: 1,
        },
      ],
      pages: [],
    },
    media: [
      {
        id: a,
        sha256: "a".repeat(64),
        url: "/_emdash/api/media/file/owned.webp",
        alt: null,
        caption: null,
      },
    ],
    entries: [
      {
        id: b,
        collection: "posts",
        slug: "story",
        revision: "observed-1",
        data: {
          title: "Owner title",
          content: [
            {
              _type: "block",
              children: [{ text: "Keep the owner paragraph" }],
              markDefs: [
                {
                  href: "https://old.example.test/wp-content/uploads/photo.webp",
                },
                { href: "https://elsewhere.test/leave" },
              ],
            },
          ],
          featured_image: {
            provider: "external",
            src: "https://old.example.test/wp-content/uploads/photo.webp",
          },
        },
      },
    ],
  };
}
test("exact byte matches repair retired source references without changing owner prose or publication", () => {
  const f = fixture(),
    before = structuredClone(f),
    p = planPublisherReconciliation(f);
  assert.deepEqual(f, before);
  assert.equal(p.entryPatches[0]._rev, "observed-1");
  assert.equal(p.entryPatches[0].data.title, undefined);
  assert.equal(
    p.entryPatches[0].data.content[0].children[0].text,
    "Keep the owner paragraph",
  );
  assert.equal(
    p.entryPatches[0].data.content[0].markDefs[0].href,
    "/_emdash/api/media/file/owned.webp",
  );
  assert.equal(
    p.entryPatches[0].data.content[0].markDefs[1].href,
    "https://elsewhere.test/leave",
  );
  assert.equal(p.entryPatches[0].data.featured_image.id, a);
  assert.equal(p.mediaPatches[0].patch.alt, "Source description");
  assert.equal(p.entryPatches[0].status, undefined);
});
test("ambiguous or absent media bytes never pick a filename guess", () => {
  for (const ambiguous of [false, true]) {
    const f = fixture();
    if (ambiguous) f.media.push({ ...f.media[0], id: b });
    else f.media = [];
    const p = planPublisherReconciliation(f);
    assert.equal(p.unresolved.length, 1);
    assert.equal(p.entryPatches.length, 0);
  }
});
test("destination customisations and supplied media metadata survive", () => {
  const f = fixture();
  f.entries[0].data.featured_image = { provider: "local", id: b };
  f.media[0].alt = "Owner alt";
  f.media[0].caption = "Owner caption";
  const p = planPublisherReconciliation(f);
  assert.equal(p.entryPatches[0].data.featured_image, undefined);
  assert.deepEqual(p.mediaPatches, []);
});
test("unreviewed origins, duplicate slugs and non-owned destinations refuse", () => {
  for (const change of [
    (f) => (f.sourceOrigins = ["https://elsewhere.test"]),
    (f) => f.entries.push(f.entries[0]),
    (f) => (f.media[0].url = "https://foreign.test/photo.webp"),
    (f) => (f.sourceOrigins = ["https://source.example.test/path"]),
  ]) {
    const f = fixture();
    change(f);
    assert.throws(() => planPublisherReconciliation(f));
  }
});

test("an already-local featured image retains its owner alt, focal metadata and dimensions", () => {
  const f = fixture();
  f.entries[0].data.featured_image = {
    provider: "local",
    id: a,
    src: f.media[0].url,
    alt: "Owner image description",
    width: 800,
    height: 600,
    meta: { storageKey: "owned.webp", focalX: 0.25, focalY: 0.75 },
  };
  const plan = planPublisherReconciliation(f);
  assert.equal(plan.entryPatches[0].data.featured_image, undefined);
});
test("unresolved imported references gain a local identity without discarding owner image choices", () => {
  const f = fixture();
  f.entries[0].data.featured_image = {
    provider: "external",
    id: "",
    src: f.media[0].url,
    alt: "Owner image description",
    width: 800,
    height: 600,
    meta: { focalX: 0.25, focalY: 0.75 },
  };
  const next =
    planPublisherReconciliation(f).entryPatches[0].data.featured_image;
  assert.equal(next.id, a);
  assert.equal(next.provider, "local");
  assert.equal(next.alt, "Owner image description");
  assert.equal(next.width, 800);
  assert.equal(next.height, 600);
  assert.deepEqual(next.meta, {
    focalX: 0.25,
    focalY: 0.75,
    storageKey: "owned.webp",
  });
  assert.equal(next.src, undefined);
});

test("callers without observations receive the exact unchanged plan", () => {
  const plan = planPublisherReconciliation(fixture());
  assert.deepEqual(Object.keys(plan), [
    "schema",
    "entryPatches",
    "mediaPatches",
    "unresolved",
    "publication",
  ]);
  assert.equal(plan.sourceHostMenuLinks, undefined);
  assert.equal(plan.lostCategoryParents, undefined);
});

test("source-host menu links are reported without rewriting or inventing URLs", () => {
  const f = fixture();
  f.menuLinks = [
    { label: "Old home", href: "https://old.example.test/" },
    { label: "Guide", href: "https://source.example.test/guide/" },
    { label: "Elsewhere", href: "https://elsewhere.test/leave" },
    { label: "Own path", href: "/about" },
  ];
  const before = structuredClone(f),
    plan = planPublisherReconciliation(f);
  assert.deepEqual(f, before);
  assert.deepEqual(plan.sourceHostMenuLinks, [
    {
      label: "Old home",
      href: "https://old.example.test/",
      origin: "https://old.example.test",
    },
    {
      label: "Guide",
      href: "https://source.example.test/guide/",
      origin: "https://source.example.test",
    },
  ]);
  assert.deepEqual(Object.keys(plan.sourceHostMenuLinks[0]).sort(), [
    "href",
    "label",
    "origin",
  ]);
});

test("flattened categories are reported only where a source parent was observed", () => {
  const f = fixture();
  f.categories = [
    { slug: "field-notes", sourceParent: "walks", destinationParent: null },
    { slug: "walks", sourceParent: null, destinationParent: null },
    { slug: "guides", sourceParent: "walks", destinationParent: "walks" },
  ];
  const before = structuredClone(f),
    plan = planPublisherReconciliation(f);
  assert.deepEqual(f, before);
  assert.deepEqual(plan.lostCategoryParents, [
    { slug: "field-notes", expectedParent: "walks" },
  ]);
});

test("each observation adds only its own report", () => {
  const withMenu = fixture();
  withMenu.menuLinks = [{ label: "Old", href: "https://old.example.test/x" }];
  const menuPlan = planPublisherReconciliation(withMenu);
  assert.ok(Array.isArray(menuPlan.sourceHostMenuLinks));
  assert.equal(menuPlan.lostCategoryParents, undefined);

  const withCategories = fixture();
  withCategories.categories = [
    { slug: "field-notes", sourceParent: "walks", destinationParent: null },
  ];
  const categoryPlan = planPublisherReconciliation(withCategories);
  assert.ok(Array.isArray(categoryPlan.lostCategoryParents));
  assert.equal(categoryPlan.sourceHostMenuLinks, undefined);
});

test("observed fields are strictly typed and refuse unsafe values", () => {
  for (const change of [
    (f) => (f.menuLinks = [{ href: "https://old.example.test/x" }]),
    (f) =>
      (f.menuLinks = [
        { label: "Credentials", href: "https://u:p@old.example.test/x" },
      ]),
    (f) =>
      (f.categories = [
        { slug: "Bad Slug", sourceParent: null, destinationParent: null },
      ]),
    (f) =>
      (f.categories = [
        { slug: "dup", sourceParent: null, destinationParent: null },
        { slug: "dup", sourceParent: null, destinationParent: null },
      ]),
  ]) {
    const f = fixture();
    change(f);
    assert.throws(() => planPublisherReconciliation(f));
  }
});

test("a changed slug cannot steal a reviewed WordPress identity", () => {
  const f = fixture();
  const entry = f.entries[0];
  f.matches = [{ wordpressId: 2, id: entry.id, revision: entry.revision }];
  f.source.articles[0].slug = "updated";
  f.source.articles[0].url = "https://source.example.test/2026/updated/";
  f.entries.push({ ...entry, id: a, slug: "updated" });
  const plan = planPublisherReconciliation(f);
  assert.deepEqual(
    plan.entryPatches.map((p) => p.id),
    [entry.id],
  );
  assert.equal(plan.unresolved[0].reason, "changed-slug");
  entry.revision = "owner-edit";
  const stale = planPublisherReconciliation(f);
  assert.equal(stale.entryPatches.length, 0);
  assert.equal(stale.unresolved[0].reason, "changed-revision");
  f.entries.shift();
  assert.equal(
    planPublisherReconciliation(f).unresolved[0].reason,
    "missing-entry",
  );
  f.matches = [];
  assert.equal(
    planPublisherReconciliation(f).unresolved[0].reason,
    "missing-match",
  );
});

test("refuse ambiguous source, destination and reviewed identities", () => {
  for (const change of [
    (f) => f.source.pages.push({ ...f.source.articles[0], slug: "elsewhere" }),
    (f) => f.entries.push({ ...f.entries[0], slug: "elsewhere" }),
    (f) => f.matches.push({ ...f.matches[0], wordpressId: 3 }),
    (f) => f.matches.push({ ...f.matches[0], id: a }),
  ]) {
    const f = fixture();
    f.matches = [{ wordpressId: 2, id: b, revision: "observed-1" }];
    change(f);
    assert.throws(() => planPublisherReconciliation(f), /Ambiguous/);
  }
});
