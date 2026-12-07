import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { refresh } from "../scripts/evaluate-composer-priorities.mjs";
import { digest, issueNumbers, rubricVersion } from "../scripts/composer-priority-rubric.mjs";

const clock = () => "2026-12-02T09:00:00.000Z";
const committed = new URL(
  "../src/data/composer-priority-evaluation.json",
  import.meta.url,
);
const wrangler = await readFile(
  new URL("../wrangler.jsonc", import.meta.url),
  "utf8",
);
const env = {
  CLOUDFLARE_ACCOUNT_ID: wrangler.match(/"account_id":\s*"([0-9a-f]{32})"/)[1],
  CLOUDFLARE_API_EMAIL: "not-an-owner@example.invalid",
  CLOUDFLARE_API_KEY: "fake-workers-key",
  COMPOSER_DECISIONS_MCP_TOKEN: "fake-scoped-owner-token",
  COMPOSER_PRIORITY_ACCESS_SESSION: "synthetic.signed.form",
};
const observed = "2026-11-30T00:00:06.339Z";
const windows = [
  {
    hours: 24,
    observedAt: observed,
    likes: 91,
    replies: 8,
    reposts: 4,
    quotes: 3,
    status: "Collected",
  },
  {
    hours: 72,
    observedAt: null,
    likes: null,
    replies: null,
    reposts: null,
    quotes: null,
    status: "Scheduled",
  },
  {
    hours: 168,
    observedAt: null,
    likes: null,
    replies: null,
    reposts: null,
    quotes: null,
    status: "Scheduled",
  },
];
const asRpc = (id, result) => Response.json({ jsonrpc: "2.0", id, result });

