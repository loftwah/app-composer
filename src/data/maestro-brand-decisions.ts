import { designCaptureUrl, type Decision } from "../lib/portfolio-decision-contract.ts";
import captures from "./maestro-brand-captures.json" with { type: "json" };

export const maestroBrandCollection = "/share?tag=maestro-brand";
const origin = "https://composer.loftwah.com";
type Option = Decision["options"][number];
type Candidate = keyof typeof captures;

const option = (id: string, title: string, pitch: string, outcome: string, pro: string, con: string): Option =>
  ({ id, title, pitch, outcome, pro, con });

function visual(id: Candidate, title: string, pitch: string, outcome: string, pro: string, con: string): Option {
  return { ...option(id, title, pitch, outcome, pro, con), capture: captures[id] };
}

const brandSource = { label: "Browse the Maestro identity studies", url: origin + maestroBrandCollection };
const paletteComparisons = [
  ["Maestro · phone light", "palette-maestro-phone-light"],
  ["Maestro · phone dark", "palette-maestro-phone-dark"],
  ["Maestro · desktop light and dark", "palette-maestro-desktop"],
  ["Academy · phone light", "palette-academy-phone-light"],
  ["Academy · phone dark", "palette-academy-phone-dark"],
  ["Academy · desktop light and dark", "palette-academy-desktop"],
] as const;


