import type { Decision } from "./portfolio-decision-contract.ts";

export const ciLesson: Decision = {
  id: "linkarooie-ci-lesson",
  project: "App Composer",
  category: "Product direction",
  tags: ["Academy", "Linkarooie", "Watch CI"],
  maxSelections: 1,
  blindReview: true,
  question: "Which check should open the next Linkarooie exercise?",
  context: "Step 3 failed when Fern and Moss both sent event A. Fern kept two clicks and Moss lost its only click. Counting IDs within each workspace fixed the job. Both checks below passed locally. Pick what learners should try first. This choice leaves the watch and the lesson unchanged.",
  options: [
    {
      id: "reverse",
      title: "Let Moss send A first",
      pitch: "Reverse the arrival order on the broken revision. Moss keeps its click and Fern drops from two to one.",
      outcome: "Show how a passing check for one workspace can hide a loss in another.",
      pro: "Exposes the shared counter before anyone sees the fix.",
      con: "Leaves recovery for the second half of the exercise.",
    },
    {
      id: "fresh",
      title: "Send a fresh click after recovery",
      pitch: "Replay A after the fix, then send Fern a new event C. Fern should have three clicks and Moss one.",
      outcome: "Check that a retry counts once and a new click still counts.",
      pro: "Starts with the question an operator faces after the build goes green.",
      con: "Learners see the fix before they reproduce the loss.",
    },
  ],
  sources: [
    { label: "Failed tenant check", url: "https://github.com/loftwah/depot-educator-lab/actions/runs/52219186933/job/161480820530" },
    { label: "Follow the failure through recovery", url: "https://composer.loftwah.com/benchmarks/watch-ci#academy" },
  ],
};
