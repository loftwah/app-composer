import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { request } from "node:http";
import assert from "node:assert/strict";
import { Miniflare } from "miniflare";
import { build } from "esbuild";
import { WebSocket } from "ws";
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import { BytesValueSchema as Bytes } from "@bufbuild/protobuf/wkt";

const headers = { authorization: "Bearer sample-a", "x-tenant": "a" };
const rpc = { ...headers, "content-type": "application/grpc-web+proto" };
const payload = (seq, size) =>
  JSON.stringify({ seq, payload: "x".repeat(size) });
function frame(text) {
  const data = toBinary(Bytes, create(Bytes, { value: Buffer.from(text) }));
  const prefix = Buffer.alloc(5);
  prefix.writeUInt32BE(data.length, 1);
  return Buffer.concat([prefix, data]);
}
async function* unpack(response) {
  assert.equal(response.statusCode, 200);
  let buffer = Buffer.alloc(0);
  let ended = false;
  for await (const chunk of response) {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 5) {
      const length = buffer.readUInt32BE(1);
      assert.ok(!ended && length <= 66000);
      if (buffer.length < 5 + length) break;
      const data = buffer.subarray(5, 5 + length);
      if (buffer[0] === 128) {
        ended = true;
        yield Object.fromEntries(
          data
            .toString()
            .trim()
            .split("\r\n")
            .map((s) => s.split(/:\s*/)),
        );
      } else {
        assert.equal(buffer[0], 0);
        yield Buffer.from(fromBinary(Bytes, data).value).toString();
      }
      buffer = buffer.subarray(5 + length);
    }
  }
  assert.equal(buffer.length, 0);
  assert.ok(ended);
}
function open(base, method) {
  const req = request(new URL("/trial.Echo/" + method, base), {
    method: "POST",
    headers: rpc,
  });
  const response = once(req, "response");
  const frames = (async function* () {
    yield* unpack((await response)[0]);
  })();
  return { req, frames };
}
async function finish(frames, n) {
  const { value } = await frames.next();
  assert.equal(value["grpc-status"], "0");
  assert.equal(value["x-count"], String(n));
  assert.ok((await frames.next()).done);
}
async function controls(base) {
  for (const [auth, status] of [
    [{}, 401],
    [{ authorization: "Bearer retired" }, 401],
    [{ ...rpc, "x-tenant": "b" }, 403],
    [{ ...rpc, "x-tenant": "b", authorization: "Bearer sample-b" }, 200],
  ]) {
    const response = await fetch(new URL("/trial.Echo/Unary", base), {
      method: "POST",
      headers: auth,
      body: frame("check"),
    });
    assert.equal(response.status, status);
    await response.arrayBuffer();
  }
  const b = { ...rpc, "x-tenant": "b", authorization: "Bearer sample-b" };
  const revoke = await fetch(new URL("/retire", base), {
    method: "POST",
    headers: b,
  });
  assert.equal(revoke.status, 204);
  const denied = await fetch(new URL("/trial.Echo/Unary", base), {
    method: "POST",
    headers: b,
    body: frame("retired"),
  });
  assert.equal(denied.status, 401);
  for (const [method, count] of [
    ["Unary", 1],
    ["Repeat", 3],
  ]) {
    const { req, frames } = open(base, method);
    req.end(frame("check"));
    for (let i = 0; i < count; i++)
      assert.equal((await frames.next()).value, "check");
    await finish(frames, count);
  }
  const { req, frames } = open(base, "Chat");
  req.write(frame("first"));
  assert.equal((await frames.next()).value, "first");
  assert.ok(!req.writableEnded);
  req.end(frame("second"));
  assert.equal((await frames.next()).value, "second");
  await finish(frames, 2);
}
async function flow(base) {
  const { req, frames } = open(base, "Chat");
  req.write(frame("cancel"));
  assert.equal((await frames.next()).value, "cancel");
  const closed = once(req, "close");
  req.destroy();
  await closed;
  await frames.return();
  const slow = open(base, "Chat");
  let drains = 0;
  const send = async () => {
    for (let i = 0; i < 48; i++) {
      if (!slow.req.write(frame(payload(i, 65536)))) {
        drains++;
        await once(slow.req, "drain");
      }
    }
    slow.req.end();
  };
  await Promise.all([
    send(),
    (async () => {
      await sleep(50);
      for (let i = 0; i < 48; i++) {
        assert.equal((await slow.frames.next()).value, payload(i, 65536));
        await sleep(1);
      }
      await finish(slow.frames, 48);
    })(),
  ]);
  assert.ok(drains > 0);
  return drains;
}

async function client(base, protocol, size) {
  let chat, socket;
  if (protocol === "socket") {
    socket = new WebSocket(
      new URL("/socket", base).href.replace(/^http:/, "ws:"),
      { headers },
    );
    await once(socket, "open");
  } else if (protocol === "chat") chat = open(base, "Chat");
  const timings = [];
  for (let i = 0; i < 75; i++) {
    const text = payload(i, size);
    const start = performance.now();
    if (socket) {
      socket.send(text);
      assert.equal((await once(socket, "message"))[0].toString(), text);
    } else if (chat) {
      chat.req.write(frame(text));
      assert.equal((await chat.frames.next()).value, text);
    } else {
      const response = await fetch(new URL("/events", base), {
        method: "POST",
        headers,
        body: text,
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "text/event-stream");
      assert.equal(await response.text(), "data: " + text + "\n\n");
    }
    timings.push(performance.now() - start);
  }
  if (chat) {
    chat.req.end();
    await finish(chat.frames, 75);
  }
  if (socket) {
    socket.close();
    await once(socket, "close");
  }
  return timings;
}

async function matrix(base) {
  const results = [];
  for (const size of [128, 4096])
    for (const clients of [1, 10])
      for (let run = 1; run <= 5; run++) {
        const order = ["events", "socket", "chat"];
        order.push(...order.splice(0, run % 3));
        for (const protocol of order) {
          const start = performance.now();
          const times = (
            await Promise.all(
              Array.from({ length: clients }, () =>
                client(base, protocol, size),
              ),
            )
          )
            .flat()
            .sort((a, b) => a - b);
          const ms = performance.now() - start;
          const pct = (q) =>
            Number(times[Math.ceil(q * times.length) - 1].toFixed(4));
          results.push({
            size,
            clients,
            run,
            protocol,
            matched: times.length,
            p50: pct(0.5),
            p95: pct(0.95),
            p99: pct(0.99),
            messagesPerSecond: Math.round((1000 * times.length) / ms),
          });
        }
      }
  return results;
}

const worker = new Miniflare({
  host: "127.0.0.1",
  port: 0,
  workers: [
    {
      config: {
        name: "echo",
        compatibilityDate: "2026-11-01",
        manifest: {
          mainModule: "echo.mjs",
          modules: {
            "echo.mjs": {
              type: "esm",
              contents: (
                await build({
                  entryPoints: ["echo.mjs"],
                  write: false,
                  bundle: true,
                  format: "esm",
                })
              ).outputFiles[0].text,
            },
          },
        },
      },
    },
  ],
});
const timer = setTimeout(() => {
  throw new Error("Probe timed out");
}, 120000);
try {
  const base = await worker.ready;
  await controls(base);
  const drains = await flow(base);
  const results = await matrix(base);
  console.log(
    JSON.stringify(
      {
        utc: new Date().toISOString(),
        runtime: process.version,
        os: process.platform,
        arch: process.arch,
        scope: "local-workerd",
        drains,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  clearTimeout(timer);
  await worker.dispose();
}
