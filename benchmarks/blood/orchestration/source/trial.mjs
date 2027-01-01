import { warm } from "./runner.ts";
import { setup } from "./rpc.mjs";
import { run, dispatch } from "./runner.ts";
import { job } from "./src/backend/methods.ts";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";

const [mode, prefix] = process.argv.slice(2);
if (
  !["precheck", "ui", "matrix"].includes(mode) ||
  !prefix?.match(/^[a-z0-9]{1,10}$/)
)
  throw Error("Use precheck, ui or matrix and a unique run prefix");
const started = new Date();
const client = await setup();
const receipts = [];
let stream, connectMs;
async function submit(input) {
  return JSON.parse(
    await client.call(
      "return await env.APP.analyse(" + JSON.stringify(job.parse(input)) + ")",
    ),
  );
}
try {
  const discovery = JSON.parse(
    await client.call("return await forage.list({})"),
  );
  const paths = discovery.results.map((x) => x.path);
  assert(paths.includes("APP.analyse"));
  assert(!paths.includes("APP.dispatch"));
  const scenarios =
    mode === "precheck"
      ? ["denied"]
      : mode === "ui"
        ? ["analyse"]
        : [
            "analyse",
            "missing",
            "timeout",
            "cancel",
            "denied",
            "analyse",
            "analyse",
          ];
  const plan = scenarios.flatMap((scenario, k) =>
    (k % 2 ? ["effect", "direct"] : ["direct", "effect"]).map((route) => ({
      id: prefix + "-" + route + "-" + k,
      route,
      scenario,
    })),
  );
  const allowed = new Set(
    plan
      .filter((input) => input.scenario !== "denied")
      .map((input) => input.id),
  );
  if (process.env.REUSE === "1" && mode === "matrix") {
    const started = performance.now();
    stream = await warm();
    connectMs = performance.now() - started;
  }
  for (const input of plan) {
    const begin = performance.now();
    const first = await submit(input);
    assert.equal(first.state, "queued");
    const row = await run(input, allowed);
    const repeated = await submit(input);
    assert.deepEqual(repeated, row.outcome);
    const endToEndMs = performance.now() - begin;
    await assert.rejects(dispatch(input.id), /Claim refused/);
    receipts.push({
      input,
      ...row,
      endToEndMs,
      duplicate: "same receipt, second claim refused",
    });
    writeFileSync(
      mode + "-" + prefix + ".json",
      JSON.stringify({ mode, started, connectMs, receipts }, null, 2) + "\n",
    );
    console.log(input.id, row.outcome.state, endToEndMs);
    assert.equal(
      row.outcome.state,
      { analyse: "complete", cancel: "cancelled" }[input.scenario] ??
        input.scenario,
    );
  }
} finally {
  await client.close();
  await stream?.close();
}
