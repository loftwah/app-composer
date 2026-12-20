// Fixed evidence from the public guide experiment. No URL or code from an imported report.
export const scoutReview = {
  run: "SCOUT-01-20261220",
  source: "9a205f7386915dba05cea456c02f98c1c33d6898",
  evidence: "https://github.com/loftwah/app-composer/blob/2f3b86adc672992ca2b95544b626527ff1d88a3f/benchmarks/operations/scout/runs.json",
  finding: "f_cea5e195",
  layer: "a11y:wcag",
  summary: "The local sweep found a missing button name. CLI verification reproduced it in the broken preview. MCP verification stopped because the preview had no Scout connection. The label is back and the CLI check passed.",
  command: "node benchmarks/operations/scout/probe.mjs mcp",
  title: "Keep the Copy Markdown button named when the guide changes",
} as const;

export function scoutProposal(notes: string) {
  const {run,source,evidence,finding,layer,title} = scoutReview;
  return [
    "# " + title, "", "Draft for loftwah/app-composer · " + run + "/" + finding,
    "Check #1127 for existing coverage before filing. This was a seeded preview failure.",
    "Removing the label left an 18 px target without an accessible name. Restoring the text fixed it.",
    "Keep a keyboard test for the accessible name at 390 px and the result after two overlapping copies.",
    "Reproduce with the isolated preview in benchmarks/operations/scout. Run the focused check before and after restoring the label.",
    "The scanner missed stale clipboard feedback. Confirm the latest copy wins in Playwright.",
    "", "Review notes", notes.trim().slice(0,1200) || "None", "",
    "Guide " + source + " · " + layer + " · Scout eeaaf83f", evidence,
  ].join("\n");
}