async function setup(
  t,
  {
    drift = false,
    experimentDrift = false,
    mismatch = false,
    publicMismatch = false,
    publicOnly = false,
    missingTool = false,
    missedWindows = false,
    refusal = 0,
    neurons = 40,
    closed = false,
    storedRubricVersion = rubricVersion,
    duringRun,
  } = {},
) {
  const directory = await mkdtemp(
    join(tmpdir(), "composer-priority-refresh-test-"),
  );
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "receipt.json");
  const old = JSON.parse(await readFile(committed, "utf8"));
  old.rubricVersion = storedRubricVersion;
  const issues = issueNumbers.map((number) => {
    const issue = {
      number,
      title: `[P1] Fixture ${number}`,
      body: "Synthetic public issue description.",
      state: "open",
      labels: [],
      html_url: `https://github.com/loftwah/app-composer/issues/${number}`,
      updated_at: clock(),
    };
    old.assessments.find(({ id }) => id === `issue-${number}`).sourceHash =
      digest([issue.title, issue.body, issue.state, []]);
    return issue;
  });
  const observationHash = digest([[24, observed, 91, 8, 4, 3]]);
  old.experiment.observationHash = experimentDrift
    ? "a".repeat(64)
    : observationHash;
  old.evaluatedAt = clock();
  old.experiment.upcomingWindowHours = 72;
  const original = JSON.stringify(old);
  await writeFile(path, original);
  if (drift) issues[0].body += " A changed premise.";
  if (closed) issues[0].state = "closed";

  const calls = [];
  const fetcher = async (input, options) => {
    const url = new URL(input);
    assert.equal(options.redirect, "manual");
    if (url.host === "api.github.com") {
      assert.ok(!options.headers.Authorization);
      calls.push("github");
      return Response.json(
        issues.find(
          ({ number }) => number === Number(url.pathname.split("/").at(-1)),
        ),
      );
    }
    if (url.host === "composer.loftwah.com") {
      const { id, method, params } = JSON.parse(options.body);
      assert.equal(
        options.headers.Authorization,
        "Bearer " + env.COMPOSER_DECISIONS_MCP_TOKEN,
      );
      assert.equal(
        options.headers.Cookie,
        "CF_Authorization=" + env.COMPOSER_PRIORITY_ACCESS_SESSION,
      );
      calls.push(method);
      if (method === "initialize")
        return asRpc(id, { protocolVersion: "2025-11-25" });
      if (method === "notifications/initialized")
        return new Response(null, { status: 202 });
      if (method === "tools/list")
        return asRpc(id, {
          tools: missingTool
            ? []
            : [{ name: "composer-decisions__priorities" }],
        });
      assert.equal(params.name, "composer-decisions__priorities");
      return asRpc(id, {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              project: "App Composer",
              owner: { privateResponse: "fixture owner note" },
              experiment: {
                cid: mismatch ? "wrong-cid" : old.experiment.cid,
                approvalRevision: old.experiment.approvalRevision,
                url: old.experiment.sourceUrl,
                publishedAt: clock(),
                windows: missedWindows
                  ? windows.map((row) =>
                      row.observedAt
                        ? row
                        : { ...row, status: "Window missed" },
                    )
                  : windows,
                calendarUrl: "fixture workspace link",
              },
            }),
          },
        ],
      });
    }
    if (url.host === "public.api.bsky.app") {
      assert.equal(url.searchParams.get("uris"), old.experiment.atUri);
      assert.ok(!options.headers);
      calls.push("appview");
      return Response.json({
        posts: [
          {
            uri: old.experiment.atUri,
            cid: publicMismatch ? "another-revision" : old.experiment.cid,
            indexedAt: clock(),
            likeCount: 999,
            record: { text: "public fixture body" },
          },
        ],
      });
    }
    assert.equal(url.host, "api.cloudflare.com");
    assert.equal(options.headers["X-Auth-Key"], env.CLOUDFLARE_API_KEY);
    const payload = JSON.parse(options.body);
    if (url.pathname.endsWith("graphql")) {
      calls.push("allocation");
      return Response.json({
        data: {
          viewer: {
            accounts: [
              {
                aiInferenceAdaptiveGroups: neurons === null ? [] : [
                  { count: 1, sum: { totalNeurons: neurons } },
                ],
              },
            ],
          },
        },
      });
    }
    assert.ok(url.pathname.endsWith("/ai/run/@cf/cloudflare/clef-flash"));
    calls.push("model");
    const occurrence = calls.filter((call) => call === "model").length;
    if (refusal === occurrence)
      return new Response("synthetic refusal", { status: 503 });
    await duringRun?.({ path, occurrence });
    assert.equal(Object.keys(payload.questions).length, publicOnly ? 56 : 63);
    assert.ok(!payload.state.includes(observed));
    assert.ok(!payload.state.includes("fixture owner note"));
    assert.ok(!payload.state.includes("fixture workspace link"));
    assert.ok(!payload.state.includes("91"));
    const state = JSON.parse(payload.state);
    assert.equal(
      state.candidates[0].id,
      occurrence === 1 ? `issue-${issueNumbers[0]}` :
        publicOnly ? `issue-${issueNumbers.at(-1)}` : "experiment-bluesky-film",
    );
    const answers = Object.fromEntries(
      Object.entries(payload.questions).map(([id, question]) => [
        id,
        question.type === "score"
          ? { type: "score", score: 2 }
          : {
              type: "choice",
              choice: occurrence === 1 ? "actionable" : "preparation",
              confidence: 0.24,
            },
      ]),
    );
    return Response.json({
      success: true,
      result: { answers, usage: { input_tokens: 1234, output_tokens: 0 } },
    });
  };
  return { path, directory, original, old, calls, fetcher, clock, env };
}

test("the current-rubric public cohort produces a separate receipt without opening the private experiment", async (t) => {
  const fixture = await setup(t, { publicOnly: true });
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_EMAIL, CLOUDFLARE_API_KEY } = env;
  const publicEnv = { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_EMAIL, CLOUDFLARE_API_KEY };
  const receipt = await refresh(["--run-public-free"], { ...fixture, env: publicEnv });
  assert.equal(receipt.schema, "composer-public-clef-issue-trial-v1");
  assert.equal(receipt.rubricVersion, rubricVersion);
  assert.equal(receipt.assessments.length, 8);
  assert.equal(receipt.comparison.pairwiseAgreement.compared, 28);
  assert.equal(receipt.comparison.ownerHeldOutCount, 0);
  assert.ok(!Object.hasOwn(receipt, "experiment"));
  assert.equal(receipt.billedUsd, null);
  assert.deepEqual(fixture.calls.filter(call => ["allocation", "model"].includes(call)),
    ["allocation", "model", "allocation", "model"]);
  assert.equal(await readFile(fixture.path, "utf8"), fixture.original);
  assert.deepEqual(await readdir(fixture.directory), ["receipt.json"]);

  const unusedDay = await setup(t, { publicOnly: true, neurons: null });
  await refresh(["--run-public-free"], { ...unusedDay, env: publicEnv });
  assert.equal(unusedDay.calls.filter(call => call === "model").length, 2);

  const blocked = await setup(t, { publicOnly: true, neurons: 9_100 });
  await assert.rejects(refresh(["--run-public-free"], { ...blocked, env: publicEnv }), /free allocation/);
  assert.ok(!blocked.calls.includes("model"));
});

