import { campaignLink } from "./campaign-links.ts";
import { blueskyUsage, portfolioBlueskyText } from "./share-approval.ts";
import type { CatalogueArtwork } from "./share-catalogue-asset.ts";

interface CampaignPlacement {
  id: "bluesky" | "message";
  label: string;
  audience: string;
  reason: string;
  effort: string;
  caption: string;
  medium: "social" | "referral";
  angle: string;
}

interface ShareCampaign {
  id: string;
  title: string;
  outcome: string;
  action: string;
  evidenceUrl: string;
  artworkId: string;
  landing: { url: string };
  placements: readonly [CampaignPlacement, CampaignPlacement];
}

const itKeptWorkingCaption = "I just kept asking for crazier and bigger things from the AI, and it kept working.";

export const shareCampaigns = [
  {
    id: "first-app",
    title: "Deploy a first app",
    outcome: "A creator takes a working example all the way to an HTTPS address in their own Cloudflare account.",
    action: "Start the deployment guide",
    evidenceUrl: "https://composer.loftwah.com/creator-hub",
    artworkId: "composer-internet-05-the-small-build",
    landing: { url: "https://composer.loftwah.com/ready/start-for-free" },
    placements: [
      {
        id: "bluesky",
        label: "Bluesky",
        audience: "Developers with an idea and no first deployment",
        reason: "Lead with a concrete finish line and show the guide that gets them there.",
        effort: "One artwork post with a guide link.",
        caption: "Take one small app to a URL you own. Start the guide and share your live result.",
        medium: "social",
        angle: "first-live-url",
      },
      {
        id: "message",
        label: "Direct message",
        audience: "A teammate who wants to try shipping an app",
        reason: "A personal invitation gives two people a reason to try the same guide and compare where they got stuck.",
        effort: "One message to someone who wants to try the guide.",
        caption: "Want to try shipping a tiny app together? Start here. Send me your live URL or the step that got in your way.",
        medium: "referral",
        angle: "build-together",
      },
    ],
  },
  {
    id: "top-nine",
    title: "Make a Top Nine board",
    outcome: "Someone makes a board with nine picks of their own and has something worth showing a friend.",
    action: "Open Top Nine",
    evidenceUrl: "https://composer.loftwah.com/top-nine",
    artworkId: "composer-internet-08-top-nine",
    landing: { url: "https://composer.loftwah.com/top-nine" },
    placements: [
      {
        id: "message",
        label: "Group chat",
        audience: "Friends who already trade game recommendations",
        reason: "A specific prompt gives everyone a theme and makes comparing boards part of the game.",
        effort: "Make your own board first, then send the challenge.",
        caption: "Pick the nine games that made you. No consensus picks. Make a board and drop it here. I want to see the one you almost left off.",
        medium: "referral",
        angle: "nine-games-challenge",
      },
      {
        id: "bluesky",
        label: "Bluesky",
        audience: "People who collect favourites and enjoy other people’s lists",
        reason: "A theme with a personal point of view works even for someone seeing Top Nine for the first time.",
        effort: "One artwork post inviting people to make their own board.",
        caption: "Which nine games made you? Make a board and share your strangest pick.",
        medium: "social",
        angle: "nine-game-exhibition",
      },
    ],
  },
  {
    id: "keep-the-map",
    title: "Hear Who Keeps the Map?",
    outcome: "Someone opens the LoftwahFM album player and starts a track.",
    action: "Open the album player",
    evidenceUrl: "https://composer.loftwah.com/share/who-keeps-the-map",
    artworkId: "map-release-sleeve",
    landing: { url: "https://fm.loftwah.com/album/who-keeps-the-map/" },
    placements: [
      {
        id: "bluesky",
        label: "Bluesky",
        audience: "Listeners who like a record with a story behind it",
        reason: "The sleeve starts the story and the direct link puts the player one click away.",
        effort: "One sleeve image and a link to the record.",
        caption: "Someone took the shortcut off the map. The neighbourhood drew it back in. Hear the record they made about it.",
        medium: "social",
        angle: "shortcut-story",
      },
      {
        id: "message",
        label: "Direct message",
        audience: "A friend who swaps albums and asks where to start",
        reason: "A specific first track gives a listener a low-commitment way into the record.",
        effort: "One personal recommendation with the album link.",
        caption: "Try “Change the Default” when you have a few minutes. It’s my way into Who Keeps the Map? Tell me which track sticks with you.",
        medium: "referral",
        angle: "one-track-first",
      },
    ],
  },
  {
    id: "it-kept-working",
    title: "And it kept working",
    outcome: "Download the meme in landscape, square, portrait feed and story formats.",
    action: "See all sizes",
    evidenceUrl: "https://composer.loftwah.com/campaign/it-kept-working-20261204/source.json",
    artworkId: "it-kept-working",
    landing: { url: "https://composer.loftwah.com/share/artwork/it-kept-working" },
    placements: [
      {
        id: "bluesky",
        label: "Bluesky",
        audience: "People building with AI",
        reason: "Use the classic landscape meme so the setup and punchline fit in one image.",
        effort: "One image and caption.",
        caption: itKeptWorkingCaption,
        medium: "social",
        angle: "classic-meme",
      },
      {
        id: "message",
        label: "Direct message",
        audience: "Someone who kept asking for one more thing",
        reason: "The square version stays legible in a chat preview.",
        effort: "One image or a link to the full pack.",
        caption: itKeptWorkingCaption,
        medium: "referral",
        angle: "square-reaction",
      },
    ],
  },
] as const satisfies readonly ShareCampaign[];

export function shareCampaign(id: string | undefined): ShareCampaign | undefined {
  return shareCampaigns.find((campaign) => campaign.id === id);
}

export function campaignPath(id: string, placement?: CampaignPlacement["id"]): string {
  return "/share/campaigns/" + id + (placement ? "?" + new URLSearchParams({ placement }) : "");
}

export function campaignDraft(
  campaign: ShareCampaign,
  placement: CampaignPlacement,
  artwork: Pick<CatalogueArtwork, "assetId" | "alt" | "credit" | "sourceUrl">,
) {
  if (artwork.assetId !== campaign.artworkId || !artwork.sourceUrl) return null;
  const link = campaignLink(campaign.landing, {
    utm_source: placement.id,
    utm_medium: placement.medium,
    utm_campaign: campaign.id,
    utm_content: placement.angle,
  });
  const text = portfolioBlueskyText(placement.caption, { credit: artwork.credit, projectUrl: link });
  const usage = blueskyUsage(text);
  if (placement.id === "bluesky" && !usage.withinLimit) return null;
  return {
    text,
    link,
    characters: usage.count,
    limit: placement.id === "bluesky" ? usage.limit : null,
    fileName: `${campaign.id}-${placement.id}-draft.txt`,
    fileText: [
      `${campaign.title} · ${placement.label}`,
      "Draft",
      text,
      "Image alt text",
      artwork.alt,
      "Artwork source",
      artwork.sourceUrl,
      "Review the artwork source and confirm reuse rights before sharing.",
    ].join("\n\n") + "\n",
  };
}
