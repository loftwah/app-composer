// One dated set of assumptions shared by Init, the public guide and native Analytics.
// Changes are reviewed against the linked tariffs. A plan never authorises a purchase.
export const checked = "2026-12-27";
const cf = "https://developers.cloudflare.com/";
/** @param {string} name @param {string} path @param {string} reason @param {string} rate */
const part = (name, path, reason, rate) => ({
  name,
  url: cf + path + "/",
  reason,
  rate,
});
export const parts = {
  static: part(
    "Static assets",
    "workers/platform/pricing",
    "Serve the built files directly. Roll back a bad upload to the previous build. Keep an existing Pages site in place. Add a Worker only when a request needs live data.",
    "Direct asset requests are free. Routing through a Worker first can incur compute charges.",
  ),
  worker: part(
    "Worker",
    "workers/platform/pricing",
    "Check permissions and serve live results. Roll back a bad release. A read-only page can use static files instead.",
    "Free includes 100,000 requests daily and 10 ms CPU per invocation. Paid starts at $5 per account each month with 10M requests and 30M CPU ms, then $0.30 and $0.02 per extra million respectively.",
  ),
  d1: part(
    "D1",
    "d1/platform/pricing",
    "Keep records searchable and preserve approvals. Restore a known good snapshot if data changes unexpectedly. Use KV only when a delayed read is acceptable.",
    "Free includes 5M rows read and 100,000 written daily. Paid includes 25B reads and 50M writes monthly, then $0.001 and $1 per million. Both include 5 GB. Paid adds $0.75 per GB-month above that.",
  ),
  r2: part(
    "Private R2 bucket",
    "r2/pricing",
    "Keep uploaded originals separate from the public page. Retry an interrupted upload against its original key. Skip the bucket for links alone.",
    "Standard includes 10 GB-month, 1M class A and 10M class B operations monthly. Extra operations cost $4.50 and $0.36 per million. Storage above the allowance rises from $0.015 to $0.0185 per GB-month on 1 Jan 2027 for new subscriptions and 15 Mar for existing ones.",
  ),
  images: part(
    "Images",
    "images/pricing",
    "Resize private originals in Studio. Preserve the original and retry the derivative. For fixed sizes, prepare files locally.",
    "5,000 unique transformations included monthly. Extra transformations on Paid cost $0.50 per thousand. Cloudflare-hosted image storage is separate.",
  ),
  jobs: part(
    "Durable Object",
    "durable-objects/platform/pricing",
    "Coordinate concurrent Studio operations. Reopen the existing job before retrying. A local edit needs no hosted job.",
    "SQLite on Free includes 100,000 requests and 13,000 GB-seconds daily. Paid includes 1M requests and 400,000 GB-seconds monthly, then $0.15 and $12.50 per million.",
  ),
  room: part(
    "Durable Object",
    "durable-objects/platform/pricing",
    "Order simultaneous moves in one room. Reconnect from the last committed move. Keep independent turns in D1 until moves overlap.",
    "SQLite on Free includes 100,000 requests and 13,000 GB-seconds daily. Paid includes 1M requests and 400,000 GB-seconds monthly, then $0.15 and $12.50 per million. Duration differs from Worker CPU.",
  ),
  queue: part(
    "Queue",
    "queues/platform/pricing",
    "Finish jobs after the browser closes. Deduplicate retries by job ID. Use a direct request for short tasks or Workflows for multiple steps that wait.",
    "Free includes 10,000 operations daily with 24-hour retention. Paid includes 1M monthly, then $0.40 per million. A write, read and delete each count. Paid retention defaults to four days.",
  ),
  ai: part(
    "Workers AI",
    "workers-ai/platform/pricing",
    "Use a supported model for one approved task. If it fails, keep the source and switch to a manual edit. Check the chosen model and region before use.",
    "Eligible models share 10,000 Neurons daily. Paid excess costs $0.011 per 1,000. Some models require separate payment. No temporary model offer is assumed.",
  ),
  search: part(
    "AI Search",
    "ai-search/platform/limits-pricing",
    "Index permitted documents for meaning-based search. Fall back to text search when the index lags. Use Vectorize if you already supply embeddings.",
    "Includes 1,000 semantic and 1,000 full-text queries monthly. Above those, $0.75 and $0.10 per thousand. Base ingestion costs $0.75 per million tokens and storage costs $2 per GB-month before allowances.",
  ),
};
/** @type {Record<string, [string, string, (keyof typeof parts)[]]>} */
export const recipes = {
  static: [
    "Publish a static site",
    "Build once. No database, queue or runtime needed.",
    ["static"],
  ],
  guestbook: [
    "Collect photos in Here / there",
    "The owner approves submissions before visitors can see them.",
    ["worker", "d1", "r2"],
  ],
  showcase: [
    "Publish a Linkarooie profile",
    "Keep curated links in the app. Media stays with its original provider.",
    ["worker", "d1"],
  ],
  composition: [
    "Connect Here / there and Linkarooie",
    "Each app owns its Worker and database. Only Here / there stores uploads. Count the account allowance once.",
    ["worker", "d1", "r2"],
  ],
  studio: [
    "Make an image in Media Studio",
    "Reuse an upload first. New stills need a model. The deployed Studio also uses Images for transformations and a Durable Object for job coordination. Check separate provider prices for video.",
    ["worker", "d1", "r2", "jobs", "images", "ai"],
  ],
  room: [
    "Synchronise a multiplayer room",
    "Design example. Check the game’s reconnect behaviour before deploying.",
    ["worker", "room"],
  ],
  queue: [
    "Finish work in the background",
    "Design example for a job that must survive disconnection.",
    ["worker", "queue"],
  ],
  ai: [
    "Run an AI task",
    "Design example. Price retries against a verified result.",
    ["worker", "ai"],
  ],
  search: [
    "Search owned documents",
    "Design example. Start with local text search for a small collection.",
    ["worker", "search"],
  ],
  existing: [
    "Keep an existing AWS service",
    "Keep or simplify in place when it meets the requirement. Try a static front end with the existing API before migrating. Compare equivalent regional prices, latency and recovery. AWS HTTP active CPU differs from event duration. Missing prices or requirements leave the choice open.",
    [],
  ],
};
/** @type {{name: string, url: string, reason?: string, rate: string}[]} */
export const terms = [
  [
    "Workflows",
    "workflows/reference/pricing",
    "A durable sequence shares Worker usage. Free includes 3,000 steps daily. Paid includes 500,000 steps monthly, then $0.80 per 100,000. Compare with an existing automation subscription before switching.",
  ],
  [
    "AI Gateway",
    "ai-gateway/features/unified-billing",
    "Prepaid inference credits carry a 5% purchase fee. A past top-up cannot establish today’s balance. Other providers keep separate balances.",
  ],
  [
    "Startup Program",
    "https://www.cloudflare.com/startups",
    "An award needs confirmation, eligible products and valid dates. It excludes AI Gateway and, since 1 Dec 2026, Workers AI.",
  ],
  [
    "Logs and traces",
    "observability/pricing",
    "From 1 Dec 2026 the shared Free allowance is 0.5 GB daily. Paid includes 50 GB ingestion and 10 GB-month storage per cycle, then $0.25 per GB and $0.10 per GB-month. Default retention is seven days. Omit prompts and private files.",
  ],
  [
    "Analytics Engine",
    "analytics/analytics-engine/pricing",
    "Published future prices are not currently billed.",
  ],
  [
    "Spending controls",
    "billing/manage/spend-management",
    "An alert sends email. A Workers limit can block every app on the account until reset or a limit change. Free limits can interrupt service. Check daily resets in UTC and paid periods on the subscription.",
  ],
  [
    "Browser Run",
    "browser-run/pricing",
    "Try your authorised local browser first. Hosted browser time includes 10 minutes daily on Free or 10 hours monthly on Paid, then $0.09 per hour. Check concurrency separately.",
  ],
].map(([name, path, rate]) => ({
  name,
  url: (path.startsWith("https:") ? path : cf + path) + "/",
  rate,
}));
export const ownership =
  "Cloudflare operates the runtime. You control data access, code, secrets, updates, backups and recovery. Use a preview for a short check and a persistent environment for durable data. Leave Hyperdrive out without Postgres. Review Access and crawler rules before changing public routes.";
