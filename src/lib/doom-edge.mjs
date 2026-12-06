const watch = "/media-studio/watch/";

export const doomEdgePlayback = {
  feature: {
    publicName: "doom-feature-v3.mp4",
    url: watch + "doom-feature-v3.mp4",
    type: "video/mp4",
    key: "articles/doom-edge/d5c40b45/doom-feature-v3.mp4",
  },
  gameplay: {
    publicName: "doom-uninterrupted-d9f0afcc.webm",
    url: watch + "doom-uninterrupted-d9f0afcc.webm",
    type: "video/webm",
    key: "articles/doom-edge/39f3982c/doom-uninterrupted-d9f0afcc.webm",
  },
};

export const doomEdge = {
  title: "Can a Cloudflare Durable Object run DOOM?",
  description: "The first DOOM run delivered 387 copies of one picture. Follow the fix, watch the live Linux guest inside a Durable Object and reproduce the experiment.",
  path: "/doom-edge",
  cover: "/doom-edge/doom-og-v3.jpg",
  coverAlt: "Cover for the DOOM in a Durable Object film.",
  feature: "/doom-edge/doom-feature-v3.mp4",
  captions: "/doom-edge/doom-feature-v3.vtt",
  transcript: "/doom-edge/doom-transcript-v3.txt",
  gameplay: "/doom-edge/doom-uninterrupted-d9f0afcc.webm",
  short: "/doom-edge/doom-short-v3.mp4",
  shortCaptions: "/doom-edge/doom-short-v3.vtt",
  evidence: "/doom-edge/evidence-v1.json",
  lab: "https://composer-doom-game-1509.loftwah.workers.dev",
  repository: "https://github.com/loftwah/app-composer/tree/main/labs/doom-edge",
  issue: "https://github.com/loftwah/app-composer/issues/1509",
};
