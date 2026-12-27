import type { Decision } from "../lib/portfolio-decision-contract";

export const workerdDecision = {
  id: "workerd-private-job",
  project: "App Composer",
  category: "Discovery",
  question: "When should we try another private job on workerd?",
  context: "A local cluster recovered 17 writes and an alarm after one process stopped. The public opportunity list matched the live site, but Composer’s service bindings blocked a full launch. Keep managed Workers for production. The next useful test needs a job that must run inside a private network.",
  maxSelections: 1,
  recommendation: {
    choice: "private-job",
    confidence: 0.7,
    method: "submitted",
    basis: "One private job can use the tested recovery path without moving Composer’s service graph. We still need the operator’s recovery target.",
  },
  sources: [
    { label: "Read the recovery test", url: "https://github.com/loftwah/app-composer/blob/main/docs/platform/workerd-cluster.md" },
    { label: "Review the evaluation", url: "https://github.com/loftwah/app-composer/issues/1874" },
    { label: "Check the latest workerd release", url: "https://github.com/cloudflare/workerd/releases/latest" },
  ],
  options: [
    {
      id: "private-job",
      title: "When a job needs a private network",
      pitch: "Repeat the test for one specific workload with fictional records.",
      outcome: "Compare its access rules, recovery time and operating cost with managed Workers.",
      pro: "The workload gives us a recovery target to test.",
      con: "The team must own the private store and restore procedure.",
    },
    {
      id: "wait",
      title: "Wait for better service binding support",
      pitch: "Recheck the configuration when workerd changes how it connects Workers.",
      outcome: "Keep the current replay available until a release addresses the launch failure.",
      pro: "Avoid maintaining a second configuration for now.",
      con: "A team with a private network may have to wait longer.",
    },
  ],
} satisfies Decision;
