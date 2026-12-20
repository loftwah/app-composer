import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

function drill(t) {
  const root = mkdtempSync(join(tmpdir(), "composer-catalogue-"));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  const state = join(root, "state.json");
  const snapshot = join(root, "retained.json");
  const summary = join(root, "summary.json");
  const run = (args, expected = 0) => {
    const processResult = spawnSync(process.execPath, [
      "--import", "data:text/javascript,globalThis.fetch%3D()%3D%3Eprocess.exit(99)", "scripts/models-intelligence.mjs", "--state", state, "--snapshot", snapshot, ...args,
    ], {encoding:"utf8", cwd:new URL("../",import.meta.url),timeout:8000});
    assert.equal(processResult.status, expected, processResult.stderr);
    assert(!processResult.stdout.includes(root));
    return expected ? processResult.stderr : JSON.parse(processResult.stdout);
  };
  const check = (fixture, minute, ...flags) => run([
    "--fixture", "tests/fixtures/models-dev/catalogue-" + fixture + ".json",
    "--publish", summary, "--now", "2026-12-01T04:" + minute + ":00Z", ...flags,
  ]);
  const bytes = () => [state,snapshot,summary].map(path => readFileSync(path,"utf8"));
  return { state, snapshot, summary, run, check, bytes };
}

test("operator drill retains one incident during a format change, then recovers without changing the catalogue", t => {
  const {check, run, bytes} = drill(t);
  const good = check("v1","00");
  assert.equal(good.freshness.ageHours,0);
  const initial = bytes();
  const failed = check("schema-changed","01");
  assert.equal(failed.operator.lastAttempt.status,200);
  assert(failed.operator.lastAttempt.bytes>0);
  const waiting = check("partial","02");
  assert.equal(waiting.outcome,"deferred");
  assert.equal(waiting.freshness.state,"degraded");
  assert.equal(waiting.operator.lastAttempt.attempts,0);
  const repeated = check("partial","17");
  assert.equal(repeated.openIncidents,1);
  assert.equal(repeated.operator.incident.occurrences,2);
  assert.equal(repeated.operator.incident.fingerprint,failed.operator.incident.fingerprint);
  assert.equal(repeated.backoffUntil,"2026-12-01T04:47:00.000Z");
  const retained = bytes();
  assert.equal(retained[1],initial[1]);
  const review = run(["--review","--now","2026-12-01T04:18:00Z"]);
  assert.deepEqual(bytes(),retained);
  assert.equal(review.operator.mode,"fixture");
  assert.equal(review.operator.affectedUsers,null);
  assert.equal(review.freshness.ageHours,0.3);
  assert.equal(review.freshness.state,"degraded");
  assert.deepEqual(review.selected,JSON.parse(initial[2]).selected);
  const recovery = check("v1","48");
  assert.equal(recovery.outcome,"unchanged");
  assert.equal(recovery.operator.incident.state,"recovered");
  assert.equal(recovery.openIncidents,0);
  assert.equal(recovery.changedAt,good.changedAt);
  assert.equal(bytes()[1],initial[1]);
  for (const report of [good,failed,waiting,repeated,review,recovery]) {
    assert.equal(report.modelCalls,0);
    assert.equal(report.issuesWritten,0);
    assert.equal(report.operator.recipeChanged,false);
  }
  t.diagnostic(JSON.stringify({source:"local fixtures", signature:review.operator.incident.signature,
    occurrences:review.operator.incident.occurrences, deferredReads:waiting.operator.lastAttempt.attempts,
    resolved:recovery.operator.incident.state, modelCalls:0, issuesWritten:0}));
});

test("operator drill refuses unpaired stores, mixing fixture and live checks, and incomplete options", t => {
  const { check, run, bytes, snapshot, summary } = drill(t);
  check("v1","00");
  const before = bytes();
  assert.match(run(["--fixture"],1),/fixture/);
  assert.match(run(["--publish",summary],1),/separate stores/);
  assert.match(run(["--reset","--fixture","tests/fixtures/models-dev/catalogue-partial.json","--publish",summary],1),/left intact/);
  assert.deepEqual(bytes(),before);
  const changed = JSON.parse(before[1]);
  changed.providers.openai.name = "Different catalogue with same counts";
  writeFileSync(snapshot,JSON.stringify(changed));
  const mismatch = bytes();
  assert.match(run(["--review"],1),/do not match/);
  assert.deepEqual(bytes(),mismatch);
});

test("a routine check skips fresh data, rechecks when due and scopes repair to the affected routes", t => {
  const {check, run, bytes} = drill(t);
  check("v1","00");
  const before = bytes();
  const early = check("material","01","--if-due");
  assert.equal(early.outcome,"not-due");
  assert.equal(early.attempts,0);
  assert.deepEqual(bytes(),before);
  const change = check("material","02","--if-due","--now","2026-12-03T04:00:00Z");
  assert.equal(change.outcome,"changed");
  assert.equal(change.operator.lastMaterialChange.byProvider.openai,2);
  assert.equal(change.operator.lastMaterialChange.byProvider.deepseek,0);
  assert.equal(change.operator.lastMaterialChange.samples.length,2);
  assert.deepEqual(run(["--review","--providers","deepseek"]).operator.lastMaterialChange.samples,[]);
  const outage = check("partial","03","--now","2026-12-03T04:03:00Z");
  assert.equal(outage.openIncidents,1);
  const retry = check("material","04","--if-due","--now","2026-12-03T04:18:00Z");
  assert.equal(retry.operator.incident.state,"recovered");
  assert.deepEqual(retry.operator.lastMaterialChange,change.operator.lastMaterialChange);
});
