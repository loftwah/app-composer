// Exact pixel crops from docs/design-evidence/20261128/{quick/current-openings,tools-first}.webp.
// These show the earlier layouts, independently of the written options.
export const openingDecisionEvidence = {
  "composer-opening-design": [
    {
      title: "Opening captured 28 November",
      alt: "Composer on a phone with the workshop poster below Build your first app.",
      digest: "9a0d79290de23f79e49ddfeb21d9e0c4c34393f35369f2974887b4d2233629ce",
    },
    {
      title: "Earlier tools-first opening",
      alt: "Composer on a phone with an orange app directory below Build your first app.",
      digest: "aa058dc7401a0361159a4c3c827d8f3990a800f79af744476d591733cc6d7073",
    },
  ],
  "studio-opening-design": [
    {
      title: "Opening captured 28 November",
      alt: "Media Studio on a phone with a compact editing toolbar and the Pick the Original film.",
      digest: "ec443090c03d5dcb94ce962b9c731c8c36887fc989611854cf1ef513e0f843cc",
    },
    {
      title: "Earlier tools-first opening",
      alt: "Media Studio on a phone with three large orange editing actions before the film.",
      digest: "479a35b9151da10aa588571c71abd6e500f0604914ec849dc579667ebe603218",
    },
  ],
  "share-opening-design": [
    {
      title: "Opening captured 28 November",
      alt: "Share on a phone with gallery search, three orange tool cards and the first artwork row.",
      digest: "b37914e6ee42a39fde064ccba479e9bf88f9846083581158719d0deb9fd3b59d",
    },
    {
      title: "Earlier tools-first opening",
      alt: "An earlier Share opening on a phone with a similar tool strip above the artwork wall.",
      digest: "a14075cd9bbe1afed7eed378e67ae3ea8fc26c5bd648210fc4c6bef4b9765751",
    },
  ],
} satisfies Record<string, { title: string; alt: string; digest: string }[]>;

export function openingEvidenceFor(id: string) {
  return Object.hasOwn(openingDecisionEvidence, id)
    ? openingDecisionEvidence[id as keyof typeof openingDecisionEvidence]
    : undefined;
}
