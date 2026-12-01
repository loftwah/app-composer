import bookends from "../../../benchmarks/code-mode/pilot.json";
import sixPacks from "../../../benchmarks/code-mode/six-pack-pilot.json";

export const workloads = {
  bookends: {
    name: "Find the bookends",
    shortName: "Two bookends",
    path: "/benchmarks/tool-call-race",
    brief:
      "Find the shortest and longest role IDs among version 1.0.0 packs. For each role, report the first and last field under “Output”.",
    outcome:
      "Every run found the right fields. One direct answer used a Markdown fence. One Code Mode run recovered after trying the wrong tool.",
    receipt: bookends,
  },
  "six-packs": {
    name: "Read all six packs",
    shortName: "All six packs",
    path: "/benchmarks/tool-call-race/six-packs",
    brief:
      "Read every role pack in the manifest. Extract the first and last Output labels for each, returning just the needed fields inside the tool turn where possible.",
    outcome:
      "Three runs found all twelve labels. One Code Mode run clipped two labels from its excerpts. The other returned the document texts and answered correctly. All four answers parsed as bare JSON.",
    receipt: sixPacks,
  },
} as const;
export type Workload = keyof typeof workloads;
export type Trial = (typeof bookends.trials | typeof sixPacks.trials)[number];
type Tool = Trial["tools"][number];
export const outerBytes = (tool: Tool) =>
  "outputUtf8Bytes" in tool && typeof tool.outputUtf8Bytes === "number"
    ? tool.outputUtf8Bytes
    : null;

export function returnedBytes(trial: Trial) {
  let total = 0;
  for (const tool of trial.tools) {
    const bytes = outerBytes(tool);
    if (bytes === null) return null;
    total += bytes;
  }
  return total;
}

export function modeResult(trials: Trial[], mode: string) {
  const runs = trials.filter((trial) => trial.mode === mode);
  const median = (values: number[]) => {
    const sorted = values.sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2;
  };
  const passes = (key: keyof Trial["checks"]) =>
    runs.filter((trial) => trial.checks[key]).length + "/" + runs.length;
  return [
    passes("fieldsMatch"),
    passes("bareJson"),
    passes("verifiedOuterMode"),
    median(
      runs.map((trial) =>
        trial.steps.reduce((total, step) => total + step.tokens.input, 0),
      ),
    ).toLocaleString("en-AU"),
    (median(runs.map((trial) => trial.elapsedMs)) / 1000).toLocaleString(
      "en-AU",
      { maximumFractionDigits: 4 },
    ) + " s",
  ];
}
export const laneNames: Record<string, string> = {
  direct: "Direct tools",
  native: "Code Mode",
};
export const seconds = (ms: number) => (ms / 1000).toFixed(2);
export const verdict = (trial: Trial) =>
  Object.values(trial.checks).every(Boolean) &&
  trial.exitCode === 0 &&
  !trial.timedOut;
export const timeScale = (trials: Trial[]) =>
  Math.max(
    10000,
    Math.ceil(Math.max(...trials.map((t) => t.elapsedMs)) / 10000) * 10000,
  );

export function events(trial: Trial) {
  const items: {
    at: number;
    kind: "outer" | "read" | "step" | "finish";
    label: string;
    detail: string;
  }[] = [];
  for (const tool of trial.tools) {
    if (typeof tool.finishedMs !== "number") continue;
    const input = tool.input as { code?: string; url?: string };
    items.push({
      at: tool.finishedMs,
      kind: "outer",
      label: tool.name + (tool.status === "error" ? " (error)" : ""),
      detail: input.code ?? input.url ?? tool.status,
    });
  }
  for (const read of trial.requests) {
    if (typeof read.finishedMs !== "number") continue;
    items.push({
      at: read.finishedMs,
      kind: "read",
      label: read.path,
      detail:
        "HTTP " +
        read.status +
        " · " +
        read.bytes.toLocaleString("en-AU") +
        " bytes",
    });
  }
  for (const [index, step] of trial.steps.entries()) {
    if (typeof step.observedMs !== "number") continue;
    items.push({
      at: step.observedMs,
      kind: "step",
      label: "Model step " + (index + 1),
      detail: step.reason,
    });
  }
  items.push({
    at: trial.elapsedMs,
    kind: "finish",
    label: "Process finished",
    detail: verdict(trial)
      ? "Answer, reads and tool mode verified"
      : "Inspect the recorded checks",
  });
  return items.sort((a, b) => a.at - b.at);
}
