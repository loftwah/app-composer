import type { Decision } from "../lib/portfolio-decision-contract.ts";

const repo = "https://github.com/loftwah/app-composer";

export const maestroSecondEdit = {
  id: "maestro-second-edit",
  project: "App Composer",
  category: "Product direction",
  question: "What should we test when someone changes a board they’ve already shared?",
  context: "A builder reused an older tool to make a new one. Our own board rehearsal preserved the original and restored an earlier export. We still need to see whether a newcomer knows which copy the recipient sees. Start with a working example and check again tomorrow. Academy stays empty.",
  maxSelections: 1,
  sources: [
    { label: "Five jobs and the trial plan", url: repo + "/blob/main/docs/evidence/maestro-creator-jobs.md" },
    { label: "Try the board editor", url: "https://maestro.loftwah.com/jobs/first-app#try" },
    { label: "Creator pilot and restore check", url: repo + "/issues/425#issuecomment-7395637341" },
    { label: "Audience discovery", url: repo + "/issues/355" },
    { label: "Research brief", url: repo + "/issues/2282" },
    { label: "Maestro programme", url: repo + "/issues/2295" },
    { label: "Academy launch decision", url: "https://github.com/loftwah/depot-educator-lab/issues/118" },
  ],
  options: [
    {
      id: "example-first", title: "Watch a second edit without coaching",
      pitch: "Ask three volunteers to share a sample, change their copy and reopen the file offline.",
      outcome: "Keep the default if all three can repeat the task and predict both views tomorrow.",
      pro: "Tests whether the example already does enough.",
      con: "Three people can reveal a problem but tell us little about its frequency.",
    },
    {
      id: "copy-first", title: "Test clearer names for each copy",
      pitch: "If someone opens the wrong copy, label the original and their edit before trying again.",
      outcome: "Check that the recipient still sees the original and the maker can find the edit.",
      pro: "Fixes confusion where it happens.",
      con: "New labels may hide a problem with how links work.",
    },
    {
      id: "walkthrough-first", title: "Try a short private walkthrough",
      pitch: "If two makers finish but misread the result, show both browser windows side by side.",
      outcome: "Ask them to predict both views on a different board the next day without help.",
      pro: "Tests whether the idea carries over to a new example.",
      con: "Watching a video takes time and practice alone might explain an improvement.",
    },
  ],
} satisfies Decision;