export const creditRule =
  "Balances and expiry are unknown without current account evidence. Never offset Workers or storage costs with model credits.";
/** @param {string} key */
export function recipeAdvice(key) {
  if (key === "media-studio") key = "studio";
  if (key === "hello") key = "static";
  if (!Object.hasOwn(recipes, key)) return "";
  const [title, summary, ids] = recipes[key];
  return [
    title + " · USD · checked " + checked,
    summary,
    ...[...ids.map((id) => parts[id]), ...terms]
      .map((p) => [p.name, p.reason, p.rate, p.url].filter(Boolean).join(" ")),
    ownership,
    creditRule,
    "Match each binding to the selected account and environment. Compare D1 database IDs, even when a name looks like an ID. Propose a correction separately. If the reply is lost, check for the original proposal before retrying.",
    "Check whether the existing plan covers this workload. For a new subscription, show the payer, account, plan, recurring charge and estimated usage. If approval is unavailable, use the dashboard for review. After a timeout, reconcile the subscription before retrying.",
    "Review the measured pair at https://composer.loftwah.com/cloudflare#reference and architecture comparisons at https://composer.loftwah.com/cloudflare#answer before assuming savings.",
    "Recheck the account, region, requirements and prices before acting. If any change, discard this estimate. No purchases, deployment or plan changes authorised.",
  ].join("\n");
}
// Illustrate incremental Standard usage after one shared allowance.
/** @param {number} requests @param {number} cpuMs */
export function monthlyUsage(requests, cpuMs) {
  if (![requests, cpuMs].every((n) => Number.isSafeInteger(n) && n >= 0))
    return null;
  return (
    (Math.max(0, requests - 10e6) * 0.3 + Math.max(0, cpuMs - 30e6) * 0.02) /
    1e6
  );
}
const levels = [0.5, 1, 2];
/** @param {number} n */
const money = (n) => "$" + n.toFixed(2);

