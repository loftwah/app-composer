const passedAll = (trial, key) =>
  trial[key + "Total"] > 0 && trial[key + "Passed"] === trial[key + "Total"];
const ordered = ({ steps: [up, smoke, down] }) =>
  Date.parse(up.at) < Date.parse(smoke.at) &&
  Date.parse(smoke.at) < Date.parse(down.at);
export function summarize(data) {
  const { repository, revision, licence, blobs, model, unpricedTurns } = data;
  const rows = data.summaries.map((row) => {
    const { trials } = data.runs.find(
      (r) => r.slug === row.slug && r.seats === row.seats,
    );
    const name = data.shapes.find((s) => s.slug === row.slug).name;
    return {
      ...row,
      name,
      visiblePassed: trials.filter((t) => passedAll(t, "visible")).length,
      hiddenPassed: trials.filter((t) => passedAll(t, "hidden")).length,
      strictPassed: trials.filter(
        (t) =>
          t.passed === true &&
          passedAll(t, "visible") &&
          passedAll(t, "hidden"),
      ).length,
    };
  });
  const shapes = data.shapes.map(
    ({ slug, name, stage, install, parts, limits, smoke }) => ({
      slug,
      name,
      stage,
      install,
      parts,
      limits,
      proof: smoke
        ? "proof/shapes/" + slug + ".json"
        : "proof/fleet-search/report.json",
      orderedSmoke: smoke ? ordered(smoke) : null,
      cost:
        rows.find((r) => r.slug === slug && r.seats === 10)
          ?.projectedTotalUsdPerAccepted ?? null,
    }),
  );
  const count = (fn) => shapes.filter(fn).length;
  const counts = {
    verified: count((s) => s.stage === "verified"),
    installable: count((s) => s.stage === "installable"),
    outlined: count((s) => s.stage === "outlined"),
    ready: count((s) => s.install === "ready"),
    planned: count((s) => s.install === "planned"),
    smoke: count((s) => s.orderedSmoke !== null),
    orderedSmoke: count((s) => s.orderedSmoke),
    fleetOnly: count((s) => s.orderedSmoke === null),
  };
  const w = data.tiered;
  const winner = {
    slug: w.slug,
    ...w.fleetMetrics,
    tokens: w.trials.reduce((total, t) => total + t.tokens, 0),
    trialUsd: Number(
      w.trials.reduce((total, t) => total + t.usd, 0).toFixed(9),
    ),
    separateEscalationSeconds: data.escalation.containerSeconds,
  };
  return {
    origin: "imported",
    repository,
    revision,
    licence,
    blobs,
    model,
    unpricedTurns,
    counts,
    rows,
    shapes,
    winner,
  };
}
