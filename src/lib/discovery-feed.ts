import type { CatalogueArtwork } from "./share-catalogue-asset.ts";
import { artworkRevision } from "./share-catalogue-asset.ts";
import type { DiscoveryFeedbackSignal } from "./share-feedback.ts";
import type { DecisionTasteSignal } from "./discovery-taste.ts";
import { artworkLabel, type ArtworkCuration } from "./share-gallery.ts";

export type DiscoverySignal = DiscoveryFeedbackSignal | DecisionTasteSignal;

export interface DiscoveryPick {
  artwork: CatalogueArtwork;
  reason: string;
  evidence: string[];
  contrast: CatalogueArtwork | null;
  liked: boolean;
  less: boolean;
  skipped: boolean;
}

export interface DiscoveryFeed {
  picks: DiscoveryPick[];
  positiveCount: number;
  negativeCount: number;
  skippedCount: number;
  decisionCount: number;
}

const pickCount = 8;
const startingPicks = ["bogan-hustler-game-cover", "maestro-brand-avatar-ember"];

function shuffleKey(id: string, seed: string) {
  let hash = 2166136261;
  for (const char of id + seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash ^ (hash >>> 16)) >>> 0;
}

function subjectTags(artwork: CatalogueArtwork, curation?: ArtworkCuration) {
  return new Set([...artwork.subjectTags, ...(curation?.tags ?? [])]);
}

function sharedTags(left: CatalogueArtwork, right: CatalogueArtwork, edits: Map<string, ArtworkCuration>) {
  const tags = subjectTags(left, edits.get(left.assetId));
  return [...subjectTags(right, edits.get(right.assetId))].filter((tag) => tags.has(tag));
}

function sameCategory(left: CatalogueArtwork, right: CatalogueArtwork) {
  return left.category === right.category;
}

function differentDirection(left: CatalogueArtwork, right: CatalogueArtwork, edits: Map<string, ArtworkCuration>) {
  return left.assetId !== right.assetId && left.project !== right.project && sharedTags(left, right, edits).length === 0;
}

export async function currentDiscoverySignals(
  catalogue: readonly CatalogueArtwork[],
  signals: readonly DiscoverySignal[],
) {
  const byId = new Map(catalogue.map((artwork) => [artwork.assetId, artwork]));
  const checked = await Promise.all(signals.map(async (signal) => {
    const artwork = byId.get(signal.assetId);
    return artwork && await artworkRevision(artwork) === signal.revision ? signal : null;
  }));
  return checked.flatMap((signal) => signal ? [signal] : []);
}

