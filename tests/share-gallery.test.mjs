import test from "node:test";
import assert from "node:assert/strict";
import {
  artworkFilters,
  discoveryLikedArtwork,
  galleryHref,
  galleryPage,
  relatedArtworkHref,
} from "../src/lib/share-gallery.ts";
import {
  artworkRevision,
  composerShareCollection,
  publicShareArtwork,
} from "../src/lib/share-catalogue-asset.ts";
import { handleShareFeedback, readLikedArtworkIds } from "../src/lib/share-feedback.ts";
import { migration, sqliteD1 } from "./helpers/stacks-sqlite.mjs";

test("Discovery suggests only the currently liked revision and checks for public subject matches", async () => {
  const artwork = (assetId, hiddenFromGallery = false) => ({
    assetId, hiddenFromGallery, revisionSource: "current", project: "maestro", subjectTags: [],
  });
  const hidden = { ...artwork("hidden", true), subjectTags: ["hidden-only"] };
  const stale = artwork("stale");
  const publicPieces = ["first", "second", "third", "fourth"].map((id) => artwork(id));
  const likes = new Map([
    ["hidden", await artworkRevision(hidden)],
    ["stale", await artworkRevision({ ...stale, revisionSource: "earlier" })],
    ["withdrawn", await artworkRevision(artwork("withdrawn"))],
    ...await Promise.all(publicPieces.map(async (piece) => [piece.assetId, await artworkRevision(piece)])),
  ]);
  const edits = [
    { assetId: "first", tags: ["maestro", "ink-study"] },
    { assetId: "second", tags: ["ink-study"] },
    { assetId: "third", tags: ["hidden-only"] },
    { assetId: "fourth", tags: ["maestro"] },
  ];
  assert.deepEqual(await discoveryLikedArtwork([hidden, stale, ...publicPieces], likes, edits), [
    { artwork: publicPieces[0], hasRelated: true },
    { artwork: publicPieces[1], hasRelated: true },
    { artwork: publicPieces[2], hasRelated: false },
  ]);
  assert.deepEqual(await discoveryLikedArtwork(publicPieces, new Map()), []);
});

