import type { Decision } from "../lib/portfolio-decision-contract";

export const scoutDecision = {
  id: "scout-preview-checks", project: "App Composer", category: "Workflow",
  question: "Where would a second browser check help?",
  context: "Recommendation · Keep Scout optional for preview reviews. It caught a missing button name and 250 px of phone overflow. It missed an older clipboard error replacing a newer success. The focused keyboard check caught all three. Scout flagged five links in a closed menu. All five worked when we opened More.",
  maxSelections: 1,
  sources: [
    { label: "Review the three checks", url: "https://composer.loftwah.com/benchmarks/suites#scout-01" },
    { label: "Trial and timing", url: "https://github.com/loftwah/app-composer/issues/2283" },
    { label: "Try Copy Markdown", url: "https://composer.loftwah.com/ready/start-for-free" },
  ],
  options: [
    { id: "preview", title: "Offer Scout on demand", pitch: "Use the local tool for a second look at a preview before release.",
      outcome: "Keep the existing release checks and add a way to reproduce layout findings.", pro: "The missing name reproduced twice in under two seconds each.", con: "Someone still has to check the reported problem in context." },
    { id: "focused", title: "Keep only the focused browser test", pitch: "Test the action and what the visitor sees after it finishes.",
      outcome: "Keep the clipboard and phone checks together in Playwright.", pro: "The control and broken page took under a second together.", con: "A test written for this guide will miss unrelated layout problems elsewhere." },
  ],
} satisfies Decision;
