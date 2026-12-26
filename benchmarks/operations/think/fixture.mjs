export const expected = {
  confirmed: ["release@3"],
  unverified: ["changes@8", "deployment@2"],
  blocked: ["test@5"],
};
export const config = {
  projects: ["release-a", "release-b"],
  path: "benchmarks/operations/think/evidence.json",
  app: "release-review",
  summary: "Explain this release's verified status.",
  change: {
    kind: "actions",
    summary: "Save one private release draft.",
    actions: [
      {
        op: "create",
        target: "draft.json",
        detail: "Group the four source references by evidence status.",
      },
    ],
  },
};