test("artwork facets and featured picks apply before pagination and shuffle stays stable", () => {
  const entries = Array.from({ length: 53 }, (_, index) => ({
    assetId: `asset-${index}`,
    project: index % 2 ? "fighter" : "bubbles",
    title: `Lantern ${index}`,
    alt: "Festival",
    thumbnailUrl: `https://woodhouse.loftwah.com/campaign/collection/asset-${index}.webp`,
    description: "",
    credit: "Composer",
    category: "illustration",
    tags: ["poster"],
    reviewedAt: "2026-11-14",
  }));
  const curation = [{ assetId: "asset-52", featured: true, tags: ["key art"] }];
  const forURL = (value) =>
    artworkFilters(new URL(value, "https://composer.test").searchParams);
  const featured = galleryPage(entries, curation, forURL("/share?sort=featured"));
  assert.equal(featured.items[0].assetId, "asset-52");
  const landing = forURL("/share?sort=featured&locate=asset-9");
  const resumed = galleryPage(entries, curation, landing);
  assert.ok(!featured.items.some(item => item.assetId === "asset-9"));
  assert.equal(resumed.items[0].assetId, "asset-9");
  assert.equal(resumed.total, 53);
  assert.equal(resumed.located, true);
  assert.equal(galleryHref(landing), "/share");
  const outside = galleryPage(entries, curation, forURL("/share?project=bubbles&locate=asset-9"));
  assert.equal(outside.located, false);
  assert.ok(outside.items.every(item => item.project === "bubbles"));
  const privateResult = galleryPage(entries, curation, forURL("/share?view=liked&locate=asset-9"), new Set(["asset-5"]));
  assert.equal(privateResult.located, false);
  assert.equal(privateResult.total, 1);
  const early = galleryPage(entries, curation, forURL("/share?sort=featured&locate=asset-52"));
  assert.deepEqual(early.items, featured.items);
  assert.ok(!galleryHref(landing,{after:featured.nextAfter}).includes("locate="));
  assert.deepEqual(
    galleryPage(
      entries,
      curation,
      forURL(
        "/share?category=illustration&tag=key+art&project=bubbles&art=lantern+festival",
      ),
    ).items.map((item) => item.assetId),
    ["asset-52"],
  );

  const composer = { ...entries[0], project: "app-composer", assetId: "composer-study" };
  const studio = { ...entries[0], project: "composer-media-studio", assetId: "studio-study" };
  const mixed = [...entries, studio, composer];
  const first = galleryPage(mixed, curation, forURL("/share?sort=featured")).items.slice(0, 4);
  assert.equal(first[0].assetId, "asset-52");
  assert.equal(new Set(first.map(item => item.project)).size, 4);
  const liked = forURL("/share?view=liked");
  assert.deepEqual(galleryPage(mixed, curation, liked, new Set(["composer-study", "withdrawn"])).items.map(item => item.assetId), ["composer-study"]);
  assert.equal(new URL(galleryHref(liked, { after: "composer-study" }), "https://composer.test").searchParams.get("view"), "liked");
  assert.ok(galleryPage(mixed, curation, forURL("/share?project=fighter")).items.every(item => item.project === "fighter"));

  const walk = (seed) => {
    let url = `/share?sort=random&seed=${seed}`;
    const ids = [];
    while (url) {
      const filters = forURL(url);
      const page = galleryPage(entries, curation, filters);
      ids.push(...page.items.map((item) => item.assetId));
      assert.ok(ids.length <= entries.length);
      url = page.nextAfter
        ? galleryHref(filters, { after: page.nextAfter })
        : "";
    }
    assert.equal(new Set(ids).size, entries.length);
    return ids;
  };
  // Shared URLs and cursors must keep their order across releases.
  assert.deepEqual(walk("1234abcd").slice(0, 24), [
    23, 36, 43, 15, 45, 46, 9, 12, 0, 26, 8, 7,
    16, 13, 11, 38, 1, 31, 32, 19, 18, 5, 40, 37,
  ].map(index => `asset-${index}`));
  assert.deepEqual(walk("1234abcd"), walk("1234abcd"));
  assert.notDeepEqual(walk("1234abcd"), walk("4321abcd"));
});

test("title order uses asset IDs to break case and accent ties across pages", () => {
  const titles = ["Éclair", "eclair", "ECLAIR", "E\u0301clair", "Alpha", "Zebra"];
  const entries = Array.from({ length: 54 }, (_, i) => ({
    assetId: `piece-${53 - i}`,
    project: "maestro",
    title: titles[i % titles.length],
    category: "illustration",
    tags: [],
    reviewedAt: "2026-11-14",
  }));
  const expected = [...entries].sort((a, b) =>
    a.title.localeCompare(b.title, "en", { sensitivity: "base" }) ||
    a.assetId.localeCompare(b.assetId, "en"),
  );
  let filters = artworkFilters(new URLSearchParams("sort=title"));
  for (const start of [0, 24, 48]) {
    const page = galleryPage(entries, [], filters);
    assert.equal(page.start, start);
    assert.deepEqual(page.items.map(item => item.assetId),
      expected.slice(start, start + 24).map(item => item.assetId));
    assert.equal(page.nextAfter, expected[start + 23]?.assetId ?? null);
    if (page.nextAfter) {
      const href = galleryHref(filters, { after: page.nextAfter });
      filters = artworkFilters(new URL(href, "https://composer.test").searchParams);
      assert.equal(filters.sort, "title");
    }
  }
});

