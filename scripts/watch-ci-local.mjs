import { localReviews, supported, counterexample } from "./watch-ci-review.mjs";
import { triage } from "../src/lib/watch-ci.ts";
import { DatabaseSync } from "node:sqlite";
import { execFile, spawn, spawnSync } from "node:child_process";

export { selection } from "../src/lib/watch-ci.ts";
import {
  selectAssertion,
  pollWatchCi,
  pauseWatchCi,
  watchCiKey,
} from "../src/lib/watch-ci.ts";
import { observe } from "./watch-ci-github.mjs";

// Never send gh stdout to a terminal. Only fixed markers and the exact
// tenant assertion may leave the transport, even on a successful read.
export const logCap = 2 * 1024 * 1024;
export function summariseLog(bytes, metrics) {
  metrics.logBytes = bytes.length;
  if (!bytes.length || bytes.length > logCap) return { status: "incomplete" };
  const text = bytes.toString("utf8").replace(/\x1b\[[0-9;]{0,40}m/g, "");
  metrics.assertionErrors = text.split("AssertionError").length - 1;
  metrics.errorAnnotations = text.split("##[error]").length - 1;
  metrics.diffs = text.split("Diff in ").length - 1;
  return selectAssertion(text);
}
let allowEscapes;
export async function readLog(repository, id, metrics) {
  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    !/^[a-zA-Z0-9][\w-]*\/[\w-][\w.-]*$/.test(repository)
  )
    return null;
  // Local feature probe for older CLI versions. Never retry a log request.
  allowEscapes ??=
    spawnSync("gh", ["api", "--allow-escape-sequences", "--help"], {
      stdio: "ignore",
      timeout: 2000,
    }).status === 0;
  const child = spawn(
    "gh",
    [
      "api",
      ...(allowEscapes ? ["--allow-escape-sequences"] : []),
      "--hostname",
      "github.com",
      "repos/" + repository + "/actions/jobs/" + id + "/logs",
    ],
    { stdio: ["ignore", "pipe", "ignore"], timeout: 12000 },
  );
  const finished = new Promise((resolve) => {
    child.once("error", () => resolve(false));
    child.once("close", (code) => resolve(code === 0));
  });
  const parts = [];
  let size = 0;
  try {
    for await (const chunk of child.stdout) {
      size += chunk.length;
      if (size > logCap) return { status: "incomplete" };
      parts.push(chunk);
    }
    if (!(await finished))
      return { status: size ? "incomplete" : "unavailable" };
    return summariseLog(Buffer.concat(parts), metrics);
  } finally {
    if (child.exitCode === null) child.kill();
  }
}

// This transport is private to the validated reader. Never accept a URL or
// command from tool input. Drop all headers except the rate-limit controls.
export function cliMetadata(repository) {
  const base = "https://api.github.com/repos/" + repository;
  return async (url, { signal }) => {
    if (
      (url !== base && !url.startsWith(base + "/")) ||
      !/^[a-zA-Z0-9][\w-]*\/[\w-][\w.-]*$/.test(repository)
    )
      throw Error();
    const path = url.slice("https://api.github.com/".length);
    const args = [
      "api",
      "--hostname",
      "github.com",
      "--include",
      "-H",
      "Cache-Control: no-cache",
      path,
    ];
    if (url === base) args.push("--jq", "{full_name,private,fork,visibility}");
    return new Promise((resolve, reject) => {
      execFile(
        "gh",
        args,
        { signal, timeout: 7000, maxBuffer: 2100000 },
        (error, stdout) => {
          const split = /\r?\n\r?\n/.exec(stdout);
          const status = Number(/^HTTP\/[0-9.]+ (\d{3})/.exec(stdout)?.[1]);
          if (
            !split ||
            ![200, 403, 429].includes(status) ||
            (status === 200 && error)
          )
            return reject(Error());
          const headers = new Headers();
          const head = stdout.slice(0, split.index);
          for (const match of head.matchAll(
            /^(retry-after|x-ratelimit-reset|x-ratelimit-remaining): *(\d+) *$/gim,
          ))
            headers.set(match[1], match[2]);
          resolve(
            new Response(
              status === 200
                ? stdout.slice(split.index + split[0].length)
                : null,
              { status, headers },
            ),
          );
        },
      );
    });
  };
}

