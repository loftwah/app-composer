import assert from "node:assert/strict";
import test from "node:test";
import worker, { check } from "./index.ts";
import { inspect, sample } from "./contract.ts";

const run = async (input) => {
  const response = await worker.fetch(
    new Request("https://example.com/check", {
      method: "POST",
      body: typeof input === "string" ? input : JSON.stringify(input),
    }),
  );
  return [response.status, await response.json()];
};
test("real comparison never guesses or echoes a provider message", async () => {
  const value = sample();
  assert.equal((await run(value))[1].code, "matched");
  value.receipts[0].app = "other";
  value.receipts[1].status = "unknown";
  value.receipts.pop();
  const [status, r] = await run(value);
  assert.equal(status, 200);
  assert.equal(r.synthetic, false);
  assert.equal(r.code, "review");
  assert.deepEqual(
    r.results.map((x) => x.code),
    ["app", "unknown", "missing"],
  );
  for (const bad of [
    null,
    "{",
    " ".repeat(8200),
    { ...value, version: 2 },
    { ...value, targets: ["bad name"] },
    { ...value, receipts: [null] },
    { ...value, source: "x" },
    { ...value, token: "private" },
  ]) {
    const [status, r] = await run(bad);
    assert.equal(status, 400);
    assert.equal(r.reads, 0);
    assert(!JSON.stringify(r).includes("private"));
  }
});
test("admission refuses duplicates, stale approval and denied scope before inspecting", async () => {
  const v = sample();
  for (const scenario of ["duplicate", "expired", "denied"]) {
    const c = inspect(v, new AbortController().signal, scenario);
    let calls = 0;
    c.read = async () => {
      calls++;
    };
    assert.equal((await check(v, c)).code, scenario);
    assert.equal(calls, 0);
  }
  for (const x of [
    { ...v, targets: ["home", "home", "guide", "api"] },
    { ...v, receipts: [...v.receipts, v.receipts[0]] },
  ])
    assert.equal((await run(x))[0], 409);
});
test("retry only a disconnected read, retain matched peers and compare a later receipt without replay", async () => {
  for (const scenario of [
    "source",
    "environment",
    "partial",
    "unknown",
    "rejected",
    "offline",
    "recover",
    "failed",
    "timeout",
  ]) {
    const res = await worker.fetch(
      new Request("https://example.com/check?scenario=" + scenario),
    );
    const report = await res.json();
    assert.equal(report.synthetic, true);
    assert(!JSON.stringify(report).includes("internal diagnosis"));
    assert.deepEqual(
      report.results.map((x) => x.code),
      [
        "matched",
        { partial: "missing", recover: "matched" }[scenario] ?? scenario,
        "matched",
      ],
    );
    assert.equal(
      report.reads,
      ["recover", "offline"].includes(scenario) ? 4 : 3,
    );
  }
  const v = sample();
  const receipt = v.receipts.pop();
  assert.equal((await run(v))[1].code, "review");
  v.receipts.push(receipt);
  assert.equal((await run(v))[1].code, "matched");
});
for (const cancel of [true, false])
  test(
    cancel
      ? "cancellation ends both reads before admitting the third"
      : "timeouts release both readers and permit the third",
    async () => {
      const v = sample(),
        stop = new AbortController(),
        c = inspect(v, stop.signal);
      let active = 0,
        peak = 0,
        closed = 0;
      c.read = (target, signal) => {
        if (target === "api") return Promise.resolve(v.receipts[2]);
        peak = Math.max(peak, ++active);
        return new Promise((resolve, reject) => {
          signal.addEventListener(
            "abort",
            () => {
              active--;
              closed++;
              reject(Error("private"));
            },
            { once: true },
          );
          if (active === 2 && cancel) queueMicrotask(() => stop.abort());
        });
      };
      const r = await check(v, c);
      assert.equal(r.code, cancel ? "cancelled" : "review");
      assert.equal(r.reads, cancel ? 2 : 3);
      assert.equal(active, 0);
      assert.equal(closed, 2);
      assert.equal(peak, 2);
      if (!cancel)
        assert.deepEqual(
          r.results.map((x) => x.code),
          ["timeout", "timeout", "matched"],
        );
    },
  );

test("reader exceptions do not masquerade as our deadline", async () => {
  const value = sample();
  const c = inspect(value, new AbortController().signal);
  c.read = async () => {
    throw new DOMException("private detail", "AbortError");
  };
  const r = await check(value, c);
  assert.deepEqual(
    r.results.map((row) => row.code),
    ["failed", "failed", "failed"],
  );
  assert(!JSON.stringify(r).includes("private"));
});
