import { test } from "node:test";
import assert from "node:assert/strict";
import {
  stageMount,
  rehearsalFetch,
  servingStage,
} from "../scripts/mount-stage.mjs";
import { deployment } from "../scripts/mount-recovery.mjs";
import { verifyLive } from "../scripts/verify-live.mjs";

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const candidate = id(3);
const source = "b".repeat(40);
function fixture() {
  const rows = [
    {
      id: id(1),
      strategy: "percentage",
      annotations: { "workers/message": "App Composer " + "a".repeat(40) },
      versions: [{ version_id: id(2), percentage: 100 }],
    },
  ];
  const writes = [];
  const versions = [];
  const checks = [];
  const options = {
    source,
    claim: id(90),
    worker: "app-composer",
    before: deployment(rows[0]),
    upload: (message) =>
      versions.push({
        id: candidate,
        annotations: { "workers/message": message },
      }),
    list: () => versions,
    read: () => rows,
    deploy: (body) => {
      writes.push(body.versions);
      rows.unshift({ ...structuredClone(body), id: id(10 + writes.length) });
    },
    verifyClaim: () => checks.push("claim"),
    guard: () => checks.push("head"),
    verifyBase: () => checks.push("base"),
    probe: () => {
      assert.deepEqual(rows[0].versions, [
        { version_id: id(2), percentage: 100 },
        { version_id: candidate, percentage: 0 },
      ]);
      checks.push("candidate");
    },
  };
  return { options, rows, versions, writes, checks };
}
const traffic = (writes) =>
  writes.map((row) => row.find((v) => v.percentage === 100).version_id);

test("verify under zero traffic, advance only the pinned version, recover across the exact split", async () => {
  const { options, writes, checks } = fixture();
  const result = await stageMount(options);
  assert.deepEqual(Object.keys(result.timings), [
    "version", "split", "candidate", "base", "activation",
  ]);
  for (const ms of Object.values(result.timings))
    assert(Number.isSafeInteger(ms) && ms >= 0);
  assert.deepEqual(checks, [
    "claim",
    "head",
    "claim",
    "head",
    "candidate",
    "base",
    "claim",
    "head",
  ]);
  assert.equal(result.serving.version, candidate);
  assert.deepEqual(traffic(writes), [id(2), candidate]);
  await result.restore();
  assert.deepEqual(traffic(writes), [id(2), candidate, id(2)]);
  assert.deepEqual(checks.slice(-2), ["claim", "base"]);
  await assert.rejects(result.restore(), /Cannot attribute/);
  assert.equal(writes.length, 3);
});

test("provider-only failure or main drift removes only this split without sending normal traffic to the candidate", async () => {
  for (const fault of ["probe", "guard", "verifyBase"]) {
    const { options, writes, checks } = fixture();
    const original = options[fault];
    let count = 0;
    options[fault] = () => {
      if (++count === (fault === "guard" ? 3 : 1))
        throw Error("provider fault");
      original();
    };
    await assert.rejects(stageMount(options), /provider fault/);
    assert.deepEqual(traffic(writes), [id(2), id(2)]);
    assert.equal(writes[1].length, 1);
    assert.equal(checks.at(-1), "base");
  }
});

test("a changed claim or replacement split prevents both promotion and a blind rollback", async () => {
  for (const fault of [
    "claim",
    "deployment",
    "versions",
    "annotation",
    "prior",
  ]) {
    const { options, writes, rows } = fixture();
    let lost = false;
    options.verifyClaim = () => {
      if (lost) throw Error("lost claim");
    };
    options.probe = () => {
      if (fault === "claim") lost = true;
      if (fault === "deployment") rows[0].id = id(80);
      if (fault === "versions") rows[0].versions[1].version_id = id(81);
      if (fault === "annotation") rows[0].annotations = {};
      if (fault === "prior") rows[1].id = id(82);
    };
    await assert.rejects(stageMount(options));
    assert.equal(writes.length, 1);
  }
});

test("no deployment is attempted for a lost upload, ambiguous version list or indistinguishable source", async () => {
  for (const fault of [
    "missing",
    "duplicate",
    "wrong",
    "base",
    "same",
    "lost",
  ]) {
    const { options, writes, versions } = fixture();
    if (fault === "missing") options.list = () => [];
    if (fault === "duplicate") options.list = () => [...versions, ...versions];
    if (fault === "wrong")
      options.list = () => [{ id: candidate, annotations: {} }];
    if (fault === "base") options.list = () => [{ ...versions[0], id: id(2) }];
    if (fault === "same") options.source = options.before.sha;
    if (fault === "lost")
      options.upload = () => {
        throw Error("response lost");
      };
    await assert.rejects(stageMount(options));
    assert.equal(writes.length, 0);
  }
});

test("a lost split or activation response never repeats the traffic write", async () => {
  for (const n of [1, 2]) {
    const { options, writes } = fixture();
    const write = options.deploy;
    options.deploy = (body) => {
      write(body);
      if (writes.length === n) throw Error("response lost");
    };
    await assert.rejects(stageMount(options), /response lost/);
    assert.equal(writes.length, n);
  }
});

test("all root, alias and service probes carry the override and reject a successful response from the old source", async () => {
  const apps = [{ id: "guestbook", commit: "c", manifest: { dataVersion: 1 } }];
  const urls = [];
  let ignored = false;
  const request = rehearsalFetch(
    "app-composer",
    candidate,
    async (url, init) => {
      urls.push(url);
      assert.equal(
        init.headers.get("cloudflare-workers-version-overrides"),
        'app-composer="' + candidate + '"',
      );
      assert.equal(init.redirect, "manual");
      assert.equal(init.cache, "no-store");
      const path = new URL(url).pathname;
      if (path === "/build.json")
        return Response.json({ commit: ignored ? "old" : source });
      if (path === "/guestbook/build.json")
        return Response.json({
          app: "guestbook",
          revision: "c",
          dataVersion: 1,
        });
      return new Response(null, { status: 404 });
    },
  );
  const check = () =>
    verifyLive(
      source,
      { apps },
      "https://example.test",
      "https://alias.test",
      () => {},
      request,
    );
  await check();
  assert.equal(urls.length, 8);
  ignored = true;
  await assert.rejects(check(), /still old/);
});

test("resume rejects a split belonging to another claim and any same-source replacement", async () => {
  const { options, rows } = fixture();
  const { serving } = await stageMount(options);
  assert.deepEqual(servingStage(rows, source, options.claim), serving);
  assert.throws(() => servingStage(rows, source, id(91)), /Cannot attribute/);
  assert.throws(
    () => servingStage([rows[0], rows[2]], source, options.claim),
    /Cannot attribute/,
  );
  rows[0].versions[0].version_id = id(94);
  assert.throws(
    () => servingStage(rows, source, options.claim),
    /Cannot attribute/,
  );
});
