import type { Decision } from "../lib/portfolio-decision-contract";

export const harnessDecision = {
  id: "project-agent-guidance",
  project: "App Composer",
  category: "Workflow",
  question: "Which agent instructions should travel between projects?",
  context: "Keep each project’s permissions, checks and release owner. Remove repeated checks only where the replay covers the same failures. Educator Lab went from 11 commands to 10. Adjust skill lookup to check the active checkout. In Composer, adding a skill to every request cost 2,354 extra input tokens across four calls and lost one correct result.",
  maxSelections: 1,
  recommendation: {
    choice: "local",
    confidence: 0.7,
    method: "submitted",
    basis: "The same local model missed different steps with extra guidance. Before sharing a rule, repeat the task in another project and compare the actual recovery and refusal.",
  },
  sources: [
    { label: "Portfolio audit and remaining checks", url: "https://github.com/loftwah/app-composer/issues/2287" },
    { label: "Composer skill comparison", url: "https://github.com/loftwah/app-composer/issues/426#issuecomment-8269134569" },
    { label: "Educator Lab replay", url: "https://github.com/loftwah/depot-educator-lab/issues/119#issuecomment-7991429745" },
  ],
  options: [
    {
      id: "local",
      title: "Keep the instructions with the project",
      pitch: "Open the relevant guidance when a task needs it.",
      outcome: "Repeat a failed handoff in its own checkout before changing the instructions.",
      pro: "The tests cover the project’s real tools and access limits.",
      con: "A second project may have to diagnose the same failure.",
    },
    {
      id: "compare",
      title: "Test one shared recovery step",
      pitch: "Try the checkout check in another project with a missing skill.",
      outcome: "Compare successful recovery, wrong matches and time before sharing it.",
      pro: "A repeatable check could help teams that switch clients.",
      con: "A second client may report a different skill location.",
    },
  ],
} satisfies Decision;