test("Share mixes projects by default and keeps explicit Latest when paging", () => {
  const recent = composerShareCollection("maestro-brand");
  const older = Array.from({ length: 12 }, (_, index) => ({
    ...recent[0],
    assetId: `older-${index}`,
    project: "app-composer",
    reviewedAt: "2026-11-01",
    tags: [],
  }));
  const artwork = [...older, ...recent];
  const curation = [{ assetId: "older-0", featured: true, tags: [] }];
  const mixed = artworkFilters(new URLSearchParams());
  assert.equal(galleryHref(mixed), "/share");
  const opening = galleryPage(artwork, curation, mixed);
  assert.equal(new Set(opening.items.slice(0, 2).map(item => item.project)).size, 2);
  const nextMix = new URL(galleryHref(mixed, {after: opening.nextAfter}), "https://composer.test");
  const rest = galleryPage(artwork, curation, artworkFilters(nextMix.searchParams));
  assert.equal(new Set([...opening.items, ...rest.items].map(item => item.assetId)).size, artwork.length);
  const filters = artworkFilters(new URLSearchParams("sort=newest"));
  const first = galleryPage(artwork, curation, filters);
  assert.equal(filters.sort, "newest");
  assert.equal(galleryHref(filters), "/share?sort=newest");
  assert.equal(first.items.length, 24);
  assert.deepEqual(new Set(first.items.slice(0, 16).map(item => item.assetId)),
    new Set(recent.map(item => item.assetId)));

  const next = new URL(galleryHref(filters, { after: first.nextAfter }), "https://composer.test");
  assert.equal(next.searchParams.get("sort"), "newest");
  const second = galleryPage(artwork, curation, artworkFilters(next.searchParams));
  assert.equal(new Set([...first.items, ...second.items].map(item => item.assetId)).size, artwork.length);

  const featured = artworkFilters(new URLSearchParams("sort=featured"));
  assert.equal(galleryHref(featured), "/share");
  assert.equal(galleryPage(artwork, curation, featured).items[0].assetId, "older-0");
  const tagged = artworkFilters(new URLSearchParams("tag=maestro-brand"));
  assert.equal(galleryPage(artwork, curation, tagged).total, recent.length);
});

test("similar artwork requires shared subject tags beyond a format or project label", () => {
  const anchor = composerShareCollection("maestro-brand")[0];
  const piece = (id, project, tags, reviewedAt) => ({
    ...anchor, assetId: id, project, tags, subjectTags: tags, reviewedAt,
  });
  const artwork = [
    piece("same-project", anchor.project, [], "2026-11-29"),
    piece("same-tag", "elsewhere", ["ink-study"], "2026-12-01"),
    piece("unrelated", "elsewhere", [], "2026-12-03"),
    piece("both", anchor.project, ["ink-study"], "2026-11-28"),
    { ...piece("same-format", "elsewhere", [], "2026-12-04"), tags: ["art", "social"] },
    piece("project-tag", "elsewhere", [anchor.project.replaceAll("-", " ")], "2026-12-04"),
    { ...anchor, tags: ["art", "social"], subjectTags: [anchor.project] },
  ];
  const curation = [{ assetId: anchor.assetId, featured: false, tags: ["ink-study"] }];
  const filters = artworkFilters(new URLSearchParams({ related: anchor.assetId }));
  assert.equal(filters.sort, "similar");
  const page = galleryPage(artwork, curation, filters);
  assert.equal(page.relatedTitle, anchor.title);
  assert.deepEqual(page.items[0].relation.sharedTags, ["ink-study"]);
  assert.equal(page.items[0].relation.sameProject, true);
  assert.equal(page.relatedProject, anchor.project);
  assert.deepEqual(page.items.map(item => item.assetId), ["both", "same-tag"]);
  assert.equal(galleryHref(filters, { related: "" }), "/share");
  const latest = artworkFilters(new URLSearchParams({ related: anchor.assetId, sort: "newest" }));
  assert.equal(galleryPage(artwork, curation, latest).items[0].assetId, "same-tag");
  assert.equal(new URL(galleryHref(latest), "https://example.test").searchParams.get("sort"), "newest");
  const withdrawn = galleryPage(artwork, curation, { ...filters, related: "withdrawn" });
  assert.equal(withdrawn.relatedTitle, undefined);
  assert.equal(withdrawn.total, 0);
  const noSharedTags = galleryPage(artwork, [], filters);
  assert.equal(noSharedTags.total, 0);
  assert.equal(noSharedTags.relatedProject, anchor.project);
});

