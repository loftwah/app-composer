import type { D1Database } from "@cloudflare/workers-types";
import { PluginRouteError } from "emdash";
import { adminDecisions, type Decision } from "./portfolio-decision-contract.ts";
import { artworkRevision, publicShareArtwork } from "./share-catalogue-asset.ts";
import { artworkLabel } from "./share-gallery.ts";
import { storeDecisionBrief } from "./portfolio-decisions.ts";

const origin = "https://composer.loftwah.com";

export async function askAboutArtwork(
  db: D1Database,
  owner: string,
  id: string,
  expected: string,
  intent: "investigate" | "implement" = "investigate",
) {
  const result = await publicShareArtwork(id);
  if (result.status !== 200)
    throw new PluginRouteError(
      result.status === 404 ? "NOT_FOUND" : "CATALOGUE_UNAVAILABLE",
      "This artwork could not be opened from the live Share catalogue.",
      result.status === 404 ? 404 : 503,
    );
  const { artwork } = result;
  const revision = await artworkRevision(artwork);
  if (revision !== expected)
    throw new PluginRouteError(
      "ARTWORK_CHANGED",
      "This piece changed. Refresh the Share index before reviewing it.",
      409,
    );
  const implementing = intent === "implement";
  const brief: Decision = {
    id: `art-${revision.slice(0, 40)}-${intent}`,
    interview: "artwork",
    category: implementing ? "Product direction" : "Creative review",
    tags: [implementing ? "implementation" : "artwork"],
    project: implementing ? artworkLabel(artwork.project) : "Share artwork",
    subject: {
      assetId: artwork.assetId,
      revision,
      thumbnailUrl: artwork.thumbnailUrl,
    },
    question: implementing
      ? `What should we build from “${artwork.title.slice(0, 120)}”?`
      : `What should we do with “${artwork.title.slice(0, 137)}”?`,
    context: implementing
      ? "Open the original piece before answering. Name the working version, exact revision or project where this should be used. This records direction; it does not grant publication or execution permission."
      : "Open the original piece before answering. Use the note to name a campaign or say what specifically works, fails or needs another attempt.",
    reviewCopy: {
      title: implementing ? "Choose the next build" : "Choose the next move",
      explanation: implementing
        ? "Your answer turns this reference into a scoped implementation brief."
        : "Your answer records what to do with this exact artwork revision.",
    },
    maxSelections: 1,
    sources: [
      {
        label: "Open the original artwork preview",
        url: artwork.previewUrl,
      },
      {
        label: "Open Share for current source and credits",
        url: `${origin}/share/artwork/${artwork.assetId}`,
      },
    ],
    options: (implementing ? [
      ["build", "Build a working version"],
      ["revise", "Revise this exact piece"],
      ["apply", "Use it in a named project"],
      ["reference", "Keep it as a reference"],
    ] : [
      ["feature", "Consider it for a specific campaign"],
      ["keep", "Keep it findable as it is"],
      ["revise", "Revise it before featuring it"],
      ["reference", "Keep it as a reference only"],
      ["pass", "Show me less work like this"],
    ]).map(([id, title]) => ({
      id,
      title,
      pitch: "",
      outcome: "",
      pro: "",
      con: "",
    })),
  };
  const saved = await storeDecisionBrief(db, owner, brief);
  return {
    ...saved,
    url: `${adminDecisions}?id=${brief.id}`,
    assetId: artwork.assetId,
    revision,
  };
}
