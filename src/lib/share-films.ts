import { z } from "zod";
import recordings from "../editorial/notebooklm/recordings.json" with { type: "json" };
import { appComposerTour } from "./app-composer-tour.mjs";
import { doomEdge } from "./doom-edge.mjs";
import { maestroAuthorship } from "./maestro-authorship.mjs";
import { tinnitusLabMedia } from "./tinnitus-lab.mjs";
import { readBoundedJson } from "./share-catalogue-asset.ts";

export const studioFilmPath = "/media-studio/watch/studio-social-kit";

export const appComposerTourFilm = {
  id: "app-composer-tour",
  title: appComposerTour.title,
  href: appComposerTour.path,
  detail: "2:17 · Dean Lofts introduces the platform, the apps and what we’re building next.",
  revision: appComposerTour.revision,
} as const;

export const doomEdgeFilm = {
  id: "doom-edge",
  title: doomEdge.title,
  href: doomEdge.path,
  detail: "The first 387 frames all showed the same picture. Follow the fix and watch the DOOM engine run in a Linux guest inside a Durable Object.",
  revision: "d5c40b45d16e93ec3ad05c30e9bb63ace634aaf92638d3acca7ba8c7e1d0eaf2",
} as const;

export const tinnitusLabFilm = {
  id: "tinnitus-lab",
  title: tinnitusLabMedia.title,
  href: tinnitusLabMedia.path,
  detail: "2 min 36 sec · Dean Lofts presents a research demo for the hours between hearing appointments.",
  revision: tinnitusLabMedia.revision,
} as const;

export const depotArticle = "/articles/depot-agent-feedback-loop";
export const depotFilms = [
  {
    id: "depot-part-one",
    part: "Part 1",
    title: "Built for the Way We Build Now",
    duration: "3:35",
    href: depotArticle + "#part-one",
    revision: "72e410c52db77d6035f7ba861efc89a8a1bc278133a58ced9bf0003e060fd2af",
  },
  {
    id: "depot-part-two",
    part: "Part 2",
    title: "From Customer Behaviour to Deployed Code",
    duration: "4:09",
    href: depotArticle + "#part-two",
    revision: "872de2248bb30c9ddfdba02c7e2cf4975b3f139c639d4566e81cbe09f32ba3f3",
  },
] as const;

export const shareFilms = [
  { id: "studio-social-kit", title: "One image. Four social sizes.", href: `${studioFilmPath}.mp4`, revision: "f7f72173c14167a47f86e83b3078eff5ebeef8e6e4248734edec1c5a3f1f3c2a" },
  { id: "studio-teaser", title: "Media Studio in 30 seconds", href: "/media-studio/films#studio-teaser", detail: "30 seconds · Vertical teaser", revision: "6726f9dfe1c6e9ef1724700dd8c7c701cdaffcc973e673c17cbb9b68fdee25a0" },
  { id: "take-it-with-you", title: "App Composer · Take it with you", href: "/brand/campaign/take-it-with-you-20261118.mp4", detail: "10.5 seconds · A workshop commercial made in ElevenCreative", revision: "187134b76dc0687d95e263d7b3bb2b7cf6507affb4204e61c2badaeff567d046" },
  { id: "studio-showcase", title: "Build an owned Media Studio", href: "/media-studio#watch", detail: "82 seconds · From Init to a published result", revision: "a5e2636d05ccc4a2adc978a2573f0238143c0feab09f6c427fd043605561a345" },
  { id: "pippa-clip", title: "Clip Pippa’s animation", href: "/media-studio/tutorial#pippa-demo", detail: "Studio demo · Video Clip", revision: "12f4e3331a61d404ddfeaace4f525d3446926daee549836d50b01289a325f390" },
  { id: "after-hours-trim", title: "Trim the After Hours track", href: "/media-studio/tutorial#audio-trim-demo", detail: "Studio demo · Audio Trim on a phone", revision: "3c8459e4be21f88ed8e63d094d2a38a83124380178d1d28e121176b2232bb1c5" },
  { id: "paper-light", title: "Paper & Light", href: "https://media.loftwah.com/p/Na9FNUB_VhzZ7zA9", detail: "A finished film assembled in Media Studio", revision: "f2658e4afa20463a88dd346cff7b8c19dcf94f37c675a7651ce76a421c68cc67" },
  { id: "setup-to-software", title: "From setup to software", href: "https://woodhouse.loftwah.com/share/app-composer/app-composer-20261014.mp4", detail: "15 seconds · App Composer product film", revision: "d7a8d4325ea7be6bfb847e94b2eb3323922e6463635e1f5555ea87dc79be4e0e" },
  { id: "creator-hub", title: "Turn a live example into your own draft", href: "/creator-hub/social-walkthrough-20261112-1080p.mp4", detail: "22 seconds · Creator Hub", revision: "5346a34ad08abf9ed74999ede97f62f0d290782ba1e585dc67b8bb62ecc0a00d" },
  {
    id: "get-weird",
    title: "Loftwah - Get Weird",
    href: "https://fm.loftwah.com/album/the-good-stuff/?video=get-weird-20fdf285.mp4",
    detail: "4 min 39 sec · Pippa’s heard every mix. The spider has a problem with the snare. Track 14 on The Good Stuff. Explicit lyrics.",
    revision: "20fdf28592d6fa95bad35e79704320592caceda052dbe0f2a1c1fe66d64e70d0",
  },
  {
    id: "black-glass",
    title: "LoftwahFM - Black Glass",
    href: "https://fm.loftwah.com/album/refined/?video=black-glass-b45df1af.mp4",
    detail: "4 min 38 sec · A little machine carries the light from its own eye across a flooded city. Track five on Refined.",
    revision: "b45df1af3a71c33ef16728887ed44cf249eeaa98c4aa0a903ce644a8d54cf58e",
  },
  appComposerTourFilm,
  doomEdgeFilm,
  tinnitusLabFilm,
  { id: maestroAuthorship.id, title: maestroAuthorship.title, href: maestroAuthorship.path + "#watch", detail: "5:30 · Dean Lofts tests Pangram and shares how AI helped make the film.", revision: maestroAuthorship.revision },
  { id: "tool-call-race", title: "Tool Call Race", href: "/articles/one-call-many-reads#watch", detail: "95 seconds · Replay four real OpenCode runs and find out why the fastest answer failed.", revision: "f7be261310ed5ef71eb18f9cbf4f4fb9851c997db618c54f3b23f01c984ad9d1" },
] as const;

