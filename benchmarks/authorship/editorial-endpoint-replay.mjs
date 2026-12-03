import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const load = async (file) => JSON.parse(await readFile(new URL(file, import.meta.url), "utf8"));
const [corpus, evidence] = await Promise.all([
  load("./stress-dose-corpus.json"),
  load("./stress-evidence.json"),
]);
const inputs = new Map(corpus.records.map((record) => [record.id, record]));
const groups = new Map();

for (const { id, status, label, aiWords, fraction_human: human, submittedSha256 } of evidence.dose.rows) {
  const input = inputs.get(id);
  const digest = input && createHash("sha256").update(input.text).digest("hex");
  if (status !== "scored" || input?.aiWords !== aiWords || digest !== submittedSha256 ||
      digest !== input?.sha256 || !["Human", "Mixed", "AI"].includes(label) ||
      !Number.isFinite(human) || human < 0 || human > 1) {
    throw new Error(`Input or verdict could not be verified: ${id}`);
  }
  inputs.delete(id);
  const group = groups.get(aiWords) ?? { count: 0, nativeHuman: 0, majorityHuman: 0, mixedMajority: 0 };
  group.count += 1;
  if (label === "Human") group.nativeHuman += 1;
  if (human >= 0.5) group.majorityHuman += 1;
  if (human >= 0.5 && label === "Mixed") group.mixedMajority += 1;
  groups.set(aiWords, group);
}

if (inputs.size) throw new Error("Unmatched inputs in the frozen corpus.");
const doses = [...groups].sort(([left], [right]) => left - right).map(([aiWords, counts]) => ({ aiWords, ...counts }));
console.log(JSON.stringify({ version: evidence.dose.version, doses }, null, 2));