/** @param {string} key @param {number} base @param {number} used @param {number} now */
function computeBands(key, base, used, now) {
  if (
    !Object.hasOwn(recipes, key) ||
    !Number.isFinite(now) ||
    now < Date.parse(checked) ||
    now >= Date.parse(checked) + 30 * 86400000
  )
    return null;
  if (key === "static") return [0, 0, 0];
  if (
    key === "existing" ||
    !Number.isSafeInteger(base) ||
    base < 1 ||
    base > 1000
  )
    return null;
  const before = monthlyUsage(used * 1e6, used * 5e6);
  if (!Number.isSafeInteger(used) || used > 1000 || before === null)
    return null;
  const bands = [];
  for (const scale of levels) {
    const calls = (used + base * scale) * 1e6;
    const monthly = monthlyUsage(calls, calls * 5);
    if (monthly === null) return null;
    bands.push(monthly - before);
  }
  return bands;
}
/** @param {string} key @param {number} base @param {number} used */
export function forecast(key, base, used, now = Date.now()) {
  const bands = computeBands(key, base, used, now);
  if (!bands) return null;
  if (key === "static")
    return "Direct static delivery adds $0 at all three volumes. Building, domains and external services are separate.";
  const samples = bands.map(
    (extra) => money(extra) + " / " + money(extra * 12),
  );
  return (
    "Extra Workers usage on an existing Paid account, 30 days / 12 identical periods. Low, base and high use half, full and double volume. " +
    samples.join(" · ") +
    ". Excludes the existing $5 monthly minimum and all other services."
  );
}
// Planning values only. Neither model rates nor private account evidence enter this example.
export const assumptions = {
  rate: ["Labour per hour ($)", "60"],
  build: ["Build and integration (hours)", "8"],
  migration: ["Migration (hours)", "2"],
  specialist: ["One-time contractor fees ($)", "0"],
  maintenance: ["Monthly support and updates (hours)", "1"],
  incidents: ["Monthly incident repair (hours)", "0.5"],
  plans: ["Existing plan share per month ($)", "0"],
  licences: ["New licences and subscriptions per month ($)", "0"],
  providers: ["Specialist APIs and retries per month ($)", "5"],
  resources: ["Other metered services per month ($)", "2"],
  exit: ["Exit reserve for the year ($)", "0"],
};
export const exampleInputs = Object.fromEntries(
  Object.entries(assumptions).map(([id, [, value]]) => [id, value]),
);
export const ownershipNote =
  "Illustrative USD inputs. Replace them with your estimates. Low, base and high use half, full and double usage for compute, APIs, other meters and incident hours. Build, migration, support and fees stay fixed. Count a shared plan once. Enter zero for an unused item or clear an unknown price.";
