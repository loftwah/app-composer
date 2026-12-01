import pilot from "../../../benchmarks/code-mode/pilot.json";

export { pilot };
export type Trial = (typeof pilot.trials)[number];
export const laneNames: Record<string, string> = {
  direct: "Direct tools",
  native: "Code Mode",
};
export const seconds = (ms: number) => (ms / 1000).toFixed(2);
export const verdict = (trial: Trial) =>
  Object.values(trial.checks).every(Boolean) &&
  trial.exitCode === 0 &&
  !trial.timedOut;
export const scale = Math.max(
  10000,
  Math.ceil(Math.max(...pilot.trials.map((t) => t.elapsedMs)) / 10000) * 10000,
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
