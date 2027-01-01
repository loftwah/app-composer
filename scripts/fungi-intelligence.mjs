import { createHash } from "node:crypto";
import {
  mkdir,
  readFile,
  rename,
  writeFile,
  open,
  unlink,
} from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import registry from "../config/fungi-upstream.json" with { type: "json" };

const hash = (text) => createHash("sha256").update(text).digest("hex");
const hour = 3600000;
function classify(title) {
  for (const [kind, pattern] of Object.entries({
    security: /security|CVE-|vulnerab|permission|unauthor/i,
    breaking: /breaking|!:|incompatible|remove/i,
    deprecation: /deprecat|sunset/i,
    cost: /cost|price|credit/i,
    performance: /perf|latency|faster|memory/i,
    feature: /feat|add|support/i,
  }))
    if (pattern.test(title)) return kind;
  return "revision";
}
function project(source, text) {
  const { kind, id } = source;
  if (kind === "docs" || kind === "versions") {
    const content = text
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (kind === "versions") {
      const row = content.match(
        /Fungi Oyster Spore Prints Darkroom Tourtois Node ((?:\d+\.\d+\.\d+ ){6})/,
      );
      if (row) return { revision: row[1].trim(), capability: "compatibility" };
    } else if (
      content.length > 300 &&
      /Fungi/i.test(content) &&
      content.toLowerCase().includes(id)
    )
      return { revision: hash(content), capability: "documentation" };
  } else {
    const data = JSON.parse(text);
    if (kind === "git") {
      const head = data?.[0];
      if (
        /^[0-9a-f]{40}$/.test(head?.sha) &&
        typeof head.commit?.message === "string" &&
        Number.isFinite(Date.parse(head.commit.committer?.date))
      )
        return {
          revision: head.sha,
          capability: classify(head.commit.message.split("\n")[0]),
          publishedAt: head.commit.committer.date,
        };
    }
    if (
      kind === "npm" &&
      data?.name === "@fungi.computer/" + id.slice(4) &&
      /^\d+\.\d+\.\d+$/.test(data.version)
    )
      return { revision: data.version, capability: "package" };
  }
  throw Error("schema");
}

export async function check(
  source,
  prev = {},
  request = fetch,
  now = Date.now(),
) {
  const at = new Date(now).toISOString();
  const prior = prev.url === source.url ? prev : { url: source.url };
  if (Date.parse(prior.nextAttempt) > now) return prior;
  const headers =
    prior.etag && prior.revision ? { "If-None-Match": prior.etag } : {};
  let reason = "unavailable",
    delay = 0;
  try {
    const res = await request(source.url, {
      headers,
      signal: AbortSignal.timeout(10000),
      redirect: "error",
    });
    let observation;
    if (res.status === 304 && headers["If-None-Match"])
      observation = { ...prior };
    else {
      if (res.status !== 200) {
        reason = "HTTP " + res.status;
        const retry = res.headers.get("retry-after");
        if (retry)
          delay = Number.isFinite(Number(retry))
            ? Number(retry) * 1000
            : Date.parse(retry) - now || 0;
        await res.body?.cancel();
        throw Error(reason);
      }
      let bytes = 0;
      const chunks = [];
      for await (const chunk of res.body) {
        bytes += chunk.length;
        if (bytes > 2_000_000) {
          reason = "size limit";
          throw Error(reason);
        }
        chunks.push(chunk);
      }
      reason = "incompatible schema";
      observation = {
        ...project(source, Buffer.concat(chunks).toString()),
        etag: res.headers.get("etag"),
      };
    }
    const changed = prior.revision !== observation.revision;
    const previous = changed
      ? (prior.revision ?? source.baseline)
      : prior.previous;
    return {
      ...observation,
      url: source.url,
      previous,
      lastAttempt: at,
      lastSuccess: at,
      lastChange: changed ? at : prior.lastChange,
      failures: 0,
      reason: null,
      nextAttempt: new Date(now + hour).toISOString(),
    };
  } catch {
    const failures = (prior.failures ?? 0) + 1;
    return {
      ...prior,
      reason,
      failures,
      lastAttempt: at,
      nextAttempt: new Date(
        now +
          Math.max(
            Math.min(delay, 7 * 24 * hour),
            Math.min(24 * hour, 60000 * 2 ** Math.min(failures, 11)),
          ),
      ).toISOString(),
    };
  }
}
export function summary(sources, now = Date.now()) {
  const findings = {},
    coverage = {};
  for (const source of registry.sources) {
    const row = sources[source.id];
    coverage[source.id] = !row?.lastSuccess
      ? "unknown"
      : now - Date.parse(row.lastSuccess) > 24 * hour
        ? "stale"
        : row.reason
          ? "degraded"
          : "checked";
    if (!row?.previous || row.previous === row.revision) continue;
    const owner = registry.owners[source.owner];
    const urgent = ["security", "breaking"].includes(row.capability);
    const key = [source.id, row.revision, row.capability, source.owner].join(
      ":",
    );
    findings[key] = {
      ...owner,
      consumer: source.owner,
      priority: urgent ? "urgent" : "review",
      decision: urgent ? "experiment" : "defer",
      reason:
        "Upstream evidence alone does not qualify the installed consumer.",
      action: urgent
        ? "Review immediately and isolate the affected contract."
        : "Run the proof at the next review before adoption.",
      cost: "Local or read-only checks. No generation.",
      from: row.previous,
      to: row.revision,
      diff:
        source.kind === "git"
          ? source.url
              .split("/commits?")[0]
              .replace("api.github.com/repos", "github.com") +
            "/compare/" +
            row.previous +
            "..." +
            row.revision
          : source.url,
      lagMs: row.publishedAt
        ? Date.parse(row.lastChange) - Date.parse(row.publishedAt)
        : null,
    };
  }
  return { coverage, findings };
}
async function main() {
  const dir = resolve("output/fungi-intelligence");
  await mkdir(dir, { recursive: true });
  const lock = await open(dir + "/lock", "wx", 0o600);
  try {
    const file = dir + "/state.json";
    const prior = await readFile(file, "utf8")
      .then(JSON.parse)
      .catch((e) => {
        if (e.code !== "ENOENT") throw e;
      });
    if (prior && prior.schema !== "composer.fungi-upkeep-watch/1")
      throw Error("Unsupported checkpoint");
    const sources = {};
    for (const source of registry.sources) {
      const row = await check(source, prior?.sources[source.id]);
      if (source.kind === "git")
        row[source.id === "rune" ? "observedSha" : "sourceSha"] = row.revision;
      sources[source.id] = row;
    }
    const result = {
      schema: "composer.fungi-upkeep-watch/1",
      sources,
      ...summary(sources),
    };
    await writeFile(file + ".tmp", JSON.stringify(result, null, 2) + "\n", {
      mode: 0o600,
    });
    await rename(file + ".tmp", file);
    console.log(
      JSON.stringify(
        {
          file,
          coverage: result.coverage,
          review: Object.keys(result.findings),
        },
        null,
        2,
      ),
    );
    if (Object.values(result.coverage).some((x) => x !== "checked"))
      process.exitCode = 2;
  } finally {
    await lock.close();
    await unlink(dir + "/lock");
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
