export const questions = [
  ["needed", "Do people still need this service?"],
  [
    "controls",
    "Can the current platform meet the required controls and recovery targets?",
  ],
  [
    "portable",
    "Can the whole workload run in Workers with the same controls and data guarantees?",
  ],
  [
    "split",
    "Can a public part use a tested, restricted API to the current service?",
  ],
  [
    "simpler",
    "Can the current provider remove operational work without losing a requirement?",
  ],
  [
    "move",
    "Has a migration shown a net benefit after transition and recovery costs?",
  ],
] as const;

export const examples = {
  "Existing EKS operator": ["yes", "yes", "no", "no", "no", "no"],
  "Small AWS container": ["yes", "yes", "no", "no", "yes", "no"],
  "Public guide with private bookings": [
    "yes",
    "yes",
    "no",
    "yes",
    "no",
    "yes",
  ],
  "Verified stateless worker": ["yes", "yes", "yes", "no", "no", "yes"],
  "Unmeasured service": [
    "yes",
    "unknown",
    "unknown",
    "unknown",
    "unknown",
    "unknown",
  ],
} as const;

export function placement(answers: readonly string[]) {
  const [needed, controls, portable, split, simpler, move] = answers;
  if (needed === "no")
    return [
      "Review retirement",
      "Check callers, retention and legal holds before removing anything.",
    ];
  if (needed === "yes" && controls === "no")
    return [
      "Repair the gap",
      "Restore the missing control or redesign the workload before comparing cost.",
    ];
  if (
    answers.length !== questions.length ||
    answers.some((x) => x !== "yes" && x !== "no")
  )
    return [
      "Gather evidence",
      "Resolve unknown requirements before committing to a change.",
    ];
  if (move === "yes" && portable === "yes")
    return [
      "Test a Workers migration",
      "Rehearse the cutover with isolated data and a verified way back.",
    ];
  if (move === "yes" && split === "yes")
    return [
      "Integrate the public part",
      "Keep the authoritative records in place. Test the API outage and identity boundary.",
    ];
  if (simpler === "yes")
    return [
      "Simplify in place",
      "Remove unused operational layers on the current provider. Compare equivalent service levels.",
    ];
  return [
    "Keep and register",
    "Record who operates the service, its controls and recovery path. Keep the current runtime.",
  ];
}