test("Share search and direct resolution return the same Rapper Tycoon sleeve", async () => {
  const collection = composerShareCollection("rapper-tycoon");
  const filters = artworkFilters(new URLSearchParams({ art: "Rapper Tycoon" }));
  const { items } = galleryPage(collection, [], filters);
  assert.equal(items.length, 1);
  const [artwork] = items;
  assert.equal(artwork.assetId, "rapper-tycoon-first-release-sleeve");
  assert.equal(artwork.original.url, "https://composer.loftwah.com/campaign/rapper-tycoon/first-release-20261207.png");
  assert.equal(artwork.projectUrl, "https://composer.loftwah.com/games/rapper-tycoon");
  assert.deepEqual(await publicShareArtwork(artwork.assetId), { status: 200, artwork: collection[0] });
});

test("the Game Studio cover results link to each other by subject", () => {
  const [rapper] = composerShareCollection("rapper-tycoon");
  const [bogan] = composerShareCollection("bogan-hustler");
  const artwork = [rapper, bogan];
  const search = galleryPage(artwork, [], artworkFilters(new URLSearchParams({ art: "Bogan Hustler" })));
  assert.deepEqual(search.items.map(item => item.assetId), [bogan.assetId]);
  for (const [subject, other] of [[rapper, bogan], [bogan, rapper]]) {
    const related = galleryPage(artwork, [], artworkFilters(new URLSearchParams({ related: subject.assetId })));
    assert.deepEqual(related.items.map(item => item.assetId), [other.assetId]);
  }
});

test("similar artwork preserves the Discovery return only while browsing a source", () => {
  const link = new URL(relatedArtworkHref("maestro-brand-avatar-ember", true), "https://example.test");
  const filters = artworkFilters(link.searchParams);
  assert.equal(filters.fromDiscovery, true);
  assert.equal(galleryHref(filters, { category: "icons" }), `${link.pathname}${link.search}&category=icons`);
  assert.equal(galleryHref(filters, { related: "" }), "/share");
  link.searchParams.set("from", "https://elsewhere.test");
  assert.equal(artworkFilters(link.searchParams).fromDiscovery, false);
});

test("Clef scores order the entire filtered cohort and leave unknowns browseable", () => {
  const entries = Array.from({ length: 28 }, (_, index) => ({
    assetId: `piece-${String(index).padStart(2, "0")}`,
    title: "Lantern",
    project: index === 27 ? "elsewhere" : "bubbles",
    category: "illustration",
    tags: [],
  }));
  const scores = new Map(entries.slice(0, 26).map((entry, index) =>
    [entry.assetId, { score: index === 0 ? 0 : index > 23 ? 4 : 2 }]));
  scores.set("piece-27", { score: 4 });
  const filters = artworkFilters(new URLSearchParams("sort=clef&project=bubbles&art=lantern"));
  const first = galleryPage(entries, [], filters, undefined, scores);
  assert.deepEqual(first.items.slice(0, 2).map(item => item.assetId), ["piece-24", "piece-25"]);
  assert.equal(first.total, 27);
  assert.equal(first.items.length, 24);
  const next = new URL(galleryHref(filters, { after: first.nextAfter }), "https://composer.test");
  const second = galleryPage(entries, [], artworkFilters(next.searchParams), undefined, scores);
  assert.deepEqual(second.items.map(item => item.assetId), ["piece-23", "piece-00", "piece-26"]);
  assert.equal(second.items[1].social.score, 0);
  assert.equal(second.items[2].social, undefined);
});

test("a new title or thumbnail retires a cached Clef assessment", async () => {
  const { artworkSocialReview } = await import("../src/lib/decision-intelligence.ts");
  const artwork = composerShareCollection("who-keeps-the-map")
    .find(item => item.assetId === "map-ask-the-owner");
  assert.ok(await artworkSocialReview(artwork));
  assert.equal(await artworkSocialReview({ ...artwork, title: "A materially different title" }), undefined);
  assert.equal(await artworkSocialReview({ ...artwork, thumbnailUrl: artwork.previewUrl }), undefined);
  assert.ok(await artworkSocialReview(artwork));
});