/** @param {string} key @param {number} base @param {number} used @param {Record<string, unknown>} fields */
export function ownershipRange(key, base, used, fields, now = Date.now()) {
  const bands = computeBands(key, base, used, now);
  const rows = Object.entries(assumptions).map(([id, [label]]) => {
    const raw = fields?.[id];
    const valid =
      typeof raw === "string" &&
      /^\d{1,7}(?:\.\d{1,2})?$/.test(raw) &&
      Number(raw) <= 1000000;
    return { id, label, value: valid ? Number(raw) : null };
  });
  const inputs = rows
    .map(({ label, value }) => label + " · " + (value ?? "unknown"))
    .join("\n");
  const missing = [];
  /** @type {Record<string, number>} */
  const values = {};
  for (const { id, label, value } of rows) {
    if (value === null) missing.push(label);
    else values[id] = value;
  }
  if (!bands) missing.unshift("current compute price and valid volume");
  if (!bands || missing.length)
    return {
      inputs,
      summary: "Ownership estimate unknown. Check " + missing.join(", ") + ".",
      ranges: [],
    };
  const once =
    (values.build + values.migration) * values.rate + values.specialist;
  const recurring = values.maintenance * values.rate + values.licences;
  const variable =
    values.incidents * values.rate + values.providers + values.resources;
  const ranges = bands.map((compute, index) => {
    const monthly = recurring + variable * levels[index] + compute;
    const annual = once + monthly * 12 + values.exit;
    return {
      label: ["Low", "Base", "High"][index],
      first: once + monthly,
      annual,
      total: annual + 12 * values.plans,
    };
  });
  return {
    inputs,
    ranges,
    summary: [
      "Setup once " +
        money(once) +
        ". Annual exit reserve " +
        money(values.exit) +
        ".",
      "First 30 days / 12 months of extra costs / 12 months including allocated existing plans",
      ...ranges.map(
        (row) =>
          row.label +
          " · " +
          [row.first, row.annual, row.total].map(money).join(" / "),
      ),
    ].join("\n"),
  };
}
// A local, owner-supplied audit export is evidence to inspect, never a grant.
// Read only named aggregate fields. No file data enters the public handoff.
/**
 * @typedef {{price: number, plan: string, currency: string, period_start: string, period_end: string}} Plan
 * @typedef {{usd: unknown, through_exclusive: string, name: string}} Product
 * @param {{account: unknown, as_of: string, billing_start: string, gaps: unknown,
 *   subscriptions: Plan[], workers: {cpu_ms: number, scriptName: string}[],
 *   usage: {products: Product[], posted_usage_usd: unknown},
 *   policies?: {action: string, enabled: boolean}[]} | null} report
 */