test("describe is offline and public dry-run reports exact issue drift without provider calls", async (t) => {
  const fixture = await setup(t, { drift: true });
  assert.match(
    await refresh(["--describe"], { fetcher: assert.fail }),
    /--run-free/,
  );
  const report = await refresh(["--dry-run"], { ...fixture, env: {} });
  assert.equal(report.sources[0].status, "changed");
  assert.equal(report.sources.at(-1).status, "unknown");
  assert.deepEqual(fixture.calls, Array(8).fill("github"));
  assert.equal(await readFile(fixture.path, "utf8"), fixture.original);
});

test("public publication check verifies the pinned post without reading owner observations", async (t) => {
  const fixture = await setup(t);
  const options = ["--dry-run", "--check-publication"];
  const report = await refresh(options, { ...fixture, env: {} });
  assert.deepEqual(report.publication, {
    status: "confirmed",
    sourceUrl: fixture.old.experiment.sourceUrl,
    cid: fixture.old.experiment.cid,
    indexedAt: clock(),
  });
  assert.equal(report.status, "incomplete");
  assert.equal(report.sources.at(-1).status, "unknown");
  assert.deepEqual(fixture.calls.sort(), ["appview", ...Array(8).fill("github")]);
  assert.equal(await readFile(fixture.path, "utf8"), fixture.original);

  const mismatch = await setup(t, { publicMismatch: true });
  const rejected = await refresh(options, { ...mismatch, env: {} });
  assert.equal(rejected.publication.status, "unconfirmed");
  assert.match(rejected.publication.reason, /did not confirm the saved publication revision/);
  assert.equal(rejected.sources.at(-1).status, "unknown");
  assert.equal(await readFile(mismatch.path, "utf8"), mismatch.original);
});

test("a future-dated assessment cannot spend a repeat request", async (t) => {
  const fixture = await setup(t);
  fixture.old.evaluatedAt = new Date(Date.parse(clock()) + 86400000).toISOString();
  const saved = JSON.stringify(fixture.old);
  await writeFile(fixture.path, saved);
  const dryRun = await refresh(["--dry-run", "--check-experiment"], fixture);
  assert.equal(dryRun.status, "incomplete");
  assert.equal(dryRun.evaluation.ageStatus, "invalid-date");
  await assert.rejects(refresh(["--run-free"], fixture), /evaluation date/);
  assert.ok(!fixture.calls.includes("allocation"));
  assert.ok(!fixture.calls.includes("model"));
  assert.equal(await readFile(fixture.path, "utf8"), saved);
});

test("ranking verification replays the historical comparisons without sources or credentials", async () => {
  const report = await refresh(["--verify-receipt"], { fetcher: assert.fail, env: {} });
  assert.equal(report.status, "verified");
  assert.equal(report.candidates, 9);
  assert.deepEqual(report.usage, {
    requests: 2, inputTokens: 24992, outputTokens: 0, estimatedUsd: 0.0009497, latencyMs: 1774,
  });
  assert.deepEqual(report.comparison, {
    pairwiseAgreement: { matched: 21, compared: 36 },
    top3Agreement: 2,
    reorderedPairwiseAgreement: { matched: 26, compared: 36 },
    reorderedTop3Agreement: 1,
  });
  assert.deepEqual(report.reversedAgainstBaseline, {
    pairwiseAgreement: { matched: 23, compared: 36 },
    top3Agreement: 1,
  });
});

