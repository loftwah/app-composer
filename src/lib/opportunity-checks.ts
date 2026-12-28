import type { D1Database } from "@cloudflare/workers-types";
import {
  opportunities,
  opportunityStatus,
  staleOpportunity,
} from "./opportunities.ts";

// Fixed GET targets only. Re-review both permissions and robots bytes before extending the window.
export const registry = [
  {
    id: "alice-anderson-fund",
    url: "https://www.innovationvictoria.com/funding/the-alice-anderson-fund",
    robots: "67fc1e0f518cb3285a844c00474f18af1e7ae32ac2221374e17a9ab2b3bb8d5a",
    terms: "https://www.innovationvictoria.com/disclaimer",
  },
  {
    id: "industry-growth-program",
    url: "https://business.gov.au/grants-and-programs/industry-growth-program",
    robots: "9ba90d8979b6c47fbecb8582c168d8dc4ca4bf8957ce59f5ed518354359c8d44",
    terms: "https://business.gov.au/legal-notices/copyright",
  },
] as const;
const hour = 3600000;
const day = 24 * hour;
const reviewBy = Date.parse("2027-01-28T00:00:00Z");
type Target = (typeof registry)[number];
type Stored = {
  listing: string;
  enabled: number;
  version: number;
  lease_until: number;
  next_at: number;
  schedule_at: number | null;
  policy: string | null;
  authorised: number;
  evidence: string;
};
type Receipt = {
  at: number;
  mode: "manual" | "daily";
  elapsedMs: number;
  requests: number;
  bytes: number;
  savedBytes: number;
  status: number;
  robotsStatus: number;
  state: "matched" | "review" | "unavailable" | "policy";
  change: "first" | "same" | "changed" | "unknown";
  recovered: boolean;
  missing: string[];
  signal: boolean;
};
type Evidence = {
  key?: string;
  etag?: string;
  hash?: string;
  previousHash?: string;
  readAt?: number;
  size?: number;
  missing?: string[];
  failures?: number;
  history?: Receipt[];
};
const digest = async (value: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
const tag = (s?: string | null) =>
  s && /^(?:W\/)?"[!#-~]{0,250}"$/.test(s) ? s : undefined;
function wait(value: string | null, now: number) {
  if (!value) return 0;
  const seconds = Number(value);
  const time = /^\d+$/.test(value) ? now + seconds * 1000 : Date.parse(value);
  if (!Number.isFinite(time) || time >= 8640000000000000) return reviewBy;
  return Math.max(0, time);
}
function rule(source: Target) {
  const row = opportunities().find((item) => item.id === source.id);
  if (!row || row.source !== source.url || !row.sourceMarkers.length) return;
  return row;
}
async function key(source: Target) {
  return digest(
    JSON.stringify([source, rule(source)?.sourceMarkers, reviewBy]),
  );
}
async function body(response: Response, limit: number, receipt: Receipt) {
  const reader = response.body?.getReader();
  if (!reader) throw Error();
  const decode = new TextDecoder("utf-8", { fatal: true });
  let value = "",
    size = 0;
  try {
    for (;;) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      receipt.bytes += chunk.length;
      size += chunk.length;
      if (size > limit) throw Error();
      value += decode.decode(chunk, { stream: true });
    }
    return value + decode.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
}
// Conservative plain-text marker check, never rendered. Scripts, comments and styles are excluded.
function normalise(html: string) {
  const parts = [];
  const close = /<\/(script|style|template|noscript)\s*>/gi;
  for (let i = 0; i < html.length;) {
    if (html[i] !== "<") {
      const end = html.indexOf("<", i);
      parts.push(html.slice(i, end === -1 ? html.length : end));
      if (end === -1) break;
      i = end;
      continue;
    }
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      if (end < 0) throw Error();
      i = end + 3;
      continue;
    }
    const start = i++;
    let quote = "";
    for (; i < html.length; i++) {
      const ch = html[i];
      if (quote) {
        if (ch === quote) quote = "";
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") break;
    }
    if (i === html.length) throw Error();
    const hidden = /^<(script|style|template|noscript)\b/i
      .exec(html.slice(start, ++i))?.[1]
      ?.toLowerCase();
    if (hidden) {
      close.lastIndex = i;
      let match;
      do {
        match = close.exec(html);
        if (!match) throw Error();
      } while (match[1].toLowerCase() !== hidden);
      i = close.lastIndex;
    }
  }
  return parts
    .join(" ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
async function acquire(
  source: Target,
  mode: Receipt["mode"],
  now: number,
  saved: Evidence,
  request: typeof fetch,
) {
  const started = Date.now();
  const current = await key(source);
  const prior: Evidence =
    saved.key === current ? saved : { key: current, history: saved.history };
  const receipt: Receipt = {
    at: now,
    mode,
    elapsedMs: 0,
    requests: 0,
    bytes: 0,
    savedBytes: 0,
    status: 0,
    robotsStatus: 0,
    state: "unavailable",
    change: "unknown",
    recovered: false,
    missing: [],
    signal: false,
  };
  const row = rule(source);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let retryAt = 0;
  let evidence: Evidence = { ...prior };
  async function read(url: string, robots: boolean) {
    const headers = new Headers({
      "User-Agent":
        "ComposerOpportunityReview/1.0 (+https://composer.loftwah.com/opportunities)",
    });
    const etag = tag(prior.etag);
    if (!robots && etag && prior.hash) headers.set("If-None-Match", etag);
    receipt.requests++;
    const response = await request(url, {
      headers,
      redirect: "manual",
      signal: controller.signal,
    });
    if (robots) receipt.robotsStatus = response.status;
    else receipt.status = response.status;
    retryAt = Math.max(retryAt, wait(response.headers.get("retry-after"), now));
    if (
      !response.redirected &&
      response.status === 304 &&
      !robots &&
      headers.has("If-None-Match")
    )
      return response;
    if (
      response.status !== 200 ||
      response.redirected ||
      (!robots &&
        !/^text\/html\b/i.test(response.headers.get("content-type") ?? ""))
    ) {
      await response.body?.cancel();
      throw Error();
    }
    return response;
  }
  try {
    if (!row || now >= reviewBy) {
      receipt.state = "policy";
      throw Error();
    }
    const rules = await body(
      await read(new URL("/robots.txt", source.url).href, true),
      16384,
      receipt,
    );
    if ((await digest(rules)) !== source.robots || retryAt > now) {
      receipt.state = "policy";
      throw Error();
    }
    const before = receipt.bytes;
    const response = await read(source.url, false);
    if (response.status === 304) {
      receipt.savedBytes = prior.size ?? 0;
      receipt.change = "same";
      receipt.missing = prior.missing ?? [];
    } else {
      const text = normalise(await body(response, 1000000, receipt));
      if (!text) throw Error();
      const hash = await digest(text);
      receipt.change = !prior.hash
        ? "first"
        : prior.hash === hash
          ? "same"
          : "changed";
      receipt.missing = row.sourceMarkers.filter(
        (marker) => !text.includes(marker.toLowerCase()),
      );
      evidence = {
        ...prior,
        etag: tag(response.headers.get("etag")),
        previousHash: prior.hash,
        hash,
        size: receipt.bytes - before,
        missing: receipt.missing,
      };
    }
    receipt.recovered = Boolean(prior.failures);
    receipt.state = receipt.missing.length ? "review" : "matched";
    evidence.readAt = now;
    evidence.failures = 0;
  } catch {
    evidence.failures = Math.min((prior.failures ?? 0) + 1, 6);
  } finally {
    clearTimeout(timer);
  }
  const last = prior.history?.[0];
  receipt.signal =
    receipt.recovered ||
    (!last
      ? receipt.state !== "matched"
      : receipt.state !== last.state ||
        JSON.stringify(receipt.missing) !== JSON.stringify(last.missing));
  receipt.elapsedMs = Math.max(0, Date.now() - started);
  evidence.history = [receipt, ...(prior.history ?? [])].slice(0, 7);
  const delay =
    evidence.failures && receipt.state !== "policy"
      ? Math.min(day, 6 * hour * 2 ** (evidence.failures - 1))
      : day;
  return { evidence, next: Math.max(now + delay, retryAt) };
}
async function stored(db: D1Database, id: string) {
  return db
    .prepare(
      "SELECT listing,enabled,version,lease_until,next_at,schedule_at,policy,evidence,EXISTS(SELECT 1 FROM users WHERE id=opportunity_checks.schedule_by AND role=50 AND disabled=0) AS authorised FROM opportunity_checks WHERE listing=?",
    )
    .bind(id)
    .first<Stored>();
}
export async function opportunityChecks(db: D1Database, now = Date.now()) {
  const items = await Promise.all(
    registry.map(async (source) => {
      const row = rule(source);
      const record = await stored(db, source.id);
      const prior: Evidence = JSON.parse(record?.evidence ?? "{}");
      const policy = await key(source);
      const current = prior.key === policy;
      const history = prior.history ?? [];
      const latest = history[0];
      const running = (record?.lease_until ?? 0) > now;
      const allowed = !!row && now < reviewBy;
      const scheduleBlocked =
        !!record?.enabled &&
        (!allowed || !record.authorised || record.policy !== policy);
      const overdue = !!record?.lease_until && !running;
      return {
        id: source.id,
        title: row?.title ?? source.id,
        source: source.url,
        terms: source.terms,
        reviewBy,
        allowed,
        scheduleBlocked,
        policy,
        enabled: !!record?.enabled,
        version: record?.version ?? 0,
        scheduleAt: record?.schedule_at ?? null,
        running,
        nextAt: record?.next_at ?? 0,
        canCheck: allowed && !running && (record?.next_at ?? 0) <= now,
        readAt: prior.readAt ?? null,
        hash: prior.hash ?? null,
        previousHash: prior.previousHash ?? null,
        stale:
          !allowed ||
          !current ||
          overdue ||
          !prior.readAt ||
          now - prior.readAt >= day * 2 ||
          !!prior.failures,
        verifiedOn: row?.verifiedOn,
        status: row && opportunityStatus(row, now),
        publicNeedsRecheck: row && staleOpportunity(row, now),
        state:
          !allowed || scheduleBlocked
            ? "policy"
            : !current
              ? "unread"
              : overdue
                ? "interrupted"
                : (latest?.state ?? "unread"),
        history,
      };
    }),
  );
  return { items, modelCalls: 0, tokens: 0, providerSpend: 0 };
}
export type CheckReport = Awaited<ReturnType<typeof opportunityChecks>>;
export type CheckAction = {
  action: "check" | "enable" | "pause";
  policy: string;
  id: string;
  version: number;
};
export async function controlOpportunityCheck(
  db: D1Database,
  owner: string,
  input: CheckAction,
  now = Date.now(),
  request = fetch,
) {
  const source = registry.find((target) => target.id === input.id);
  if (!source) throw Error("Unsupported listing");
  if (!["check", "enable", "pause"].includes(input.action))
    throw Error("Unknown action");
  if (input.action !== "pause" && input.policy !== (await key(source)))
    throw Error("Refresh the policy");
  await db
    .prepare("INSERT OR IGNORE INTO opportunity_checks(listing) VALUES(?)")
    .bind(input.id)
    .run();
  if (input.action === "check")
    await poll(db, source, "manual", now, request, input.version);
  else {
    if (input.action === "enable" && (!rule(source) || now >= reviewBy))
      throw Error("Registry needs review");
    const result = await db
      .prepare(
        "UPDATE opportunity_checks SET enabled=?,policy=?,schedule_by=?,schedule_at=?,version=version+1 WHERE listing=? AND version=?",
      )
      .bind(
        input.action === "enable" ? 1 : 0,
        input.action === "enable" ? await key(source) : null,
        owner,
        now,
        input.id,
        input.version,
      )
      .run();
    if (!result.meta.changes) throw Error("Refresh the source checks");
  }
  return opportunityChecks(db, now);
}
async function poll(
  db: D1Database,
  source: Target,
  mode: Receipt["mode"],
  now: number,
  request: typeof fetch,
  version?: number,
) {
  const record = await stored(db, source.id);
  if (
    !record ||
    !rule(source) ||
    now >= reviewBy ||
    record.next_at > now ||
    record.lease_until > now ||
    (mode === "daily"
      ? !record.enabled || !record.authorised
      : version !== record.version)
  )
    return;
  const prior: Evidence = JSON.parse(record.evidence);
  if (mode === "daily" && record.policy !== (await key(source))) return;
  const lease = now + 60000;
  const claim = await db
    .prepare(
      "UPDATE opportunity_checks SET lease_until=?,next_at=?,version=version+1 WHERE listing=? AND version=? AND next_at<=? AND lease_until<=?" +
        (mode === "daily"
          ? " AND enabled=1 AND EXISTS(SELECT 1 FROM users WHERE id=opportunity_checks.schedule_by AND role=50 AND disabled=0)"
          : ""),
    )
    .bind(lease, now + 6 * hour, source.id, record.version, now, now)
    .run();
  if (!claim.meta.changes) return;
  const { evidence, next } = await acquire(source, mode, now, prior, request);
  await db
    .prepare(
      "UPDATE opportunity_checks SET lease_until=0,next_at=?,evidence=?,version=version+1 WHERE listing=? AND lease_until=?",
    )
    .bind(next, JSON.stringify(evidence), source.id, lease)
    .run();
}
export async function runScheduledOpportunityChecks(
  db: D1Database,
  date: Date,
  request = fetch,
) {
  for (const source of registry)
    await poll(db, source, "daily", date.getTime(), request);
}
