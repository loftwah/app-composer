import { localProposal } from "../src/lib/watch-ci-return.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { openWatch } from "../scripts/watch-ci-local.mjs";
import {
  academy,
  counterexample,
  marker,
  verifyAnswer,
} from "../scripts/watch-ci-review.mjs";
import { replay } from "../scripts/watch-ci-academy.mjs";
import fixture from "../benchmarks/watch-ci/academy.json" with { type: "json" };
function dir(t) {
  const HOME = mkdtempSync(join(tmpdir(), "watch-agent-"));
  t.after(() => rmSync(HOME, { recursive: true, force: true }));
  const path = join(HOME, ".composer", "watch-ci");
  mkdirSync(path, { recursive: true });
  return { HOME, file: join(path, "local.sqlite") };
}
const target = { ...academy, workspace: "local" };
const failure = {
  ...academy,
  ...fixture.brief,
  status: "fail",
  head: fixture.brief.sha,
};
const proposal = {
  hypothesis: "Fern event A could hide the matching event from Moss.",
  verify: "Reverse the arrival order and check both workspace counts.",
};
const valid = {
  ...proposal,
  fernObserved: 2,
  mossObserved: 0,
  mossExpected: 1,
  fernIfMossFirst: 1,
  mossIfMossFirst: 1,
  inputTokens: 123,
  outputTokens: 41,
};
test("the model cannot substitute a plausible-sounding answer for the actual replay", () => {
  assert.deepEqual(counterexample(), {
    original: { Fern: 2, Moss: 0 },
    reversed: { Fern: 1, Moss: 1 },
    scoped: { Fern: 2, Moss: 1 },
    scopedReversed: { Fern: 2, Moss: 1 },
    fresh: { Fern: 3, Moss: 1 },
  });
  assert.equal(verifyAnswer(valid).state, "proposed");
  for (const patch of [
    { fernIfMossFirst: 2 },
    { mossExpected: 3 },
    { hypothesis: "Fern event A is in a stale cache for Moss." },
  ]) {
    assert.equal(verifyAnswer({ ...valid, ...patch }).state, "rejected");
  }
});
test("green, repeated, interrupted and recovered polls remain quiet across process restarts", async (t) => {
  const { file } = dir(t);
  let count = 0,
    job = failure;
  const poll = async () => {
    const watch = openWatch(file, target, {
      reader: () => job,
      excerpt: () => marker,
      investigator: async () => {
        count++;
        throw Error("lost acknowledgement");
      },
    });
    try {
      return await watch.command("run");
    } finally {
      watch.close();
    }
  };
  assert.equal((await poll()).findings[0].state, "unconfirmed");
  assert.equal((await poll()).poll.modelCalls, 0);
  job = fixture.recovery;
  assert.equal((await poll()).poll.result, "recovered");
  assert.equal((await poll()).poll.result, "healthy");
  assert.equal(count, 1);
});
test("no inference after enabling a model on an existing case or an unrelated repository", async (t) => {
  const { file } = dir(t);
  let calls = 0;
  for (const [repository, enabled] of [
    [target.repository, false],
    [target.repository, true],
    ["elsewhere/example", true],
  ]) {
    const watch = openWatch(
      file,
      { ...target, repository },
      {
        reader: () => ({ ...failure, repository }),
        excerpt: () => marker,
        investigator: enabled
          ? async () => {
              calls++;
              return valid;
            }
          : undefined,
      },
    );
    await watch.command("run");
    watch.close();
  }
  assert.equal(calls, 0);
});
test("real stdio MCP session returns one private proposal for the exact live job, owner can decline", async (t) => {
  const { HOME, file } = dir(t);
  const watch = openWatch(file, target, {
    reader: () => failure,
    excerpt: () => marker,
  });
  await watch.command("run");
  const client = new Client({ name: "fictional-agent", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        "scripts/watch-ci.mjs",
        "mcp",
        ...Object.values(academy),
        "--receive-review",
      ],
      env: { HOME },
    }),
  );
  const call = async (name, args) =>
    JSON.parse(
      (await client.callTool({ name, arguments: args })).content[0].text,
    );
  try {
    const brief = await call("watch_ci", { action: "investigate" });
    const input = {
      caseKey: brief.caseKey,
      jobId: brief.observation.jobId,
      proposal,
    };
    const send = (v = {}) => call("watch_ci_return", { ...input, ...v });
    assert.equal((await send({ jobId: 7 })).accepted, false);
    assert.equal((await send({ caseKey: "changed" })).accepted, false);
    assert.equal((await send()).accepted, true);
    assert.deepEqual(await send(), { accepted: true, duplicate: true });
    assert.equal(
      (
        await send({
          proposal: { ...proposal, verify: "A different verification" },
        })
      ).accepted,
      false,
    );
    assert.equal(
      (await watch.command("investigate")).finding.verify,
      proposal.verify,
    );
    const current = await watch.command("investigate");
    assert.equal(
      localProposal(current, failure, current.request).verify,
      proposal.verify,
    );
    assert.throws(() =>
      localProposal(current, { ...failure, attempt: 2 }, current.request),
    );
    assert.throws(() =>
      localProposal(
        { ...current, target: { ...target, workspace: "academy-history" } },
        failure,
        current.request,
      ),
    );
    assert.equal(
      (await watch.command("decline", Date.now(), { jobId: 7 })).declined,
      false,
    );
    assert.equal(
      (await watch.command("decline", Date.now(), { jobId: input.jobId }))
        .declined,
      true,
    );
    const declined = await watch.command("investigate");
    assert.throws(() => localProposal(declined, failure, current.request));

    assert.equal((await send()).accepted, false);
    await watch.command("pause");
    assert.equal((await send()).accepted, false);
  } finally {
    await client.close();
    watch.close();
  }
});
test("the separate history reader rejects a superseded attempt before any log access", async (t) => {
  const { file } = dir(t);
  let calls = 0;
  const transport = async () =>
    Response.json(
      ++calls === 1
        ? {
            full_name: academy.repository,
            private: false,
            fork: false,
            visibility: "public",
          }
        : { run_attempt: 2 },
    );
  await assert.rejects(replay(file, { transport }), /changed/);
  assert.equal(calls, 2);
});