export function openWatch(
  path,
  target,
  {
    logs = false,
    metadata = false,
    reader,
    excerpt,
    investigator,
    receive = false,
  } = {},
) {
  const key = watchCiKey(target);
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS watches(k TEXT PRIMARY KEY, revision INTEGER, body TEXT);
    CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, k TEXT, body TEXT);
    CREATE TABLE IF NOT EXISTS history(k TEXT, body TEXT);`);
  const reviews = localReviews(db, key);
  const load = (k) => {
    const row = db.prepare("SELECT body FROM watches WHERE k=?").get(k);
    return row ? JSON.parse(row.body) : null;
  };
  const store = {
    load,
    compareAndSwap(k, rev, next) {
      const encoded = JSON.stringify(next);
      const change =
        rev === 0
          ? db
              .prepare("INSERT OR IGNORE INTO watches VALUES(?,?,?)")
              .run(k, next.revision, encoded)
          : db
              .prepare(
                "UPDATE watches SET revision=?,body=? WHERE k=? AND revision=?",
              )
              .run(next.revision, encoded, k, rev);
      return change.changes === 1;
    },
  };
  const recent = (table) =>
    db
      .prepare(
        "SELECT body FROM " + table + " WHERE k=? ORDER BY rowid DESC LIMIT 12",
      )
      .all(key)
      .map((row) => JSON.parse(row.body));
  function inspect(now) {
    const state = load(key);
    const stale = state?.lastRead == null || now - state.lastRead > 600000;
    const verification = state?.paused
      ? "paused"
      : state?.leaseUntil > now
        ? "checking"
        : !state ||
            state.leaseUntil ||
            ["unknown", "stale", "ready"].includes(state.result)
          ? "unconfirmed"
          : stale
            ? "expired"
            : "observed";
    return {
      target,
      state,
      verification,
      stale,
      logs: logs ? "gh" : "off",
      metadata: metadata ? "gh" : "anonymous",
      delivery: "local inbox",
      nextCheck: state?.paused
        ? null
        : Math.max(
            state?.nextDue ?? 0,
            state?.retryAt ?? 0,
            state?.leaseUntil ?? 0,
          ) || null,
      history: recent("history"),
      inbox: recent("inbox"),
      findings: recent("ci_reviews"),
    };
  }
  async function command(action, now = Date.now(), input) {
    if (action === "decline") {
      const brief = await command("investigate", now);
      if (
        !brief.ready ||
        !input?.jobId ||
        input.jobId !== brief.observation.jobId
      )
        return { declined: false };
      return reviews.decline(brief, now);
    }
    if (action === "return" && receive)
      return reviews.submit(await command("investigate", now), input, now);
    if (action === "inspect") return inspect(now);
    if (action === "investigate") {
      const { state, verification } = inspect(now);
      const job = state?.latest;
      if (
        !job ||
        verification !== "observed" ||
        !state.incident ||
        state.hold !== job.sha ||
        !["investigate", "repeat"].includes(state.result) ||
        job.status !== "fail"
      )
        return {
          target,
          ready: false,
          reason: "Check the selected branch for a current failure first.",
        };
      const entry = db
        .prepare("SELECT body FROM inbox WHERE id=? AND k=?")
        .get(state.incident, key);
      if (!entry)
        return {
          target,
          ready: false,
          reason: "The local investigation is missing.",
        };
      const request = JSON.parse(entry.body);
      return {
        target,
        ready: true,
        caseKey: state.incident,
        revision: state.revision,
        finding: reviews.read(state.incident),
        observation: job,
        request,
        ...triage(request.excerpt),
        ...(supported(request)
          ? {
              replay: counterexample(),
              disprove:
                "Send Moss A before Fern A, A and B. A shared ID key predicts Fern 1 and Moss 1. If Fern still gets 2, reject this explanation. A workspace key must give Fern 2 and Moss 1 in either order, then Fern 3 after C.",
            }
          : {}),
      };
    }
    if (action === "pause" || action === "resume") {
      await pauseWatchCi(target, store, action === "pause");
      return inspect(now);
    }
    if (action !== "run" && action !== "tick")
      throw Error("Unknown watch command");
    const metrics = { calls: 0, logReads: 0, newRequests: 0, modelCalls: 0 };
    const selected = {};
    const start = performance.now();
    const receipt = await pollWatchCi(
      target,
      store,
      {
        readStatus: (previous) =>
          reader
            ? reader(previous)
            : observe(
                target,
                previous,
                metrics,
                metadata ? cliMetadata(target.repository) : fetch,
                selected,
                metadata,
              ),
        readExcerpt(job, limit) {
          if (excerpt) return excerpt(job, limit);
          if (!logs) return null;
          metrics.logReads++;
          metrics.logJobId = selected.jobId;
          return readLog(target.repository, selected.jobId, metrics);
        },
        sendOnce(id, request) {
          const effect = db
            .prepare(
              "INSERT OR IGNORE INTO inbox SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM watches WHERE k=? AND json_extract(body,'$.paused')=0)",
            )
            .run(id, key, JSON.stringify(request), key);
          if (effect.changes) metrics.newRequests++;
          return db
            .prepare("SELECT 1 FROM inbox WHERE id=? AND k=?")
            .get(id, key)
            ? "accepted"
            : "rejected";
        },
      },
      now,
      action === "tick",
    );
    const { result, state } = receipt;
    if (investigator && result === "investigate") {
      const finding = await reviews.run(
        await command("investigate", now),
        investigator,
        now,
      );
      if (finding) {
        metrics.modelCalls = finding.answer ? 1 : null;
        metrics.investigator = finding.state;
        metrics.inputTokens = finding.answer?.inputTokens ?? null;
        metrics.outputTokens = finding.answer?.outputTokens ?? null;
      }
    }
    const observed = [
      "healthy",
      "pending",
      "repeat",
      "investigate",
      "recovered",
      "uncertain",
      "rejected",
    ].includes(result)
      ? state.latest
      : null;
    const summary = {
      at: now,
      result,
      reason: state.reason,
      hold: state.hold,
      headChanged: selected.headChanged,
      runChanged: selected.runChanged,
      run: observed?.run ?? null,
      sha: observed?.sha ?? null,
      jobId: observed?.jobId ?? null,
      attempt: observed?.attempt ?? null,
      ms: Math.round(performance.now() - start),
      ...metrics,
    };
    if (result === "early" || (action === "tick" && result === "paused"))
      return { poll: summary, ...inspect(now) };
    db.prepare("INSERT INTO history VALUES (?,?)").run(
      key,
      JSON.stringify(summary),
    );
    db.prepare(
      "DELETE FROM history WHERE k=? AND rowid NOT IN (SELECT rowid FROM history WHERE k=? ORDER BY rowid DESC LIMIT 200)",
    ).run(key, key);
    return { poll: summary, ...inspect(now) };
  }
  return { command, close: () => db.close() };
}
