// Opt-in provider read, deliberately outside the offline benchmark runner.
// Fixed aggregate query. No event bodies, URLs, stack traces or arbitrary SQL.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const worker = "app-composer";
const groups = [
  { type: "string", value: "$workers.scriptVersion.id" },
  { type: "number", value: "$workers.event.response.status" },
  { type: "string", value: "$workers.outcome" },
];
const limit = 12;

export function query(to) {
  return {
    queryId: "obs01-readiness",
    preview: true,
    view: "calculations",
    chartType: "aggregate",
    timeframe: { from: to - 60000, to },
    parameters: {
      datasets: ["cloudflare-workers"],
      filters: [
        {
          key: "$workers.scriptName",
          operation: "eq",
          type: "string",
          value: worker,
        },
      ],
      filterCombination: "and",
      calculations: [{ operator: "count" }],
      groupBys: groups,
      limit,
    },
  };
}

export function summarize(body, account, to) {
  const request = query(to);
  const run = body?.run;
  const failed = { state: "unverified", groups: [] };
  if (
    run?.accountId !== account ||
    run?.status !== "COMPLETED" ||
    !isDeepStrictEqual(run.timeframe, request.timeframe) ||
    !isDeepStrictEqual(run.query?.parameters, request.parameters) ||
    body.calculations?.length !== 1 ||
    body.calculations[0]?.calculation !== "count"
  )
    return failed;
  const rows = body.calculations[0].aggregates;
  if (!Array.isArray(rows) || rows.length > limit) return failed;
  const output = [];
  const seen = new Set();
  for (const r of rows) {
    if (
      !Array.isArray(r?.groups) ||
      r.groups.length !== 3 ||
      !groups.every((g, i) => r.groups[i]?.key === g.value)
    )
      return failed;
    const [version, http, outcome] = r.groups.map((g) => g.value);
    const key = JSON.stringify([version, http, outcome]);
    if (
      seen.has(key) ||
      typeof version !== "string" ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(version) ||
      !Number.isInteger(http) ||
      http < 100 ||
      http > 599 ||
      !Number.isFinite(r.value) ||
      r.value <= 0 ||
      !Number.isFinite(r.sampleInterval) ||
      r.sampleInterval < 1
    )
      return failed;
    seen.add(key);
    output.push({
      version,
      http,
      outcome: [
        "ok",
        "exception",
        "exceededCpu",
        "exceededMemory",
        "canceled",
        "unknown",
      ].includes(outcome)
        ? outcome
        : "other",
      reportedCount: r.value,
      sampleInterval: r.sampleInterval,
    });
  }
  return {
    state: !output.length
      ? "empty"
      : output.length === limit
        ? "possibly-truncated"
        : "observed",
    groups: output,
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const cfg = JSON.parse(
    readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8"),
  );
  if (
    cfg.name !== worker ||
    cfg.vars?.RESOURCE_ENVIRONMENT !== "production" ||
    !/^[0-9a-f]{32}$/.test(cfg.account_id)
  )
    throw Error("Check the Composer target.");
  const to = Date.now();
  const request = query(to);
  let result;
  try {
    const raw = execFileSync(
      "pnpm",
      [
        "exec",
        "cf",
        "o11y",
        "telemetry",
        "query",
        "--body",
        JSON.stringify(request),
      ],
      {
        cwd: fileURLToPath(new URL("../../", import.meta.url)),
        env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: cfg.account_id },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 131072,
        timeout: 15000,
      },
    );
    result = summarize(JSON.parse(raw), cfg.account_id, to);
  } catch (e) {
    result = {
      state: /\b(401|403)\b|permission denied/i.test(e.stderr?.toString() ?? "")
        ? "denied"
        : "unavailable",
      groups: [],
    };
  }
  console.log(
    JSON.stringify(
      {
        source: "Cloudflare Workers Logs",
        worker,
        environment: "production",
        timeframe: request.timeframe,
        observedAt: new Date().toISOString(),
        configuredSampling: cfg.observability?.head_sampling_rate ?? null,
        coverage:
          "Sampled Worker outcomes and HTTP status by Worker version. Counts are provider aggregates. Loss, retention, cost, source map and recovery are unverified.",
        ...result,
      },
      null,
      2,
    ),
  );
  if (result.state !== "observed") process.exitCode = 2;
}
