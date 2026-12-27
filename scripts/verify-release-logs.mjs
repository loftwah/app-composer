// Only loopback. A disposable receiver exercises HEC framing, not a Splunk installation.
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { once } from "node:events";
import { createIntegrationAdapter } from "../lib/platform/integration-adapter.mjs";
import { stableAvailability } from "../labs/platform/native-incident.mjs";

const root = await mkdtemp(join(tmpdir(), "composer-release-logs-"));
const path = join(root, "receiver.sqlite");
const db = new DatabaseSync(path);
db.exec("CREATE TABLE logs(id TEXT PRIMARY KEY, body TEXT NOT NULL)");
const store = db.prepare("INSERT OR IGNORE INTO logs VALUES (?, ?)");
const read = new DatabaseSync(path, { readOnly: true });
const scope = { teamId: "team-a", appId: "trail-notes", environment: "lab" };
const sample = {
  ...scope,
  operationId: randomUUID(),
  releaseId: "trail-23",
  outcome: "failed",
  sourceSha: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  summary: "SENSITIVE-FIXTURE",
};
let token = randomUUID(),
  mode = "normal",
  requests = 0,
  duplicates = 0,
  healthy = false;
const server = createServer(async (req, res) => {
  if (req.url === "/visitor-book") {
    res
      .writeHead(healthy ? 200 : 500)
      .end(healthy ? "Welcome to Trail Notes" : "Unavailable");
    return;
  }
  requests++;
  assert.equal(req.method, "POST");
  assert.equal(req.url, "/services/collector/event");
  let raw = "";
  for await (const chunk of req) raw += chunk;
  assert(!raw.includes("SENSITIVE-FIXTURE") && !raw.includes(token));
  if (req.headers.authorization !== "Splunk " + token)
    return res.writeHead(403).end();
  if (mode === "rate") return res.writeHead(429, { "Retry-After": "1" }).end();
  const { event } = JSON.parse(raw);
  if (
    mode !== "drop" &&
    !store.run(event.eventId, JSON.stringify(event)).changes
  )
    duplicates++;
  if (mode === "timeout") return;
  if (mode === "partial") return res.end('{"code":');
  res.end('{"code":0,"text":"Success"}');
});

try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const config = () => ({
    destinations: {
      hec: { ...scope, url: base + "/services/collector/event", token },
    },
    timeoutMs: 250,
  });
  assert.throws(() => createIntegrationAdapter(config()));
  const connect = () =>
    createIntegrationAdapter({ ...config(), allowLoopbackFixture: true })
      .deliverReleaseLog;
  const old = connect();
  for (const patch of [
    { teamId: "team-b" },
    { appId: "other" },
    { environment: "production" },
    { url: base },
    { action: "resolve" },
  ])
    await assert.rejects(old({ ...sample, ...patch }));
  assert.equal(requests, 0);
  const first = await old(sample);
  assert.equal(first.status, "accepted");
  const replay = await old({ ...sample, summary: "different wording" });
  assert.equal(replay.eventId, first.eventId);
  assert.equal(duplicates, 1);
  token = randomUUID();
  const revoked = await old({ ...sample, outcome: "changed" });
  assert.equal(revoked.httpStatus, 403);
  assert.equal(revoked.status, "rejected");
  const send = connect();
  const probe = async () => {
    const result = await fetch(base + "/visitor-book");
    return {
      healthy:
        result.status === 200 &&
        (await result.text()) === "Welcome to Trail Notes",
    };
  };
  const start = performance.now();
  const lookup = read.prepare(
    "SELECT body FROM logs WHERE json_extract(body,'$.operationId')=? AND json_extract(body,'$.outcome')=?",
  );
  function check(receipt, outcome) {
    const rows = lookup.all(sample.operationId, outcome);
    assert.equal(rows.length, 1);
    const { summary, ...expected } = sample;
    assert.deepEqual(JSON.parse(rows[0].body), {
      ...expected,
      outcome,
      eventId: receipt.eventId,
    });
  }
  check(first, "failed");
  const alert = !(await probe()).healthy;
  assert(alert);
  const evaluationMs = performance.now() - start;
  await assert.rejects(
    stableAvailability(probe, { intervalMs: 10 }),
    /verification failed/,
  );
  healthy = true; // operator changes the fixture, never the incoming alert
  const stable = await stableAvailability(probe, { intervalMs: 10 });
  mode = "rate";
  const recovery = { ...sample, outcome: "recovered" };
  const limited = await send(recovery);
  assert.equal(limited.retryAfterSeconds, 1);
  assert.equal(limited.status, "throttled");
  assert.equal(lookup.get(sample.operationId, "recovered"), undefined);
  await new Promise((resolve) =>
    setTimeout(resolve, limited.retryAfterSeconds * 1000),
  );
  mode = "normal";
  const retry = await send(recovery);
  assert.equal(retry.eventId, limited.eventId);
  assert.equal(retry.status, "accepted");
  check(retry, "recovered");
  const receipts = { first, replay, revoked, limited, retry };
  for (const fault of ["timeout", "partial", "drop"]) {
    mode = fault;
    const receipt = await send({ ...sample, outcome: fault });
    receipts[fault] = receipt;
    assert.equal(receipt.status, fault === "drop" ? "accepted" : "unknown");
    if (fault !== "drop") check(receipt, fault);
    else assert.equal(lookup.get(sample.operationId, fault), undefined);
  }
  assert.equal(requests, 8);
  const stored = read
    .prepare("SELECT body FROM logs ORDER BY rowid")
    .all()
    .map((row) => JSON.parse(row.body));
  assert.equal(stored.length, 4);
  const report = {
    schema: "composer.release-log-check/1",
    node: process.version,
    sqlite: read.prepare("SELECT sqlite_version() v").get().v,
    observedAt: new Date().toISOString(),
    requests,
    duplicates,
    receipts,
    stored,
    evaluationMs,
    samples: stable.count,
    spanMs: stable.spanMs,
  };
  const output = JSON.stringify(report, null, 2);
  assert(!output.includes(token) && !output.includes(sample.summary));
  console.log(output);
} finally {
  server.close();
  server.closeAllConnections();
  read.close();
  db.close();
  await rm(root, { recursive: true, force: true });
}
