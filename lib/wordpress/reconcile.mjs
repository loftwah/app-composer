// MIT. Bounded publisher reconciliation after a native EmDash import.
// Produces reviewable field patches only; no network, SQL, publication or secrets.
import { z } from "zod";
const id = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/);
const sha = z.string().regex(/^[a-f0-9]{64}$/);
const reviewedMatches = z
  .array(
    z
      .object({
        wordpressId: z.number().int().positive(),
        id,
        revision: z.string().min(1).max(512),
      })
      .strict(),
  )
  .max(200);
const sourceMedia = z
  .object({
    id: z.number().int().positive(),
    url: z.string().url(),
    sha256: sha,
    alt: z.string(),
    caption: z.string(),
  })
  .passthrough();
const sourceEntry = z
  .object({
    id: z.number().int().positive(),
    slug: z.string().regex(/^[a-z0-9-]{1,200}$/),
    url: z.string().url(),
    featuredImage: z.number().int().nonnegative(),
  })
  .passthrough();
// Optional, explicitly observed post-import facts. They never affect the base plan.
const observedMenuLink = z
  .object({
    label: z.string().min(1).max(400),
    href: z.string().min(1).max(4096),
  })
  .strict();
const categorySlug = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[^\s\p{Cc}]+$/u);
const observedCategory = z
  .object({
    slug: categorySlug,
    sourceParent: categorySlug.nullable(),
    destinationParent: categorySlug.nullable(),
  })
  .strict();
const input = z
  .object({
    source: z
      .object({
        media: z.array(sourceMedia).max(100),
        articles: z.array(sourceEntry).max(100),
        pages: z.array(sourceEntry).max(100),
      })
      .passthrough(),
    sourceOrigins: z.array(z.string().url()).min(1).max(8),
    media: z
      .array(
        z.object({
          id,
          sha256: sha,
          url: z.string(),
          alt: z.string().nullable(),
          caption: z.string().nullable(),
        }),
      )
      .max(200),
    entries: z
      .array(
        z.object({
          id,
          collection: z.enum(["posts", "pages"]),
          slug: z.string(),
          revision: z.string().min(1),
          data: z.record(z.string(), z.unknown()),
        }),
      )
      .max(200),
    matches: reviewedMatches.optional(),
    menuLinks: z.array(observedMenuLink).max(200).optional(),
    categories: z.array(observedCategory).max(500).optional(),
  })
  .strict();
