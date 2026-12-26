import type { SocialReview } from "./decision-research-contract.ts";
import type { D1Database } from "@cloudflare/workers-types";
import {
  artworkRevision,
  normalizeShareAssetId,
  SHARE_CATALOGUE_QUERY_MAX,
  type CatalogueArtwork,
} from "./share-catalogue-asset.ts";

export const artworkCategories: Record<string, string> = {
  banners: "Banners",
  icons: "Icons & stickers",
  illustration: "Illustration",
  posters: "Posters & prints",
  sketches: "Sketches",
  "product-art": "Product artwork",
  screenshots: "Screenshots",
};

export const defaultArtworkSort = "featured";

export const artworkSorts = {
  [defaultArtworkSort]: "Project mix",
  similar: "Most similar",
  newest: "Latest",
  clef: "Clef’s best",
  "clef-variety": "Clef’s best · variety",
  oldest: "Oldest",
  title: "Title A–Z",
  random: "Random",
};

// Recorded original dimensions decide orientation. "any" is the default and
// never hides an artwork whose original size is unknown.
export const artworkOrientations = {
  any: "Any",
  landscape: "Landscape",
  portrait: "Portrait",
  square: "Square",
};

export function artworkLabel(text: string) {
  const brands: Record<string, string> = {
    "app-composer": "App Composer",
    "composer-media-studio": "Media Studio",
    "loftwah-fm": "LoftwahFM",
    loftwahfm: "LoftwahFM",
    shoalshot: "SHOALSHOT",
    ldraw: "LDraw",
  };
  return (
    brands[text] ??
    text.replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

export interface ArtworkCuration {
  assetId: string;
  featured: boolean;
  tags: string[];
}

export async function readArtworkCuration(db?: D1Database) {
  if (!db) return [];
  const { results } = await db
    .prepare(
      "SELECT asset_id AS assetId, featured, tags FROM composer_share_artwork_curation",
    )
    .all<{ assetId: string; featured: number; tags: string }>();
  return results.map(({ assetId, featured, tags }): ArtworkCuration => ({
    assetId,
    featured: featured === 1,
    tags: JSON.parse(tags) as string[],
  }));
}

export function artworkFilters(params: URLSearchParams) {
  const related = normalizeShareAssetId(params.get("related")) ?? "";
  const rawSort = params.get("sort") ?? "";
  const sort = Object.hasOwn(artworkSorts, rawSort) && (rawSort !== "similar" || related)
    ? (rawSort as keyof typeof artworkSorts)
    : related ? "similar" : params.has("after") || params.get("view") === "liked" ? "newest" : defaultArtworkSort;
  const seed = params.get("seed") ?? "";
  const rawCategory = params.get("category") ?? "";
  const rawOrientation = params.get("orientation") ?? "";
  return {
    liked: params.get("view") === "liked",
    related,
    fromDiscovery: Boolean(related) && params.get("from") === "discovery",
    query: (params.get("art") ?? "").slice(0, SHARE_CATALOGUE_QUERY_MAX).trim(),
    project: normalizeShareAssetId(params.get("project")) ?? "",
    category: Object.hasOwn(artworkCategories, rawCategory) ? rawCategory : "",
    orientation: Object.hasOwn(artworkOrientations, rawOrientation)
      ? (rawOrientation as keyof typeof artworkOrientations)
      : "any",
    tag: (params.get("tag") ?? "").trim().toLowerCase().slice(0, 48),
    sort,
    seed:
      sort === "random"
        ? /^[a-f0-9]{8}$/.test(seed)
          ? seed
          : crypto.randomUUID().slice(0, 8)
        : "",
    locate: normalizeShareAssetId(params.get("locate")) ?? "",
    after: normalizeShareAssetId(params.get("after")) ?? "",
    legacy: !rawSort && params.has("after"),
  };
}

export type ArtworkFilters = ReturnType<typeof artworkFilters>;

export function artworkBrowseParams(params: URLSearchParams) {
  const filters = new URLSearchParams();
  for (const key of ["view", "related", "art", "project", "category", "orientation", "tag", "sort", "seed", "after"]) {
    const value = params.get(key);
    if (value && (key !== "view" || value === "liked")) filters.set(key, value.slice(0, 128));
  }
  if (params.get("from") === "discovery") filters.set("from", "discovery");
  return filters;
}

function relatedSubjectTags(artwork: CatalogueArtwork, edit?: ArtworkCuration) {
  const projectLabel = artworkLabel(artwork.project).toLowerCase();
  return new Set([...artwork.subjectTags, ...(edit?.tags ?? [])]
    .filter((tag) => artworkLabel(tag).toLowerCase() !== projectLabel));
}

function sharedSubjectTags(artwork: CatalogueArtwork, tags: ReadonlySet<string>, edit?: ArtworkCuration) {
  const subjectTags = new Set([...artwork.subjectTags, ...(edit?.tags ?? [])]);
  return [...subjectTags].filter((tag) => tags.has(tag));
}

export async function discoveryLikedArtwork(
  catalogue: readonly CatalogueArtwork[],
  likes: ReadonlyMap<string, string>,
  curation: ArtworkCuration[] = [],
) {
  const candidates = catalogue.filter(({ assetId, hiddenFromGallery }) => !hiddenFromGallery && likes.has(assetId));
  const checked = await Promise.all(candidates.slice(0, 12).map(async (artwork) =>
    likes.get(artwork.assetId) === await artworkRevision(artwork) ? artwork : null,
  ));
  const edits = new Map(curation.map((item) => [item.assetId, item]));
  return checked.flatMap((artwork) => artwork ? [artwork] : []).slice(0, 3).map((artwork) => {
    const tags = relatedSubjectTags(artwork, edits.get(artwork.assetId));
    const hasRelated = tags.size > 0 && catalogue.some((candidate) =>
      candidate.assetId !== artwork.assetId && !candidate.hiddenFromGallery &&
      sharedSubjectTags(candidate, tags, edits.get(candidate.assetId)).length > 0,
    );
    return { artwork, hasRelated };
  });
}

export function relatedArtworkHref(assetId: string, fromDiscovery = false) {
  const params = new URLSearchParams({ related: assetId });
  if (fromDiscovery) params.set("from", "discovery");
  return `/share?${params}`;
}

export function galleryHref(
  filters: ArtworkFilters,
  updates: Partial<ArtworkFilters> = {},
) {
  const state = { ...filters, ...updates };
  const defaultSort = state.related ? "similar" : state.liked ? "newest" : defaultArtworkSort;
  const sort = state.sort === "similar" && !state.related ? defaultSort : state.sort;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({
    view: state.liked ? "liked" : "",
    related: state.related,
    from: state.related && state.fromDiscovery ? "discovery" : "",
    art: state.query,
    project: state.project,
    category: state.category,
    orientation: state.orientation !== "any" ? state.orientation : "",
    tag: state.tag,
    sort: sort !== defaultSort || state.after ? sort : "",
    seed: state.sort === "random" ? state.seed : "",
    after: state.after,
  }))
    if (value) params.set(key, value);
  return params.size ? `/share?${params}` : "/share";
}

function shuffleKey(id: string, seed: string) {
  let hash = Number.parseInt(seed, 16) | 0;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x45d9f3b);
  return (hash ^ (hash >>> 16)) >>> 0;
}

