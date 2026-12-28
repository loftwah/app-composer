import type { Decision } from "./portfolio-decision-contract.ts";

export const windowsPerformance: Decision = {
  id: "windows-perf-next",
  project: "App Composer",
  category: "Product direction",
  tags: ["Windows", "Spin", "Prints"],
  maxSelections: 1,
  blindReview: true,
  question: "Which Windows check should we run next?",
  context:
    "Six headless Spin replays preserved the export and restored the toolbar. One Chrome response took 159 ms. No visible window was tested. Five pairs of the same Mac build gave an inconclusive CPU result. This choice sets a priority only. It grants no access or installation rights.",
  options: [
    {
      id: "prints",
      title: "Start with the Windows download",
      pitch:
        "Open Prints 0.6.1 in an authorised interactive session. Time the first usable gallery, resize the window and reopen a saved file.",
      outcome:
        "Compare the released package with its own warm start before testing a new build.",
      pro: "Covers startup and graphics that a browser cannot exercise.",
      con: "Needs a Windows desktop session and a verified release ZIP.",
    },
    {
      id: "browser",
      title: "Trace the slower Spin replay",
      pitch:
        "Repeat the coin example in visible Edge and Chrome with a quiet machine. Trace the first input through paint.",
      outcome:
        "Find out whether the slower response repeats and which work overlaps it.",
      pro: "Keeps the existing result and image checks.",
      con: "Leaves native startup and graphics untested.",
    },
  ],
  sources: [
    {
      label: "Spin on Windows and the Mac control",
      url: "https://composer.loftwah.com/benchmarks/spin-windows",
    },
    {
      label: "Released versions and upstream changes",
      url: "https://github.com/loftwah/app-composer/blob/main/benchmarks/spin-windows/sources.md",
    },
  ],
};
