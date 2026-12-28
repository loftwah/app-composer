import { designCaptureUrl, type Decision } from "../lib/portfolio-decision-contract.ts";

const origin = "https://composer.loftwah.com";
export const audienceCaptures = {
  earlierPhone: "03eaaa78204bf010d3c325ce3d580cf4e4977ee460102ebdfa500d456564a128",
  earlierDesktop: "a3f2c10bd6ac27dc75d1dead381535a3b95027c733f94f03092dc5e09c8b5d45",
  timelinePhone: "be7a80e018c262b4e86a4f909e1ff1f1541f72e53f6c942afc9f6cd6282cbd76",
  timelineDesktop: "819592556a4e47422e3d1531d07e93fadf3947dc1395c44dc1d7105e2a427e56",
};

export const audienceReading = {
  id: "audience-reading", project: "Maestro", category: "Workflow",
  question: "Where should follow-ups appear in the Audience inbox?",
  context: "A reader asks for a transcript and then offers to help with captions. Can you spot that offer before drafting a reply? These phone and desktop views use the same fictional conversation. Record what to keep or change in the layout.",
  maxSelections: 1,
  blindReview: true, baseline: "compact",
  sources: [
    { label: "Earlier desktop view", url: origin + designCaptureUrl(audienceCaptures.earlierDesktop) },
    { label: "Desktop timeline", url: origin + designCaptureUrl(audienceCaptures.timelineDesktop) },
    { label: "Open Audience inbox", url: origin + "/_emdash/admin/plugins/composer-audience/inbox" },
    { label: "Compare the shared Inbox layouts", url: origin + "/_emdash/admin/plugins/composer-decisions/review?id=design-review-inbox" },
  ],
  options: [
    {
      id: "compact", title: "Fold the follow-ups away", pitch: "Show the first question above the draft.",
      outcome: "Open the conversation details to read later messages.",
      pro: "The save button fits on the first phone screen.",
      con: "The offer to help with captions is easy to miss.",
      capture: { digest: audienceCaptures.earlierPhone, alt: "Earlier phone inbox with the transcript question and follow-ups collapsed." },
    },
    {
      id: "timeline", title: "Read follow-ups above the draft", pitch: "Keep the latest exchange in view.",
      outcome: "Read the question and the offer together before writing.",
      pro: "The publishing account and the next message are visible.",
      con: "Long conversations push the draft further down the page.",
      capture: { digest: audienceCaptures.timelinePhone, alt: "Phone timeline with the question and the offer to help with captions." },
    },
  ],
} satisfies Decision;
