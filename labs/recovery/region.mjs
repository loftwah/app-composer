// A private, operator-run regional service. No public DNS or external traffic.
import assert from "node:assert/strict";
import { createServer, request } from "node:https";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";

function requestCount(origin, ca, key, method, job) {
  const path = "/v1/teams/creek/lab/count-01";
  if (
    job.id !== "count-01" ||
    job.walk !== 1 ||
    !["PUT", "GET"].includes(method)
  )
    throw Error("Outside regional route");
  const payload =
    method === "GET"
      ? ""
      : JSON.stringify({ version: 1, walk: job.walk, revision: 2 });
  return new Promise((resolve, reject) => {
    const req = request(
      origin + path,
      {
        method,
        ca,
        agent: false,
        headers: {
          authorization: "Bearer " + key,
          "content-type": "application/json",
        },
      },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => {
          raw += chunk;
          if (raw.length > 512) req.destroy(new Error("Oversize reply"));
        });
        res.on("end", () => {
          try {
            resolve({
              status: res.statusCode,
              record: raw ? JSON.parse(raw) : null,
              bytes: Buffer.byteLength(raw) + Buffer.byteLength(payload),
            });
          } catch (error) {
            reject(error);
          }
        });
      },
    );
    const timeout = setTimeout(
      () => req.destroy(new Error("Unknown outcome")),
      300,
    );
    req.on("close", () => clearTimeout(timeout));
    req.on("error", reject);
    req.end(payload);
  });
}

export async function regional(run, root, data) {
  const keyFile = join(root, "region.key"),
    certFile = join(root, "region.pem"),
    config = join(root, "region.cnf");
  await writeFile(
    config,
    "[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=127.0.0.1\n[ext]\nsubjectAltName=IP:127.0.0.1\n",
  );
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-config",
      config,
      "-keyout",
      keyFile,
      "-out",
      certFile,
    ],
    { stdio: "ignore" },
  );
  const ca = await readFile(certFile);
  const db = new DatabaseSync(join(data, "state.sqlite"));
  const queue = db.prepare("SELECT * FROM outbox WHERE state='queued'").get();
  assert.equal(queue.id, "count-01");
  // The service owns its own operation IDs. A replay returns the previous count.
  const counts = new Map();
  let token = randomUUID(),
    ready = false,
    revision = 1;
  const server = run.server(
    createServer(
      { cert: ca, key: await readFile(keyFile) },
      async (req, res) => {
        const send = (status, body) =>
          res
            .writeHead(status, { "content-type": "application/json" })
            .end(JSON.stringify(body));
        if (req.url !== "/v1/teams/creek/lab/count-01") return send(404);
        if (req.headers.authorization !== "Bearer " + token) return send(403);
        if (!ready) return send(503);
        if (req.method === "GET")
          return send(counts.size ? 200 : 404, counts.get("count-01"));
        let input = "";
        for await (const chunk of req) input += chunk;
        if (
          req.method !== "PUT" ||
          input !== JSON.stringify({ version: 1, walk: 1, revision })
        )
          return send(409);
        if (counts.has("count-01")) return send(200, counts.get("count-01"));
        const receipt = {
          version: 1,
          id: "count-01",
          walk: 1,
          revision,
          count: 1,
        };
        counts.set(receipt.id, receipt);
        await sleep(600);
        send(201, receipt);
      },
    ),
  );
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "https://127.0.0.1:" + server.address().port;
    const call = (method, grant = token) =>
      requestCount(base, ca, grant, method, queue);
    assert.throws(
      () =>
        requestCount(base, ca, token, "PUT", { ...queue, id: "other-team" }),
      /Outside/,
    );
    await assert.rejects(
      requestCount(base, undefined, token, "GET", queue),
      /self.signed/i,
    );
    assert.equal((await call("PUT")).status, 503);
    ready = true;
    const previous = token;
    token = randomUUID();
    assert.equal((await call("PUT", previous)).status, 403);
    assert.equal((await call("PUT")).status, 409);
    assert.equal(counts.size, 0);
    revision = 2;
    const start = performance.now();
    await sleep(20); // one scheduled outbox delivery after cutover
    await assert.rejects(call("PUT"), /Unknown outcome/);
    db.prepare("UPDATE outbox SET state='unknown' WHERE id=?").run(queue.id);
    const lostMs = performance.now() - start;
    const beforeRead = performance.now();
    const read = await call("GET");
    const readMs = performance.now() - beforeRead;
    assert.equal(read.status, 200);
    assert.deepEqual(read.record, {
      version: 1,
      id: "count-01",
      walk: 1,
      revision: 2,
      count: 1,
    });
    db.prepare(
      "UPDATE outbox SET state='confirmed' WHERE id=? AND state='unknown'",
    ).run(queue.id);
    const duplicate = await call("PUT");
    assert.deepEqual(duplicate.record, read.record);
    assert.equal(counts.size, 1);
    const port = server.address().port;
    await new Promise((resolve) => server.close(resolve));
    await assert.rejects(call("GET"), /ECONNREFUSED/);
    server.listen(port, "127.0.0.1");
    await once(server, "listening");
    assert.deepEqual((await call("GET")).record, read.record);
    return {
      lostMs,
      readMs,
      readBytes: read.bytes,
      replayBytes: duplicate.bytes,
      effects: counts.size,
    };
  } finally {
    db.close();
  }
}
