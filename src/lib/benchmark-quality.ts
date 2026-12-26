export const qualities = [
  "Brief fit",
  "Art direction",
  "Identity",
  "Continuity",
  "Typography",
  "Pace",
  "Sound",
  "Finish",
];
export const choices = ["First", "Second", "Tie", "Can’t judge"];
export type Take = { sha: string; name: string; elapsed: string; cost: string };

export function qualityReceipt(
  pair: Take[],
  scores: number[][],
  preference: string,
  value: string,
  source: string,
  brief: string,
) {
  if (
    pair.length !== 2 ||
    pair[0].sha === pair[1].sha ||
    pair.some((t) => !/^[a-f0-9]{64}$/.test(t.sha)) ||
    !choices.includes(preference) ||
    !choices.includes(value) ||
    scores.length !== 2 ||
    scores.some(
      (row) =>
        row.length !== qualities.length ||
        row.some((n) => !Number.isInteger(n) || n < 0 || n > 5),
    )
  )
    throw new Error("Check the pair and scores.");
  if (!brief.trim() || brief.length > 300) throw new Error("Name the task.");
  const pick = (choice: string) =>
    choice === choices[0]
      ? pair[0].sha
      : choice === choices[1]
        ? pair[1].sha
        : choice;
  // Key by content so a reversed screening can still be compared. No filenames
  // or directory paths in the exported result. These checks record review steps.
  const checks = pair
    .map(({ sha, elapsed, cost }, i) => ({
      id: sha,
      name: "Clip " + sha.slice(0, 12),
      status: "pass",
      detail: [
        choices[i] + " cut",
        ...qualities.map(
          (key, j) =>
            key + " " + (scores[i][j] ? scores[i][j] + "/5" : "unrated"),
        ),
        "Time " + (elapsed.trim() || "unknown"),
        "Cost " + (cost.trim() || "unknown"),
        "SHA-256 " + sha,
      ].join(" · "),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return {
    source,
    generatedAt: new Date().toISOString(),
    pack: { id: "CREATIVE-01" },
    suites: [
      {
        id: "quality-first",
        name: "Local film review",
        checks: [
          ...checks,
          {
            id: "choice",
            name: "Viewer choices",
            status: "pass",
            detail: [
              brief,
              "Quality · " + pick(preference),
              "Value · " + pick(value),
            ].join(" / "),
          },
          {
            id: "approval",
            name: "Independent acceptance",
            status: "blocked",
            detail:
              "Local self-report only. Review steps do not establish full playback, independent approval or permission to publish.",
          },
        ],
      },
    ],
  };
}