export const maestroBrandDecisions = {
  palette: {
    baseline: "palette-oxblood-red",
    id: "maestro-academy-accent",
    question: "Which accent feels like Maestro?",
    context: "Compare the mark, Search focus ring and Academy return link in both themes. Open a full-size pair for each screen and device. Oxblood red is on the left and ink blue is on the right.",
    category: "Creative review",
    maxSelections: 1,
    sources: [
      ...paletteComparisons.map(([label, key]) => ({ label, url: origin + designCaptureUrl(captures[key].digest) })),
      { label: "Open the current Maestro Academy", url: "https://maestro.loftwah.com/maestro-academy/" },
      brandSource,
    ],
    options: [
      visual("palette-oxblood-red", "Oxblood red", "A red cue on white or graphite.", "Apply the red roles across Maestro and Academy after approval.", "Has the warmth of a record label.", "Error controls need clear wording and a separate treatment."),
      visual("palette-ink-blue", "Ink blue", "A blue cue on white or graphite.", "Apply the blue roles across Maestro and Academy after approval.", "Links and focus stand out against both neutral surfaces.", "The mark relies more on its shape to stand out among blue interfaces."),
    ],
  },
  logo: {
    baseline: "current-mark",
    id: "maestro-brand-logo",
    question: "Which symbol should people recognise as Maestro?",
    context: "These are the 3 December studies. The live mark now uses Ink blue. Compare the original shapes at full size, in a tab and in a circular avatar. Pick up to two to develop. If the shape feels familiar for the wrong reason, tell us what it reminds you of.",
    category: "Creative review",
    maxSelections: 2,
    sources: [brandSource],
    options: [
      visual("current-mark", "Merging Blocks", "The orange icon used in the December 2026 study.", "Compare the original blocks with the musical symbols.", "Already recognisable where Maestro is installed.", "The musical connection comes from the name and surrounding work."),
      visual("logo-downbeat", "Downbeat", "An ivory M with a small orange cue.", "Develop a conductor-led mark for the product.", "Connects the name with a gesture people can recognise.", "The small orange stroke needs to survive favicon size."),
      visual("logo-accent", "Accent", "An abstract arrangement mark on signature orange.", "Develop a symbol independent of the letter M.", "Strong at a glance on a square canvas.", "Takes longer to associate with the name."),
      visual("logo-baton", "Baton", "A folded orange M with a moving tip.", "Keep a hint of the original forward motion.", "Keeps the colour and directional shape familiar.", "Can read as a release arrow more than a musical gesture."),
      visual("logo-letterpress", "Letterpress", "A compact lowercase monogram.", "Explore a heavier printed mark for the icon.", "Has the weight to hold up in a small social crop.", "May feel closer to a game studio than a conductor."),
    ],
  },
  avatar: {
    baseline: "avatar-print",
    id: "maestro-brand-avatar",
    question: "Which avatar would you put on the Maestro accounts first?",
    context: "Compare Light Print, Enamel and Ember with the proposed new icon. Think about picking out the account in a busy feed. We can use your choice to guide the icon finish and crop.",
    category: "Creative review",
    maxSelections: 1,
    sources: [brandSource],
    options: [
      visual("avatar-print", "Light Print", "Orange on paper white.", "Use the simplest light avatar.", "The mark stays sharp at small sizes.", "Can blend into a light feed."),
      visual("avatar-enamel", "Enamel", "A white badge on an orange instrument panel.", "Use a physical finish with the original campaign colours.", "Easy to spot in a mixed feed.", "The enamel detail disappears at small sizes."),
      visual("avatar-ember", "Ember", "A dark equipment finish with a warm edge.", "Use the darker treatment across social profiles.", "Closer to the workshop imagery.", "Needs a clear edge against a dark feed."),
      visual("logo-downbeat", "Downbeat", "The new conductor-inspired monogram.", "Try a new shape as the account avatar.", "Links the profile to Maestro’s musical character.", "It takes time to build recognition for a new symbol."),
    ],
  },
  wordmark: {
    baseline: "banner-workbench",
    id: "maestro-brand-wordmark",
    question: "How should the Maestro name look when it stands alone?",
    context: "Compare the serif wordmark with the type on the Workbench and Paper Studio banners. Tell us where “by Loftwah” needs to be visible. Point out a letter or detail you want kept.",
    category: "Creative review",
    maxSelections: 1,
    sources: [brandSource],
    options: [
      visual("card-wordmark", "Concert lettering", "An ivory serif wordmark on ink with one orange cue.", "Make the name itself carry the musical identity.", "Legible enough to use by itself on a cover.", "Requires a compact lockup for tight product headers."),
      visual("banner-workbench", "Workshop lettering", "The original heavy sans on a dark workshop cover.", "Keep the direct wordmark with more expressive artwork.", "Reads quickly in dense surfaces.", "Shares a voice with a lot of software brands."),
      visual("banner-paper-studio", "Editorial lettering", "Black type and a bright orange mark on paper.", "Build around a lighter, print-inspired treatment.", "Keeps the creator credit readable.", "Depends more on composition for musical character."),
    ],
  },
  banner: {
    baseline: "banner-workbench",
    id: "maestro-brand-banner",
    question: "Which cover feels right for Maestro when someone lands on the profile?",
    context: "Imagine the avatar overlaid at the left of these covers. Pick a lead direction and tell us which image you’d click through from.",
    category: "Creative review",
    maxSelections: 1,
    sources: [brandSource],
    options: [
      visual("banner-private-press", "Private Press", "A baton and warm stage light on deep ink.", "Lead the social profiles with a musical image.", "The musical reference is clear without extra copy.", "Explains less about the product on its own."),
      visual("banner-workbench", "Workbench", "The lit machine and folded app plan.", "Lead with the act of building software.", "Connects the banner to the existing campaign.", "Less of the musical character comes through."),
      visual("banner-paper-studio", "Paper Studio", "A paper plan becomes a bright orange object.", "Lead with a warm editorial treatment.", "Uses the house palette with a different mood.", "The pale edge can merge with a bright interface."),
    ],
  },
  positioning: {
    id: "maestro-brand-positioning",
    question: "What should make Maestro feel exclusive?",
    context: "Maestro’s name has a musical meaning. Tell us what should carry that through on the site and in public work, and what you’d leave out. Think about what you would notice on the site, in a new release or in a private review.",
    category: "Product direction",
    maxSelections: 2,
    sources: [brandSource],
    options: [
      option("craft", "The care in the work", "Make each piece feel deliberately made.", "Prove it with typography, finish and strong examples.", "The feeling carries from a favicon to a film.", "The craft has to hold up across releases."),
      option("editions", "A small selection of standout releases", "Give a few exceptional pieces room in Share.", "Use a release-led showcase for selected work.", "Gives people something memorable to come back for.", "A small shelf represents less of the catalogue."),
      option("studio-reviews", "A closer look at the studio", "Show private work-in-progress and open reviews where they make sense.", "Explore a more direct relationship around work in progress.", "Makes it easier to help shape work early.", "Needs an ongoing reason for people to return."),
    ],
  },
  layout: {
    id: "maestro-brand-home-layout",
    question: "What should lead on the Maestro homepage?",
    context: "Open the homepage on your phone and think about the first thing you’d tap. Tell us what should lead, what should move and where the first useful action belongs. A screenshot or a sentence is enough.",
    category: "Product direction",
    maxSelections: 1,
    sources: [{ label: "Open the current homepage", url: origin }, brandSource],
    options: [
      option("first-app", "Start a first app", "Put the working route up front and let the artwork frame it.", "Keep the primary entry focused on building.", "A new visitor can act straight away.", "Less room for the musical identity in the opening."),
      option("signature", "Lead with a signature image", "Open with a strong, unmistakably Maestro composition.", "Show the name, work and a clear action in one opening.", "The identity gets a full first impression.", "A large image can push practical details down on phones."),
      option("finished-work", "Open a finished project", "Lead with a named app, film or release people can inspect.", "Use one current project to prove what Maestro does.", "Shows a tangible outcome right away.", "The opening needs a dependable pipeline of standout work."),
    ],
  },
  share: {
    id: "maestro-brand-share-layout",
    question: "How should Share open when you’re reviewing a new collection?",
    context: "Browse this collection and open a piece you’d use. Tell us whether you wanted a faster comparison, a bigger lead piece or fewer controls in the way.",
    category: "Working preferences",
    maxSelections: 1,
    sources: [brandSource, { label: "Open the main Share wall", url: origin + "/share" }],
    options: [
      option("mixed", "Let me scan the whole set", "Show different formats together.", "Keep the working artwork wall as the opening.", "Supports quick comparisons across categories.", "Three similar marks can be hard to compare in a mixed wall."),
      option("lead", "Show one outstanding piece first", "Lead a collection with the piece that best explains it.", "Give the intent and one piece a larger first view.", "Works well when the lead can earn the space.", "Pushes the rest of the set further down."),
      option("compare", "Put close alternatives side by side", "Group logo, avatar and cover options by the choice they answer.", "Give owner reviews a comparison-first view.", "Helps find the meaningful differences.", "Adds a separate view for the same work."),
    ],
  },
} satisfies Record<string, Omit<Decision, "project" | "tags">>;

export type MaestroBrandQuestion = keyof typeof maestroBrandDecisions;

export const maestroBrandDecisionBriefs: Decision[] = Object.values(maestroBrandDecisions).map(
  (decision) => ({ ...decision, project: "Maestro", tags: ["maestro-brand"] }),
);

export const maestroBrandCaptureDigests = Object.values(captures).map(({ digest }) => digest);