export function auditSummary(report, now = Date.now()) {
  const unknown =
    "Account headroom unknown. Check current subscriptions and usage with billing read access.";
  if (
    !report ||
    typeof report.account !== "string" ||
    !report.account.trim() ||
    report.account.length > 100 ||
    !report.gaps ||
    Object.keys(report.gaps).length ||
    !Array.isArray(report.subscriptions) ||
    !Array.isArray(report.workers) ||
    !Array.isArray(report.usage?.products)
  )
    return unknown;
  const ts = Date.parse(report.as_of);
  const paid = report.subscriptions.filter((s) => s?.plan === "Workers Paid");
  const plan = paid[0];
  /** @param {unknown} s */
  const dollars = (s) =>
    typeof s === "string" && /^\d+(?:\.\d+)?$/.test(s) ? Number(s) : NaN;
  const cost = dollars(report.usage.posted_usage_usd);
  /** @param {number} n */
  const valid = (n) => Number.isFinite(n) && n >= 0;
  if (
    paid.length !== 1 ||
    plan.price !== 5 ||
    report.subscriptions.some(
      (s) => s?.currency !== "USD" || !valid(s.price),
    ) ||
    !(
      Date.parse(plan.period_start) <= ts &&
      ts <= now &&
      now - ts < 86400000 &&
      Date.parse(plan.period_end) > now
    ) ||
    report.billing_start !== plan.period_start ||
    !valid(cost) ||
    !report.usage.products.length ||
    report.usage.products.some(
      (p) =>
        !valid(dollars(p?.usd)) || !(Date.parse(p.through_exclusive) <= ts),
    )
  )
    return unknown;
  if (
    Math.abs(
      report.usage.products.reduce((sum, p) => sum + dollars(p.usd), 0) - cost,
    ) > 0.005
  )
    return unknown;
  const fixed = report.subscriptions.reduce((sum, row) => sum + row.price, 0);
  const cutoff = report.usage.products.reduce(
    (end, row) => Math.min(end, Date.parse(row.through_exclusive)),
    ts,
  );
  const from = Date.parse(plan.period_start);
  const to = Date.parse(plan.period_end);
  const totals = report.workers.reduce(
    (sum, r) => sum + (valid(r?.cpu_ms) ? r.cpu_ms : NaN),
    0,
  );
  if (!(cutoff > from) || !valid(totals) || !report.workers.length)
    return unknown;
  // Each meter has its own exclusive reporting end. Never extrapolate the
  // full subtotal from the date of the earliest or latest single reading.
  const projected = report.usage.products.reduce(
    (sum, row) =>
      sum +
      (dollars(row.usd) * (to - from)) /
        (Date.parse(row.through_exclusive) - from),
    fixed,
  );
  if (!valid(projected)) return unknown;
  const exhausted = report.usage.products.some(
    (row) =>
      /^Workers (CPU ms|Standard Requests) \(first /.test(row.name) &&
      dollars(row.usd) > 0,
  );
  const alerts = Array.isArray(report.policies)
    ? report.policies.filter(
        (p) => p?.action === "notification" && p.enabled === true,
      ).length
    : null;
  return [
    "Owner-provided snapshot · " + report.account + " · " + report.as_of,
    "Billing window in UTC · " +
      plan.period_start +
      " to " +
      plan.period_end +
      " (exclusive).",
    "Workers Paid · one shared account allowance. Subscription prices $" +
      fixed.toFixed(2) +
      ". Posted usage $" +
      cost.toFixed(2) +
      " remains unallocated to individual apps. Earliest meter cutoff (exclusive) " +
      new Date(cutoff).toISOString() +
      ".",
    "Next cycle estimate $" +
      projected.toFixed(2) +
      " at the same posted pace and cycle length. Delayed meters, taxes, credits and purchases can change the result. Verify the final invoice independently.",
    exhausted
      ? "Workers overage is already posted. Budget for extra usage before deploying."
      : "Remaining Worker allowance unknown. Zero posted charges do not establish capacity.",
    "Observed Worker CPU " +
      Math.round(totals).toLocaleString("en-US") +
      " ms across " +
      new Set(report.workers.map((r) => r.scriptName)).size +
      " scripts in the analytics sample. This window can differ from billing.",
    "Startup award, Gateway prepaid and external model balances, eligibility and expiry are unknown. No credit deducted.",
    "Enabled email alerts · " +
      (Number.isSafeInteger(alerts) ? alerts : "unknown") +
      ". Check the whole account budget before further work.",
  ].join("\n");
}