export function compareArtworkScores(a?: SocialReview, b?: SocialReview) {
  return (b?.score ?? -1) - (a?.score ?? -1);
}

let titleCollator: Intl.Collator | undefined;

export function galleryPage(
  catalogue: CatalogueArtwork[],
  curation: ArtworkCuration[],
  filters: ArtworkFilters,
  likedIds?: ReadonlySet<string>,
  reviews?: ReadonlyMap<string, SocialReview | undefined>,
) {
  const edits = new Map(curation.map((item) => [item.assetId, item]));
  const visible = filters.liked
    ? catalogue.filter((item) => likedIds?.has(item.assetId))
    : catalogue;
  const all = visible.map((item) => {
    const edit = edits.get(item.assetId);
    return {
      ...item,
      featured: edit?.featured ?? false,
      tags: [...new Set([...item.tags, ...(edit?.tags ?? [])])],
    };
  });
  const projects = [...new Set(all.map((item) => item.project))].sort((a, b) =>
    artworkLabel(a).localeCompare(artworkLabel(b)),
  );
  const tags = [...new Set(all.map((item) => item.tags).flat())].sort();
  const categories = [...new Set(all.map((item) => item.category))].sort();
  const words = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
  const related = filters.related
    ? catalogue.find((item) => item.assetId === filters.related)
    : undefined;
  const relatedTags = related ? relatedSubjectTags(related, edits.get(related.assetId)) : new Set<string>();
  const relations = new Map<string, { sharedTags: string[]; sameProject: boolean; score: number }>();
  let matches = all.filter((item) => {
    if (filters.project && item.project !== filters.project) return false;
    if (filters.category && item.category !== filters.category) return false;
    if (filters.orientation !== "any") {
      const width = item.original?.width;
      const height = item.original?.height;
      if (!width || !height) return false;
      if (
        (filters.orientation === "landscape" && width <= height) ||
        (filters.orientation === "portrait" && width >= height) ||
        (filters.orientation === "square" && width !== height)
      )
        return false;
    }
    if (filters.tag && !item.tags.includes(filters.tag)) return false;
    const text = [
      item.title,
      item.alt,
      item.description,
      artworkLabel(item.project),
      item.credit,
      ...item.tags,
    ]
      .join(" ")
      .toLowerCase();
    if (!words.every((word) => text.includes(word))) return false;
    if (!filters.related) return true;
    if (!related || item.assetId === related.assetId) return false;
    const sameProject = item.project === related.project;
    const sharedTags = sharedSubjectTags(item, relatedTags, edits.get(item.assetId));
    if (!sharedTags.length) return false;
    relations.set(item.assetId, {
      sharedTags,
      sameProject,
      score: sharedTags.length * 4 + Number(sameProject) * 2 + Number(item.category === related.category),
    });
    return true;
  });
  const idOrder = (a: CatalogueArtwork, b: CatalogueArtwork) =>
    a.assetId.localeCompare(b.assetId, "en");
  const newest = (a: CatalogueArtwork, b: CatalogueArtwork) =>
    b.reviewedAt.localeCompare(a.reviewedAt) || idOrder(a, b);
  // A seed belongs to this page request. Compute each key once before sorting.
  if (filters.sort === "random" && !filters.legacy) {
    const keyed = matches.map(item => ({ item, key: shuffleKey(item.assetId, filters.seed) }));
    keyed.sort((a, b) => a.key - b.key || idOrder(a.item, b.item));
    matches = keyed.map(({ item }) => item);
  } else matches.sort((a, b) => {
    if (filters.legacy) return a.assetId < b.assetId ? -1 : 1;
    switch (filters.sort) {
      case "clef":
      case "clef-variety":
        return (
          compareArtworkScores(
            reviews?.get(a.assetId),
            reviews?.get(b.assetId),
          ) || idOrder(a, b)
        );
      case "featured":
        return Number(b.featured) - Number(a.featured) || newest(a, b);
      case "oldest":
        return (
          (a.reviewedAt || "9999").localeCompare(b.reviewedAt || "9999") ||
          idOrder(a, b)
        );
      case "title":
        titleCollator ??= new Intl.Collator("en", { sensitivity: "base" });
        return titleCollator.compare(a.title, b.title) || idOrder(a, b);
      case "similar":
        return relations.get(b.assetId)!.score - relations.get(a.assetId)!.score || newest(a, b);
      default:
        return newest(a, b);
    }
  });
  // The first piece from each project gets a turn. Keep curated work first
  // within each project without treating shared hosting folders as a series.
  if (
    filters.sort === "featured" &&
    !filters.legacy &&
    !filters.related &&
    !filters.project &&
    !filters.tag &&
    !filters.query
  ) {
    const projectsSeen = new Map<string, number>();
    const rank = new Map(
      matches.map((item) => {
        const project = projectsSeen.get(item.project) ?? 0;
        projectsSeen.set(item.project, project + 1);
        return [item.assetId, project];
      }),
    );
    matches.sort((a, b) => rank.get(a.assetId)! - rank.get(b.assetId)!);
  }
  if (filters.sort === "clef-variety" && reviews) {
    // Give each project a turn within the same quarter-point score band.
    const rounds = new Map<string, number>();
    const order = new Map(
      matches.map((item, position) => {
        const score = reviews.get(item.assetId)?.score;
        const band = score === undefined ? -1 : Math.floor(score * 4);
        const key = `${band}:${item.project}`;
        const round = rounds.get(key) ?? 0;
        rounds.set(key, round + 1);
        return [item.assetId, { band, round, position }];
      }),
    );
    matches.sort((a, b) => {
      const left = order.get(a.assetId)!;
      const right = order.get(b.assetId)!;
      return (
        right.band - left.band ||
        left.round - right.round ||
        left.position - right.position
      );
    });
  }
  const cursor = filters.legacy
    ? matches.filter((item) => item.assetId <= filters.after).length
    : filters.after
      ? matches.findIndex((item) => item.assetId === filters.after) + 1
      : 0;
  // Resolve a returning artwork inside the authorised, filtered result set.
  // A fragment alone cannot address cards outside the server-rendered page.
  const located = filters.locate ? matches.findIndex(item => item.assetId === filters.locate) : -1;
  const start = located >= 0 && (located < cursor || located >= cursor + 24) ? located : cursor;
  const items = matches.slice(start, start + 24);
  return {
    items: items.map((item) => ({
      ...item,
      social: reviews?.get(item.assetId),
      relation: relations.get(item.assetId),
    })),
    located: located >= 0,
    start,
    total: matches.length,
    relatedTitle: related?.title,
    relatedProject: related?.project,
    projects,
    tags,
    categories,
    nextAfter:
      start + items.length < matches.length
        ? (items.at(-1)?.assetId ?? null)
        : null,
  };
}