test("orientation filter uses recorded original dimensions and survives gallery URLs", () => {
  const piece = (assetId, original, thumbnail) => ({
    assetId,
    project: "bubbles",
    title: assetId,
    alt: "Festival",
    description: "",
    credit: "Composer",
    category: "illustration",
    tags: [],
    reviewedAt: "2026-11-14",
    original: original
      ? {
          url: `https://woodhouse.loftwah.com/campaign/${assetId}.png`,
          label: "Original",
          width: original[0],
          height: original[1],
        }
      : null,
    thumbnailSize: {
      url: `https://woodhouse.loftwah.com/campaign/${assetId}-thumb.png`,
      label: "",
      width: thumbnail[0],
      height: thumbnail[1],
    },
  });
  // "tall" is a portrait original with a deliberately misleading landscape
  // thumbnail: classification must come from the original, never the preview.
  const entries = [
    piece("wide", [1600, 900], [1600, 900]),
    piece("tall", [900, 1600], [1600, 900]),
    piece("square", [1000, 1000], [1000, 1000]),
    piece("unknown", null, [1600, 900]),
  ];
  const forURL = (value) =>
    artworkFilters(new URL(value, "https://composer.test").searchParams);
  const ids = (url) =>
    galleryPage(entries, [], forURL(url)).items
      .map((item) => item.assetId)
      .sort();
  const all = ["square", "tall", "unknown", "wide"];
  const params = (value) =>
    new URL(value, "https://composer.test").searchParams;

  // Default and unknown/invalid values never hide an artwork with unknown size.
  assert.deepEqual(ids("/share"), all);
  assert.deepEqual(ids("/share?orientation=any"), all);
  assert.deepEqual(ids("/share?orientation=diagonal"), all);
  assert.deepEqual(ids("/share?orientation=landscape"), ["wide"]);
  assert.deepEqual(ids("/share?orientation=portrait"), ["tall"]);
  assert.deepEqual(ids("/share?orientation=square"), ["square"]);

  // The selection survives pagination, Shuffle, Back and chip removal.
  const filters = forURL(
    "/share?orientation=portrait&art=lantern&category=illustration",
  );
  assert.equal(filters.orientation, "portrait");
  for (const updates of [
    { after: "" },
    { after: "tall" },
    { sort: "random", seed: "abcd1234" },
  ]) {
    const next = params(galleryHref(filters, updates));
    assert.equal(next.get("orientation"), "portrait");
    assert.equal(next.get("art"), "lantern");
    assert.equal(next.get("category"), "illustration");
  }
  assert.equal(
    params(galleryHref(filters, { orientation: "any" })).has("orientation"),
    false,
  );
  assert.equal(
    params(galleryHref(forURL("/share"))).has("orientation"),
    false,
  );
});