export function rankDiscovery(
  catalogue: readonly CatalogueArtwork[],
  curation: ArtworkCuration[],
  signals: readonly DiscoverySignal[],
  seed = "maestro",
): DiscoveryFeed {
  const edits = new Map(curation.map((item) => [item.assetId, item]));
  const byId = new Map(catalogue.map((artwork) => [artwork.assetId, artwork]));
  const visible = catalogue.filter((artwork) => !artwork.hiddenFromGallery);
  const feedbackSignals = signals.filter((signal): signal is DiscoveryFeedbackSignal => "liked" in signal);
  const decisionSignals = signals.filter((signal): signal is DecisionTasteSignal => "source" in signal);
  const positive = signals.filter((signal) =>
    "source" in signal ? signal.preference === "positive" :
      signal.liked || (signal.vote === "up" && !signal.quickOnly),
  );
  const negative = signals.filter((signal) =>
    "source" in signal ? signal.preference === "negative" :
      signal.discoverySignal === "less" || (signal.vote === "down" && !signal.quickOnly),
  );
  const skipped = new Set(feedbackSignals.filter((signal) => signal.discoverySignal === "skip").map((signal) => signal.assetId));
  const positiveSources = positive.flatMap((signal) => {
    const artwork = byId.get(signal.assetId);
    return artwork ? [{ artwork, signal }] : [];
  });
  const negativeSources = negative.flatMap((signal) => {
    const artwork = byId.get(signal.assetId);
    return artwork ? [{ artwork, signal }] : [];
  });
  const positiveArtwork = positiveSources.map(({ artwork }) => artwork);
  const negativeArtwork = negativeSources.map(({ artwork }) => artwork);
  const positiveProjects = new Set(positiveArtwork.map((artwork) => artwork.project));
  const positiveCategories = new Set(positiveArtwork.map((artwork) => artwork.category));
  const positiveTags = new Set(positiveArtwork.flatMap((artwork) => [...subjectTags(artwork, edits.get(artwork.assetId))]));
  const negativeProjects = new Set(negativeArtwork.map((artwork) => artwork.project));
  const negativeTags = new Set(negativeArtwork.flatMap((artwork) => [...subjectTags(artwork, edits.get(artwork.assetId))]));

  function affinity(artwork: CatalogueArtwork) {
    const tags = subjectTags(artwork, edits.get(artwork.assetId));
    const positiveTagMatches = [...tags].filter((tag) => positiveTags.has(tag));
    const negativeTagMatches = [...tags].filter((tag) => negativeTags.has(tag));
    const score =
      Number(positiveProjects.has(artwork.project)) * 5 +
      Math.min(positiveTagMatches.length, 3) * 2 +
      Number(positiveCategories.has(artwork.category)) -
      Number(negativeProjects.has(artwork.project)) * 4 -
      Math.min(negativeTagMatches.length, 2) * 2 -
      Number(skipped.has(artwork.assetId));
    return { score, positiveTagMatches, negativeTagMatches };
  }

  function reason(artwork: CatalogueArtwork) {
    const { positiveTagMatches } = affinity(artwork);
    const source = positiveSources.find(({ artwork: candidate }) =>
      candidate.project === artwork.project || sharedTags(candidate, artwork, edits).length > 0,
    );
    if (source) {
      const evidence = ["source" in source.signal
        ? `Because your saved Decision on ${source.artwork.title} supports this direction`
        : `Because you liked ${source.artwork.title}`];
      if ("source" in source.signal) evidence.push(`Decision choice: ${source.signal.choice}`);
      if (positiveTagMatches.length) evidence.push(`Shared ${positiveTagMatches.map(artworkLabel).join(", ")}`);
      return { reason: evidence[0], evidence };
    }
    if (!positiveArtwork.length && startingPicks.includes(artwork.assetId))
      return {
        reason: "A current project pick from Share",
        evidence: ["Finished work from Bogan Hustler and the Maestro creative collection starts this round."],
      };
    if (!positiveProjects.has(artwork.project) && !positiveCategories.has(artwork.category)) {
      return {
        reason: `A different direction from ${artworkLabel(artwork.project)}`,
        evidence: ["Kept outside your recent favourites to leave room for a surprise."],
      };
    }
    return {
      reason: `A fresh pick from ${artworkLabel(artwork.project)}`,
      evidence: [`Selected from the public Share catalogue · ${artwork.category.replaceAll("-", " ")}`],
    };
  }

  function contrastFor(artwork: CatalogueArtwork) {
    return visible
      .filter((candidate) => differentDirection(artwork, candidate, edits))
      .sort((left, right) =>
        Number(sameCategory(right, artwork)) - Number(sameCategory(left, artwork)) ||
        shuffleKey(left.assetId, seed) - shuffleKey(right.assetId, seed),
      )[0] ?? null;
  }

  const ranked = visible.map((artwork) => ({ artwork, ...affinity(artwork) })).sort((left, right) =>
    right.score - left.score ||
    shuffleKey(left.artwork.assetId, seed) - shuffleKey(right.artwork.assetId, seed),
  );
  const chosen: CatalogueArtwork[] = [];
  const projects = new Map<string, number>();
  const categories = new Map<string, number>();
  function take(candidates: CatalogueArtwork[], count: number, maxPerProject = 2) {
    for (const artwork of candidates) {
      if (chosen.length >= pickCount || count <= 0) break;
      if (chosen.includes(artwork) || (projects.get(artwork.project) ?? 0) >= maxPerProject) continue;
      chosen.push(artwork);
      projects.set(artwork.project, (projects.get(artwork.project) ?? 0) + 1);
      categories.set(artwork.category, (categories.get(artwork.category) ?? 0) + 1);
      count--;
    }
  }

  if (!signals.length)
    take(startingPicks.flatMap((assetId) => {
      const artwork = byId.get(assetId);
      return artwork && !artwork.hiddenFromGallery ? [artwork] : [];
    }), 2);
  take(ranked.filter((item) => item.score > 0).map((item) => item.artwork), 2);
  take(ranked.filter((item) =>
    !positiveProjects.has(item.artwork.project) && !positiveCategories.has(item.artwork.category),
  ).map((item) => item.artwork), 2);
  take(ranked.filter((item) => negativeArtwork.some((negative) =>
    sameCategory(item.artwork, negative) && differentDirection(item.artwork, negative, edits),
  )).map((item) => item.artwork), 1);
  take(ranked.map((item) => item.artwork), pickCount);

  const signalByAsset = new Map(feedbackSignals.map((signal) => [signal.assetId, signal]));
  return {
    picks: chosen.map((artwork) => {
      const signal = signalByAsset.get(artwork.assetId);
      return {
        artwork,
        ...reason(artwork),
        contrast: contrastFor(artwork),
        liked: Boolean(signal?.liked),
        less: signal?.discoverySignal === "less",
        skipped: signal?.discoverySignal === "skip",
      };
    }),
    positiveCount: positive.length,
    negativeCount: negative.length,
    skippedCount: skipped.size,
    decisionCount: decisionSignals.length,
  };
}