test("refresh refuses invalid rubric versions or inconsistent rankings before calling a source", async (t) => {
  const fixture = await setup(t);
  const scenarios = [
    ["rubric version", (receipt) => { delete receipt.rubricVersion; }],
    ["rubric version", (receipt) => { receipt.rubricVersion = { privateNote: "invalid" }; }],
    ["rubric version", (receipt) => { receipt.rubricVersion = "r".repeat(129); }],
    ["cohort", (receipt) => { receipt.comparison.clef[1] = receipt.comparison.clef[0]; }],
    ["original", (receipt) => {
      [receipt.runs[0].rank[0], receipt.runs[0].rank[1]] = [receipt.runs[0].rank[1], receipt.runs[0].rank[0]];
    }],
    ["assessment ranks", (receipt) => { receipt.assessments[0].clefRank = 2; }],
    ["assessment ranks", (receipt) => { receipt.assessments[0].clefRank = "1"; }],
    ["agreement", (receipt) => { receipt.comparison.reorderedPairwiseAgreement.matched += 1; }],
    ["usage", (receipt) => { receipt.usage.inputTokens -= 1; }],
    ["usage", (receipt) => { receipt.usage.latencyMs = 0; }],
    ["usage", (receipt) => { receipt.usage.estimatedUsd = 0; }],
    ["run measurement", (receipt) => { receipt.runs[1].latencyMs = -1; }],
    ["run measurement", (receipt) => { receipt.runs[1].inputHash = receipt.runs[0].inputHash; }],
  ];
  for (const [reason, corrupt] of scenarios) {
    const receipt = structuredClone(fixture.old);
    corrupt(receipt);
    const text = JSON.stringify(receipt);
    await writeFile(fixture.path, text);
    await assert.rejects(refresh(["--dry-run"], fixture), new RegExp(reason));
    await assert.rejects(refresh(["--verify-receipt"], fixture), new RegExp(reason));
    assert.deepEqual(fixture.calls, []);
    assert.equal(await readFile(fixture.path, "utf8"), text);
  }
});

test("an unchanged exact cohort skips Workers AI even when explicitly requested", async (t) => {
  const fixture = await setup(t);
  const report = await refresh(["--run-free"], fixture);
  assert.equal(report.status, "unchanged");
  assert.equal(report.sources.at(-1).status, "unchanged");
  assert.deepEqual(fixture.calls.slice(-5), [
    "initialize",
    "notifications/initialized",
    "tools/list",
    "tools/call",
    "appview",
  ]);
  assert.equal(await readFile(fixture.path, "utf8"), fixture.original);
});

test("an older rubric needs replay even when all nine sources still match", async (t) => {
  const fixture = await setup(t, { storedRubricVersion: "previous-rubric" });
  const publicCheck = await refresh(["--dry-run"], { ...fixture, env: {} });
  assert.equal(publicCheck.status, "incomplete");
  assert.equal(publicCheck.rubricChanged, true);
  assert.equal(publicCheck.evaluation.existingRubricVersion, "previous-rubric");
  assert.equal(publicCheck.evaluation.rubricVersion, rubricVersion);
  await assert.rejects(refresh(["--run-free"], { ...fixture, env: {} }), /cohort is incomplete/);

  const scoped = await refresh(["--dry-run", "--check-experiment"], fixture);
  assert.equal(scoped.expired, false);
  assert(scoped.sources.every(({ status }) => status === "unchanged"));
  assert.equal(scoped.status, "refresh-available");
  assert.ok(!fixture.calls.includes("model"));
  assert.equal(await readFile(fixture.path, "utf8"), fixture.original);

  const rerun = await refresh(["--run-free"], fixture);
  assert.equal(rerun.status, "refreshed");
  assert.deepEqual(fixture.calls.slice(-4), ["allocation", "model", "allocation", "model"]);
  assert.equal(JSON.parse(await readFile(fixture.path, "utf8")).rubricVersion, rubricVersion);
});

