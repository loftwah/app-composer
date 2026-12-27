import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { z } from "zod";
import { pollWatchCi, pauseWatchCi, watchCiKey } from "../src/lib/watch-ci.ts";
import { observe } from "./watch-ci-github.mjs";

export function selection(args) {
  const [repository, ref, workflow, name] = z
    .tuple([
      z
        .string()
        .max(160)
        .regex(/^[a-zA-Z0-9][\w-]*\/[\w-][\w.-]*$/),
      z
        .string()
        .max(160)
        .regex(/^[\w-][\w./-]*$/)
        .refine((x) => !x.includes("..") && !x.includes("//")),
      z
        .string()
        .max(160)
        .regex(/^[\w-][\w.-]*\.ya?ml$/),
      z
        .string()
        .max(160)
        .regex(/^[\w][\w .,/()+:-]*$/),
    ])
    .parse(args);
  return { workspace: "local", repository, ref, workflow, name };
}

// gh is optional. Only the job id from the verified public run can enter this call.
async function readLog(repository, id, limit) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const child = spawn(
    "gh",
    [
      "api",
      "--hostname",
      "github.com",
      "repos/" + repository + "/actions/jobs/" + id + "/logs",
    ],
    { stdio: ["ignore", "pipe", "ignore"], timeout: 8000 },
  );
  const finished = new Promise((resolve) => {
    child.once("error", () => resolve(false));
    child.once("close", (code) => resolve(code === 0));
  });
  const parts = [];
  let remaining = limit;
  try {
    for await (const chunk of child.stdout) {
      parts.push(chunk.subarray(0, remaining));
      remaining -= chunk.length;
      if (remaining <= 0) {
        child.kill();
        break;
      }
    }
    if (remaining > 0 && !(await finished)) return null;
    return Buffer.concat(parts).toString("utf8");
  } finally {
    if (child.exitCode === null) child.kill();
  }
}

export function openWatch(
  path,
  target,
  { logs = false, reader, excerpt } = {},
) {
  const key = watchCiKey(target);
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS watches(k TEXT PRIMARY KEY, revision INTEGER, body TEXT);
    CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY, k TEXT, body TEXT);
    CREATE TABLE IF NOT EXISTS history(k TEXT, body TEXT);`);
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
  function inspect() {
    const state = load(key);
    return {
      target,
      state,
      stale: !state?.lastRead || Date.now() - state.lastRead > 600000,
      logs: logs ? "gh" : "off",
      delivery: "local inbox",
      history: recent("history"),
      inbox: recent("inbox"),
    };
  }
  async function command(action, now = Date.now()) {
    if (action === "inspect") return inspect();
    if (action === "pause" || action === "resume") {
      await pauseWatchCi(target, store, action === "pause");
      return inspect();
    }
    if (action !== "run") throw Error("Unknown watch command");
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
            : observe(target, previous, metrics, fetch, selected),
        readExcerpt(job, limit) {
          if (excerpt) return excerpt(job, limit);
          if (!logs) return null;
          metrics.logReads++;
          return readLog(target.repository, selected.jobId, limit);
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
    );
    const { result, state } = receipt;
    const summary = {
      at: now,
      result,
      reason: state.reason,
      hold: state.hold,
      run: state.latest?.run,
      attempt: state.latest?.attempt,
      ms: Math.round(performance.now() - start),
      ...metrics,
    };
    db.prepare("INSERT INTO history VALUES (?,?)").run(
      key,
      JSON.stringify(summary),
    );
    db.prepare(
      "DELETE FROM history WHERE k=? AND rowid NOT IN (SELECT rowid FROM history WHERE k=? ORDER BY rowid DESC LIMIT 200)",
    ).run(key, key);
    return { poll: summary, ...inspect() };
  }
  return { command, close: () => db.close() };
}