export const feedbackFilms = [...shareFilms, ...depotFilms] as const;

const briefingAudioRevisions: Readonly<Record<string, string>> = {
  "prompts-to-production": "c236362b817e123d1c7f1e8df4cd854de4abcef132716108430336f85b3118e4",
  "replacing-wordpress": "f19c4d200ee35da5ee1e4f7b7e415021fc062e572967245e92da59f5c4f808b5",
};
export const briefingAudioFeedback = recordings.flatMap(({ id, title }) => {
  const revision = briefingAudioRevisions[id];
  return revision ? [{ id, title, href: `/pitch/briefing#${id}`, revision }] : [];
});

// Reasons are suggestions, not scores. A note can disagree with its vote.
export const filmFeedbackReasons = {
  up: ["Strong opening", "Shows the real workflow", "Easy to follow", "Good pace", "Good sound"],
  down: ["Slow opening", "Hard to read on a phone", "Needs more real product footage", "Unclear next step", "Sound needs work"],
} as const;

export const audioFeedbackReasons = {
  up: ["Clear explanation", "Good pace", "Good sound"],
  down: ["Hard to follow", "Slow pace", "Sound needs work"],
} as const;

export const studioPublicationOrigin = "https://media.loftwah.com";
const studioShowcaseReadUrl = "https://composer-media-studio.loftwah.workers.dev/share-films.json";

const studioShowcaseSchema = z.object({
  version: z.literal(1),
  films: z.array(z.object({
    slug: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
    title: z.string().min(1).max(160),
  })).max(24),
});

export async function loadStudioShowcase() {
  try {
    const signal = AbortSignal.timeout(2_000);
    const response = await fetch(studioShowcaseReadUrl, {
      headers: { Accept: "application/json" },
      redirect: "manual",
      signal,
    });
    if (!response.ok) {
      console.warn("Studio film catalogue returned", response.status);
      await response.body?.cancel().catch(() => {});
      return null;
    }
    const payload = studioShowcaseSchema.safeParse(await readBoundedJson(response, signal));
    if (!payload.success) {
      console.warn("Studio film catalogue returned an invalid payload");
      return null;
    }
    return payload.data.films;
  } catch (error) {
    console.warn("Studio film catalogue request failed", error instanceof Error ? error.name : "unknown");
    return null;
  }
}