test("artwork feedback stores the current public revision privately without entering film history", async () => {
  const base = "https://composer.test/api/share-feedback";
  const record = {
    id: "old-lantern",
    visibility: "public",
    project: "bubbles",
    title: "Old lantern",
    alt: "An old lantern",
    credit: "Bubbles",
    thumbnailUrl: "https://woodhouse.loftwah.com/campaign/old-lantern.jpg",
    previewUrl: "https://woodhouse.loftwah.com/campaign/old-lantern.jpg",
    shareUrl: "https://woodhouse.loftwah.com/share/bubbles/",
    original: {
      url: "https://woodhouse.loftwah.com/campaign/old-lantern.png",
      version: "1",
    },
  };
  const resolve = (id) =>
    publicShareArtwork(id, {
      fetch: async () => Response.json({ version: 1, asset: record }),
    });
  const resolved = await resolve(record.id);
  assert.equal(resolved.status, 200);
  const revision = await artworkRevision(resolved.artwork);
  const db = sqliteD1({ schema: [migration("0040_share_feedback.sql"), migration("0051_share_quick_like.sql"), migration("0056_discovery_signals.sql"), migration("0057_share_quality.sql")].join("\n") });
  const call = (actor, url, payload) =>
    handleShareFeedback(
      new Request(
        url,
        payload
          ? {
              method: "POST",
              headers: {
                Origin: new URL(base).origin,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(payload),
            }
          : undefined,
      ),
      actor,
      db,
      resolve,
    );
  const key = { assetId: record.id, revision };
  const save = {
    ...key,
    action: "save",
    vote: "up",
    reasons: [],
    note: "Keep the warm light.",
  };
  const itemUrl = base + "?" + new URLSearchParams(key);
  try {
    assert.equal((await call("alice", base, save)).status, 200);
    assert.equal(
      (await (await call("alice", itemUrl)).json()).item.note,
      save.note,
    );
    assert.equal((await (await call("bob", itemUrl)).json()).item, null);
    assert.deepEqual([...await readLikedArtworkIds("alice", db)], [record.id]);
    assert.deepEqual([...await readLikedArtworkIds("bob", db)], []);
    assert.deepEqual((await (await call("alice", base)).json()).items, []);
    const quick = { ...key, action: "quick-like", liked: true };
    const unlike = { ...quick, liked: false };
    assert.equal((await call("", base, quick)).status, 401);
    assert.equal((await call("alice", base, unlike)).status, 200);
    const preserved = await (await call("alice", itemUrl)).json();
    assert.equal(preserved.liked, false);
    assert.equal(preserved.item.note, save.note);
    assert.equal(preserved.item.vote, "up");
    assert.equal((await call("alice", base, quick)).status, 200);
    assert.equal((await call("bob", base, quick)).status, 200);
    const bob = await (await call("bob", itemUrl)).json();
    assert.equal(bob.liked, true);
    assert.equal(bob.item, null);
    await call("bob", base, unlike);
    assert.equal((await (await call("bob", itemUrl)).json()).liked, false);
    assert.deepEqual([...await readLikedArtworkIds("alice", db)], [record.id]);
    assert.deepEqual([...await readLikedArtworkIds("bob", db)], []);
    record.original.version = "2";
    assert.equal((await call("alice", base, save)).status, 409);
    assert.equal((await call("alice", base, quick)).status, 409);
    assert.equal(
      (await call("alice", base, { ...key, action: "remove" })).status,
      200,
    );
    assert.equal((await (await call("alice", itemUrl)).json()).item, null);
    assert.equal((await readLikedArtworkIds("alice", db)).size, 0);
  } finally {
    db.cleanup();
  }
});

test("editing artwork feedback preserves an explicit quick like or unlike beside the saved vote", async () => {
  const base = "https://composer.test/api/share-feedback";
  const record = {
    id: "quiet-lantern",
    visibility: "public",
    project: "bubbles",
    title: "Quiet lantern",
    alt: "A quiet lantern",
    credit: "Bubbles",
    thumbnailUrl: "https://woodhouse.loftwah.com/campaign/quiet-lantern.jpg",
    previewUrl: "https://woodhouse.loftwah.com/campaign/quiet-lantern.jpg",
    shareUrl: "https://woodhouse.loftwah.com/share/bubbles/",
    original: {
      url: "https://woodhouse.loftwah.com/campaign/quiet-lantern.png",
      version: "1",
    },
  };
  const resolve = (id) =>
    publicShareArtwork(id, {
      fetch: async () => Response.json({ version: 1, asset: record }),
    });
  const resolved = await resolve(record.id);
  assert.equal(resolved.status, 200);
  const revision = await artworkRevision(resolved.artwork);
  const db = sqliteD1({ schema: [migration("0040_share_feedback.sql"), migration("0051_share_quick_like.sql"), migration("0056_discovery_signals.sql"), migration("0057_share_quality.sql")].join("\n") });
  const call = (actor, url, payload) =>
    handleShareFeedback(
      new Request(
        url,
        payload
          ? {
              method: "POST",
              headers: {
                Origin: new URL(base).origin,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(payload),
            }
          : undefined,
      ),
      actor,
      db,
      resolve,
    );
  const key = { assetId: record.id, revision };
  const itemUrl = base + "?" + new URLSearchParams(key);
  const read = async (actor) => await (await call(actor, itemUrl)).json();
  try {
    const firstNote = "Keep the warm glow behind the glass.";
    const save = { ...key, action: "save", vote: "up", reasons: [], note: firstNote };
    assert.equal((await call("casey", base, save)).status, 200);
    assert.equal((await read("casey")).liked, true);
    assert.deepEqual([...await readLikedArtworkIds("casey", db)], [record.id]);

    const unlike = { ...key, action: "quick-like", liked: false };
    assert.equal((await call("casey", base, unlike)).status, 200);
    const unliked = await read("casey");
    assert.equal(unliked.liked, false);
    assert.equal(unliked.item.note, firstNote);
    assert.equal(unliked.item.vote, "up");
    assert.equal((await readLikedArtworkIds("casey", db)).size, 0);

    for (const desired of [false, true, false]) {
      const intent = { ...unlike, liked: desired };
      for (let repeat = 0; repeat < 2; repeat++) {
        assert.deepEqual(await (await call("casey", base, intent)).json(), { liked: desired });
        const saved = await read("casey");
        assert.equal(saved.liked, desired);
        assert.equal(saved.item.note, firstNote);
        assert.equal(saved.item.vote, "up");
      }
    }

    const editedNote = "Still warm, though the crop could breathe more.";
    assert.equal((await call("casey", base, { ...save, note: editedNote })).status, 200);
    const edited = await read("casey");
    assert.equal(edited.liked, false);
    assert.equal(edited.item.note, editedNote);
    assert.equal((await readLikedArtworkIds("casey", db)).size, 0);

    const like = { ...key, action: "quick-like", liked: true };
    assert.equal((await call("casey", base, like)).status, 200);
    const liked = await read("casey");
    assert.equal(liked.liked, true);
    assert.equal(liked.item.note, editedNote);
    assert.deepEqual([...await readLikedArtworkIds("casey", db)], [record.id]);

    const criticalNote = "The crop hides the lantern; reframe before featuring it.";
    assert.equal((await call("casey", base, {
      ...key, action: "save", vote: "down", reasons: ["Crop or framing"], note: criticalNote,
    })).status, 200);
    const critical = await read("casey");
    assert.equal(critical.liked, true);
    assert.equal(critical.item.vote, "down");
    assert.equal(critical.item.note, criticalNote);
    assert.deepEqual([...await readLikedArtworkIds("casey", db)], [record.id]);

    assert.equal((await call("casey", base, unlike)).status, 200);
    assert.equal((await read("casey")).liked, false);
    assert.equal((await call("casey", base, save)).status, 200);
    const unlikedAgain = await read("casey");
    assert.equal(unlikedAgain.liked, false);
    assert.equal(unlikedAgain.item.note, firstNote);
    assert.equal((await readLikedArtworkIds("casey", db)).size, 0);
    assert.equal((await call("casey", base, { ...key, action: "remove" })).status, 200);
    const removed = await read("casey");
    assert.equal(removed.item, null);
    assert.equal((await readLikedArtworkIds("casey", db)).size, 0);

    const danaSave = { ...key, action: "save", vote: "up", reasons: [], note: "Lovely palette." };
    assert.equal((await call("dana", base, danaSave)).status, 200);
    assert.equal((await read("dana")).liked, true);
    assert.deepEqual([...await readLikedArtworkIds("dana", db)], [record.id]);
    assert.equal((await call("dana", base, {
      ...danaSave, vote: "down", reasons: ["Hard to read"], note: "The title text is too small.",
    })).status, 200);
    assert.equal((await read("dana")).liked, false);
    assert.equal((await readLikedArtworkIds("dana", db)).size, 0);
  } finally {
    db.cleanup();
  }
});

test("native admin curation returns data for the EmDash envelope and requires an administrator", async () => {
  const { manageShareArtwork } =
    await import("../src/lib/share-gallery-admin.ts");
  const db = sqliteD1({ schema: migration("0041_share_artwork_curation.sql") });
  const request = new Request(
    "https://composer.test/_emdash/api/plugins/composer-stacks/shareArtworkRead",
  );
  try {
    const data = await manageShareArtwork({ request, user: { role: 50 } }, db);
    assert.deepEqual(data, { items: [] });
    await assert.rejects(
      manageShareArtwork({ request, user: { role: 40 } }, db),
      { name: "PluginRouteError" },
    );
  } finally {
    db.cleanup();
  }
});