function unique(items, name) {
  if (new Set(items).size !== items.length)
    throw Error("Ambiguous " + name + "; reconcile manually.");
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Review-only findings: report observed facts, never rewrite or invent a target.
function reportSourceHostMenuLinks(links, origins) {
  const found = [];
  for (const link of links) {
    let url;
    try {
      url = new URL(link.href);
    } catch {
      continue; // relative/app-owned link, not a source-host link
    }
    if (!origins.includes(url.origin)) continue; // unrelated link, leave alone
    if (url.username || url.password)
      throw Error("A source-host menu link must not carry credentials.");
    found.push({ label: link.label, href: link.href, origin: url.origin });
  }
  return found;
}
function reportLostCategoryParents(items) {
  unique(
    items.map((item) => item.slug),
    "observed category slugs",
  );
  return items
    .filter(
      (item) => item.sourceParent !== null && item.destinationParent === null,
    )
    .map((item) => ({ slug: item.slug, expectedParent: item.sourceParent }));
}
// Only the initial inspection may rely on slugs. Once supplied, a reviewed
// mapping is authoritative even if it is empty or incomplete.
export function matchPublisherEntries(source, entries, matches) {
  const rows = [
    ...source.articles.map((item) => ({ item, collection: "posts" })),
    ...source.pages.map((item) => ({ item, collection: "pages" })),
  ];
  return matchEntries(rows, entries, matches);
}

function matchEntries(rows, entries, matches) {
  unique(
    rows.map((row) => row.item.id),
    "WordPress IDs",
  );
  unique(
    entries.map((entry) => entry.id),
    "destination IDs",
  );
  unique(
    entries.map((entry) => entry.collection + ":" + entry.slug),
    "destination slugs",
  );
  unique(
    rows.map((row) => row.collection + ":" + row.item.slug),
    "source slugs",
  );
  if (matches !== undefined) {
    matches = reviewedMatches.parse(matches);
    unique(
      matches.map((match) => match.wordpressId),
      "reviewed WordPress IDs",
    );
    unique(
      matches.map((match) => match.id),
      "reviewed destination IDs",
    );
  }
  const matched = new Map(),
    unresolved = [];
  for (const { item, collection } of rows) {
    const review = matches?.find((row) => row.wordpressId === item.id);
    const entry =
      matches === undefined
        ? entries.find(
            (row) => row.collection === collection && row.slug === item.slug,
          )
        : entries.find((row) => row.id === review?.id);
    const issue = (reason) =>
      unresolved.push({ kind: "entry", sourceId: item.id, reason });
    if (matches !== undefined && !review) issue("missing-match");
    else if (!entry) issue("missing-entry");
    else if (entry.collection !== collection) issue("changed-collection");
    else if (review && review.revision !== entry.revision)
      issue("changed-revision");
    else {
      if (item.slug !== entry.slug) issue("changed-slug");
      matched.set(entry, item);
    }
  }
  for (const review of matches ?? []) {
    if (!rows.some((row) => row.item.id === review.wordpressId))
      unresolved.push({
        kind: "entry",
        sourceId: review.wordpressId,
        reason: "missing-source",
      });
  }
  return { matched, unresolved };
}

export function planPublisherReconciliation(value) {
  const {
    source,
    sourceOrigins,
    media,
    entries,
    matches,
    menuLinks,
    categories,
  } = input.parse(value);
  const origins = sourceOrigins.map((origin) => {
    const u = new URL(origin);
    if (
      u.origin !== origin ||
      u.username ||
      u.password ||
      !["http:", "https:"].includes(u.protocol)
    )
      throw Error("Choose exact reviewed source origins.");
    return origin;
  });
  unique(
    source.media.map((item) => item.id),
    "source attachment IDs",
  );
  unique(
    media.map((item) => item.id),
    "destination media IDs",
  );
  const { matched, unresolved } = matchPublisherEntries(
    source,
    entries,
    matches,
  );
  const map = new Map(),
    owned = new Map(),
    metadata = [];
  const add = (old, next) => {
    if (map.has(old) && map.get(old) !== next)
      throw Error("Ambiguous source URL; reconcile manually.");
    map.set(old, next);
  };
  const variants = (url) => {
    const u = new URL(url);
    if (
      !origins.includes(u.origin) ||
      u.username ||
      u.password ||
      u.hash ||
      u.search
    )
      throw Error("Source URL is outside reviewed origins.");
    return origins.map((origin) => origin + u.pathname);
  };
  for (const attachment of source.media) {
    const matches = media.filter((item) => item.sha256 === attachment.sha256);
    if (matches.length !== 1) {
      unresolved.push({
        kind: "media",
        sourceId: attachment.id,
        reason: matches.length ? "ambiguous-bytes" : "missing-bytes",
      });
      continue;
    }
    const item = matches[0];
    if (!/^\/_emdash\/api\/media\/file\/[A-Za-z0-9_.-]+$/.test(item.url))
      throw Error("Destination must be app-owned media.");
    for (const old of variants(attachment.url)) add(old, item.url);
    owned.set(attachment.id, item);
    // Preserve explicit destination descriptions. Filling a blank still needs owner review.
    const patch = {};
    for (const field of ["alt", "caption"])
      if (!item[field] && attachment[field]) patch[field] = attachment[field];
    if (Object.keys(patch).length)
      metadata.push({
        id: item.id,
        expected: { alt: item.alt, caption: item.caption },
        patch,
      });
  }
  for (const [entry, item] of matched) {
    if (entry.slug === item.slug && !new URL(item.url).search)
      for (const old of variants(item.url))
        add(old, new URL(item.url).pathname);
  }
  const rewrite = (node) => {
    if (Array.isArray(node)) return node.map(rewrite);
    if (!node || typeof node !== "object") return node;
    return Object.fromEntries(
      Object.entries(node).map(([key, item]) => [
        key,
        ["href", "src"].includes(key) &&
        typeof item === "string" &&
        map.has(item)
          ? map.get(item)
          : rewrite(item),
      ]),
    );
  };
  const patches = [];
  for (const [entry, sourceItem] of matched) {
    const data = {},
      content = rewrite(entry.data.content);
    if (!same(content, entry.data.content)) data.content = content;
    const expected = owned.get(sourceItem.featuredImage),
      current = entry.data.featured_image;
    if (
      expected &&
      current &&
      typeof current === "object" &&
      current.provider === "external" &&
      (current.id === "" || current.id === undefined) &&
      typeof current.src === "string" &&
      (map.get(current.src) === expected.url || current.src === expected.url)
    ) {
      const { src: retiredSource, ...retained } = current;
      data.featured_image = {
        ...retained,
        provider: "local",
        id: expected.id,
        alt:
          typeof current.alt === "string" && current.alt.trim()
            ? current.alt
            : expected.alt ||
              source.media.find((item) => item.id === sourceItem.featuredImage)
                .alt,
        meta: {
          ...(current.meta &&
          typeof current.meta === "object" &&
          !Array.isArray(current.meta)
            ? current.meta
            : {}),
          storageKey: expected.url.split("/").pop(),
        },
      };
    }
    if (Object.keys(data).length)
      patches.push({
        id: entry.id,
        collection: entry.collection,
        slug: entry.slug,
        _rev: entry.revision,
        data,
      });
  }
  const plan = {
    schema: "composer.publisher-reconciliation/1",
    entryPatches: patches,
    mediaPatches: metadata,
    unresolved,
    publication:
      "Save each reviewed patch with its exact native _rev, verify the draft, then explicitly publish only previously public entries. Never publish private/draft/scheduled work as a repair.",
  };
  // Additive findings: present only when the matching observation was supplied.
  if (menuLinks !== undefined)
    plan.sourceHostMenuLinks = reportSourceHostMenuLinks(menuLinks, origins);
  if (categories !== undefined)
    plan.lostCategoryParents = reportLostCategoryParents(categories);
  return plan;
}

// ACF exports the selected objects as WordPress IDs. Keep the observed order
// when constructing EmDash reference selections. This is a review plan only.
const wpId = sourceEntry.shape.id;
const makerItem = sourceEntry
  .pick({ id: true, slug: true })
  .extend({ title: z.string().min(1).max(250) })
  .strict();
export const makerSource = z
  .object({
    schema: z.literal("composer.makers-source/1"),
    wordpress: z.literal("7.1.3"),
    acf: z.literal("6.8.13.1"),
    rows: z
      .array(
        z.union([
          makerItem.extend({ type: z.enum(["maker", "venue"]) }),
          makerItem.extend({
            type: z.literal("workshop"),
            acf: z
              .object({
                venue: wpId,
                hosts: z.array(wpId).min(1).max(20),
                places: z.string().regex(/^(0|[1-9][0-9]{0,4})$/),
                walkins: z.boolean(),
                notes: z.string().max(2000),
              })
              .strict(),
          }),
        ]),
      )
      .min(1)
      .max(100),
  })
  .strict();
const makerPlan = z
  .object({
    source: makerSource,
    matches: reviewedMatches,
    entries: z
      .array(
        z
          .object({
            id,
            collection: z.enum(["venue", "maker", "workshop"]),
            slug: z.string(),
            revision: z.string().min(1),
            references: z
              .object({ venue: z.array(id).max(1), hosts: z.array(id).max(20) })
              .strict()
              .optional(),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();

export function planMakerReferences(input) {
  const { source, entries, matches } = makerPlan.parse(input);
  const { matched, unresolved } = matchEntries(
    source.rows.map((item) => ({ item, collection: item.type })),
    entries,
    matches,
  );
  if (unresolved.length)
    throw Error(
      "Resolve missing or changed maker identities and revisions first.",
    );
  const targets = new Map(
    [...matched].map(([entry, item]) => [item.id, entry]),
  );
  function resolveReference(sourceId, collection) {
    const target = targets.get(sourceId);
    if (target?.collection !== collection)
      throw Error("Unresolved or misplaced " + collection + " reference.");
    return target.id;
  }
  const patches = [];
  for (const [entry, item] of matched) {
    if (item.type !== "workshop") continue;
    unique(item.acf.hosts, "workshop hosts");
    const references = {
      venue: [resolveReference(item.acf.venue, "venue")],
      hosts: item.acf.hosts.map((host) => resolveReference(host, "maker")),
    };
    const current = entry.references;
    if (!current)
      throw Error("Inspect both native reference selections first.");
    if (
      same(current.venue, references.venue) &&
      same(current.hosts, references.hosts)
    )
      continue;
    if (current.venue.length || current.hosts.length)
      throw Error(
        "Preserve existing workshop references and review the difference.",
      );
    patches.push({ id: entry.id, _rev: entry.revision, references });
  }
  return patches;
}