test("two vetted response orders update the pinned JSON only after an exact evidence change", async (t) => {
  const fixture = await setup(t, { experimentDrift: true });
  const report = await refresh(["--run-free"], fixture);
  assert.equal(report.status, "refreshed");
  assert.deepEqual(fixture.calls.slice(-4), [
    "allocation",
    "model",
    "allocation",
    "model",
  ]);
  const text = await readFile(fixture.path, "utf8");
  const receipt = JSON.parse(text);
  assert.equal(receipt.schema, fixture.old.schema);
  assert.equal(receipt.assessments.length, 9);
  assert.equal(receipt.usage.inputTokens, 2468);
  assert.notEqual(receipt.runs[0].inputHash, receipt.runs[1].inputHash);
  for (const run of receipt.runs) {
    assert.deepEqual(run.assessments.map(({ id }) => id), run.rank);
  }
  assert.equal(receipt.runs[0].assessments[0].evidenceStatus, "actionable");
  assert.equal(receipt.runs[1].assessments[0].evidenceStatus, "preparation");
  assert.equal(receipt.assessments[0].evidenceStatus, "actionable");
  assert.equal((await refresh(["--verify-receipt"], { ...fixture, fetcher: assert.fail })).status, "verified");
  assert.equal(
    receipt.experiment.observationHash,
    digest([[24, observed, 91, 8, 4, 3]]),
  );
  assert.equal(receipt.experiment.upcomingWindowHours, 72);
  assert.ok(!text.includes(observed));
  assert.ok(!text.includes("fixture workspace link"));
  assert.deepEqual(await readdir(fixture.directory), ["receipt.json"]);
});

test("partial data, a closed issue, insufficient entitlement and a failed second batch preserve the receipt", async (t) => {
  for (const scenario of [
    {
      options: { drift: true, mismatch: true },
      error: /cohort is incomplete/,
      modelCalls: 0,
    },
    { options: { closed: true }, error: /cohort is incomplete/, modelCalls: 0 },
    {
      options: { drift: true, neurons: 9050 },
      error: /remaining free allocation/,
      modelCalls: 0,
    },
    { options: { drift: true, refusal: 2 }, error: /HTTP 503/, modelCalls: 2 },
  ]) {
    const fixture = await setup(t, scenario.options);
    await assert.rejects(refresh(["--run-free"], fixture), scenario.error);
    assert.equal(
      fixture.calls.filter((call) => call === "model").length,
      scenario.modelCalls,
    );
    assert.equal(await readFile(fixture.path, "utf8"), fixture.original);
    assert.deepEqual(await readdir(fixture.directory), ["receipt.json"]);
  }
});

test("a newer local receipt survives a concurrent update", async (t) => {
  const newer = "A synthetic concurrent write.";
  const fixture = await setup(t, {
    drift: true,
    duringRun: ({ path, occurrence }) =>
      occurrence === 2 ? writeFile(path, newer) : undefined,
  });
  await assert.rejects(
    refresh(["--run-free"], fixture),
    /Preserved the newer file/,
  );
  assert.equal(await readFile(fixture.path, "utf8"), newer);
  assert.deepEqual(await readdir(fixture.directory), ["receipt.json"]);
});

test("detects missing MCP consent and a missed observation with no new counters", async (t) => {
  const missing = await setup(t, { missingTool: true });
  const unavailable = await refresh(
    ["--dry-run", "--check-experiment"],
    missing,
  );
  assert.match(
    unavailable.sources.at(-1).reason,
    /did not advertise the Priorities tool/,
  );
  assert.ok(!missing.calls.includes("model"));

  const missed = await setup(t, { missedWindows: true });
  const drift = await refresh(["--dry-run", "--check-experiment"], missed);
  assert.equal(drift.status, "refresh-available");
  assert.equal(drift.sources.at(-1).status, "changed");
  assert.deepEqual(drift.sources.at(-1).assessmentEvidence, {
    observationsChanged: false, windowChanged: true, savedWindowHours: 72, currentWindowHours: null,
  });
  assert.ok(!missed.calls.includes("model"));
});

test("a concurrent replay cannot duplicate model calls in this checkout", async (t) => {
  const fixture = await setup(t, { drift: true });
  await writeFile(fixture.path + ".refresh-lock", "");
  await assert.rejects(
    refresh(["--run-free"], fixture),
    /Another priority replay is running/,
  );
  assert.ok(!fixture.calls.includes("model"));
  assert.equal(await readFile(fixture.path, "utf8"), fixture.original);
});
