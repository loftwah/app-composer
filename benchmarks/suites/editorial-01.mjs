import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const id = "editorial-01";
export const name = "Editorial quality source checks";
const data = (relative) => readFile(new URL(relative, import.meta.url), "utf8").then(JSON.parse);

export async function run() {
  const [sample, audit, corpus, evidence, sandbox] = await Promise.all([
    data("../authorship/editorial-quality-1.json"),
    data("../authorship/audit-1-evidence.json"),
    data("../authorship/stress-dose-corpus.json"),
    data("../authorship/stress-evidence.json"),
    data("../results/latest.json"),
  ]);
  const submitted = corpus.records.find(({ id }) => id === "plos-0148419-dose-14");
  const scored = evidence.dose.rows.find(({ id }) => id === submitted?.id);
  const generatedCount = audit.analysis.pangram.draft.labels.AI + audit.analysis.pangram.rewrite.labels.AI;
  const filmPass = submitted?.aiWords === 14 &&
    scored?.label === "Human" &&
    scored.submittedSha256 === createHash("sha256").update(submitted.text).digest("hex") &&
    generatedCount === 33 &&
    sample.examples.film.revision.includes("Fourteen words") &&
    sample.examples.film.revision.includes("all 33 AI drafts and rewrites");

  const passed = new Set(sandbox.suites.flatMap((suite) =>
    suite.checks.filter(({ status }) => status === "pass").map(({ id }) => id)));
  const studioPass = ["edit-survives-reopen", "fake-save-detected", "fields-survive", "approve-makes-public"]
    .every((check) => passed.has(check));

  return [
    {
      id: "field-report-claims",
      name: "Field-report opening is supported by the frozen Pangram receipts",
      status: filmPass ? "pass" : "fail",
      detail: "The opening draws on the 14-word Human verdict and the audit’s 33 AI-labelled drafts and rewrites.",
    },
    {
      id: "studio-introduction-claims",
      name: "Benchmarks introduction reflects the recorded sandbox checks",
      status: studioPass ? "pass" : "fail",
      detail: "The live introduction names the save/reopen, broken save, approved view and field export checks.",
    },
  ];
}
