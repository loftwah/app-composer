import type { Decision } from "../lib/portfolio-decision-contract";

export const spinCopyDecision = {
  id: "spin-copy-review", project: "App Composer", category: "Workflow",
  question: "Which part of Spin would you prototype first?",
  context: "We denied clipboard access. The Stitch draft still said it copied the result. Spin opened Share but took a second tap to select the link. The updated wheel selects it straight away. Origami Studio was unavailable, so the two routes that need it remain untested.",
  maxSelections: 1,
  sources: [
    { label: "Try the Game Night result", url: "https://spin.loftwah.com/?example=game-night" },
    { label: "Compare the outcomes", url: "https://composer.loftwah.com/benchmarks/suites#spin-copy-01" },
    { label: "Read the trial", url: "https://github.com/loftwah/app-composer/issues/2402" },
  ],
  options: [
    { id: "browser", title: "Keep the browser first", pitch: "Test sharing and recovery in the running product.",
      outcome: "Use the existing copy test before changing the interaction.", pro: "We can force a failure and check the selected link.", con: "This tells us little about the feel of new gestures." },
    { id: "gesture", title: "Compare a wheel gesture", pitch: "Try a drag and release in a separate prototype.",
      outcome: "Revisit Origami when an approved editor is available.", pro: "The motion can change without touching the live wheel.", con: "We still need to check the browser implementation on a phone." },
  ],
} satisfies Decision;
