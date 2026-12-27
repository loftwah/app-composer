// A tab-local review. Only catalogue IDs and explicit actions may enter the export.
type Action = "opened" | "selected" | "requested-file" | "prepared-handoff";
type Step = { action: Action; idea: number | null };
export function ideaTrail() {
  const steps: Step[] = [];
  return {
    start() {
      steps.splice(0, steps.length, { action: "opened", idea: null });
    },
    clear() { steps.length = 0; },
    record(action: Exclude<Action, "opened">, id: number) {
      if (!steps.length || !Number.isInteger(id) || id < 1 || id > 45) return;
      const previous = steps.at(-1);
      if (previous?.action !== action || previous.idea !== id) steps.push({action, idea:id});
    },
    report() {
      if (!steps.length) return null;
      return {
        schema: "maestro.build-ideas/1",
        steps: steps.slice(),
        deployment: "unverified",
        newCloudflareAccount: "unknown",
        workersAIUsage: "unknown",
      };
    },
  };
}
