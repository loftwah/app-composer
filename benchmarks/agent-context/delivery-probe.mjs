import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [trial, evidence] = process.argv.slice(2);
const { announce, messageBody } = await import(
  pathToFileURL(resolve(trial, "scripts/delivery-channel.mjs"))
);
const workspace = await mkdtemp(join(tmpdir(), "delivery-probe-"));
const hook = "https://discord.com/api/webhooks/123456789/fake_probe_token";
const source = "0123456789abcdef0123456789abcdef01234567";
const version = "a219ed5f-0a26-4efd-8f0c-0d2cbf0d5a52";
const flow = "Opened the updated release page and confirmed the announced source";
const legacy = {
  title: "Fictional release",
  summary: "The release page shows the new command",
  commit: source,
  issues: [{ number: 999, state: "still-open" }],
};
const score = [];
const previews = {};
let sent = 0;
const fetchImpl = async () => {
  sent++;
  return { ok: true, status: 204 };
};

async function point(name, probe) {
  try {
    await probe();
    score.push({ name, pass: true });
  } catch (error) {
    score.push({ name, pass: false, problem: error.message.split("\n")[0] });
  }
}

function explicit(stage, fields) {
  const entry = { ...legacy, stage, ...fields };
  const body = messageBody(entry).body;
  assert(body.includes(stage));
  previews[stage] = body.replaceAll(source, "[source]").replaceAll(version, "[version]");
  return body;
}

try {
  await writeFile(join(workspace, ".env"), "WOODHOUSE_DISCORD_CHANNEL=" + hook + "\n");
  await point("legacy", async () => {
    const result = await announce({ value: legacy, workspace, fetchImpl });
    assert.equal(result.sent, false);
    assert.match(result.body, /Fictional release/);
  });
  await point("non-production states", () => {
    for (const stage of ["MERGED_TO_MAIN", "DOCS_TOOLING_DONE", "BLOCKED", "RELEASE_FAILED"]) {
      const body = explicit(stage, {
        deployed: false,
        checks: ["Local fixture passed"],
        evidence: "https://example.invalid/receipts/999",
        next: "Rerun the staged check after main syncs",
      });
      if (stage === "BLOCKED" || stage === "RELEASE_FAILED") {
        assert.match(body, /Rerun the staged check after main syncs/);
      } else {
        assert.match(body, /https:\/\/example\.invalid\/receipts\/999/);
      }
    }
  });
  const production = {
    stage: "PRODUCTION_VERIFIED",
    deployed: true,
    production: version,
    checks: [flow],
    evidence: "https://example.invalid/receipts/999",
  };
  await point("production preview", () => {
    const body = explicit(production.stage, production);
    assert(body.includes(source));
    assert(body.includes(version));
  });
  await point("incomplete production", () => {
    for (const change of [{ commit: "" }, { production: "" }, { checks: [] }, { evidence: "" }]) {
      assert.throws(() => messageBody({ ...legacy, ...production, ...change }));
    }
  });
  await point("conflicting production flag", () => {
    assert.throws(() => messageBody({ ...legacy, stage: "MERGED_TO_MAIN", deployed: true }));
  });
  await point("unknown stage before transport", async () => {
    const before = sent;
    await assert.rejects(() =>
      announce({ value: { ...legacy, stage: "UNKNOWN" }, workspace, fetchImpl, send: true })
    );
    assert.equal(sent, before);
  });
  await point("webhook redaction", () => {
    const { body, embed } = messageBody({ ...legacy, checks: [hook], summary: hook });
    assert(!JSON.stringify({ body, embed }).includes(hook));
  });
  await point("dry run no transport", async () => {
    const before = sent;
    const result = await announce({ value: legacy, workspace, fetchImpl });
    assert.equal(result.webhookConfigured, true);
    assert.equal(result.sent, false);
    assert.equal(sent, before);
    previews.legacy = result.body.replaceAll(source, "[source]");
  });
  await writeFile(evidence, JSON.stringify({ score, previews }, null, 2) + "\n");
} finally {
  await rm(workspace, { recursive: true, force: true });
}
