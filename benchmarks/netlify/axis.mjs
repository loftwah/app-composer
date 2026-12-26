// Optional projection of AXIS ReportManifest JSON. Keep only run counts.
// A judge result cannot override a failed or absent Composer check.
export function axisCoverage(text) {
  if (typeof text !== "string" || text.length > 500000)
    throw Error("Expected a small local manifest");
  const report = JSON.parse(text);
  if (
    !Array.isArray(report?.results) ||
    !report.results.length ||
    report.results.length > 8 ||
    (report.loadFailures !== undefined &&
      (!Array.isArray(report.loadFailures) || report.loadFailures.length))
  )
    throw Error("Incomplete scenario list");
  const out = [];
  const seen = new Set();
  for (const entry of report.results) {
    const key = entry?.scenarioKey;
    if (typeof key !== "string" || !/^NL-J0[1-8]$/.test(key) || seen.has(key))
      throw Error("Expected one agent per case");
    seen.add(key);
    const runs = entry.runs === undefined ? [entry] : entry.runs;
    if (
      !Array.isArray(runs) ||
      !runs.length ||
      runs.length !== (entry.runCount ?? 1)
    )
      throw Error("Missing repeats");
    const row = {
      case: key,
      attempted: runs.length,
      failed: 0,
      incomplete: 0,
      judged: 0,
    };
    for (const [i, run] of runs.entries()) {
      if (
        !Number.isInteger(run?.exitCode) ||
        (entry.runs && run.runIndex !== i + 1)
      )
        throw Error("Invalid run");
      if (run.failed || run.exitCode !== 0) row.failed++;
      else if (
        run.withheld ||
        run.score?.withheld ||
        !["goalAchievement", "environment", "service", "agent"].every((k) => {
          const n = run.score?.[k]?.score;
          return Number.isFinite(n) && n >= 0 && n <= 100;
        })
      )
        row.incomplete++;
      else row.judged++;
    }
    out.push(row);
  }
  return out;
}
