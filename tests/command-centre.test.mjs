import test from "node:test";
import { projectMapInventory } from "../src/lib/project-map-inventory.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  commandCentreReport,
  combineCheckState,
  findIssueOpenPullRequest,
  linkedReleaseFromBody,
  mapRecentIssues,
  mapReviewDecision,
  normalizeStateReason,
  openIssueCount,
  pullRequestCountFromList,
  pullRequestCountFromPage,
  projectHandoffBrief,
  releaseIssueNumbers,
} from "../src/lib/command-centre-contract.ts";
import {
  clearCommandCentreCache,
  commandCentreRepositories,
  manageCommandCentre,
  readCommandCentre,
  readComposerPriorityIssues,
  readComposerReceiptHistory,
  readProjectEvidence,
  readPortfolioPriorityPage,
} from "../src/lib/command-centre.ts";
import { parseIssueRelationships } from "../src/lib/command-centre-relationships.ts";
import {
  commandCentreReturn,
  commandCentreUrl,
  composerIssueReviewUrl,
  priorityReceiptTiming,
  prioritySourceReturnUrl,
  withCommandCentreReturn,
} from "../src/lib/composer-priority-decision.ts";
import { linkedPrioritySourceQuery } from "../src/lib/priority-source-query.ts";
import { creatorPlugin } from "../src/lib/creator-plugin.ts";
import {
  loadCommandCentrePage,
  renderBoard,
  renderPicker,
} from "./command-centre-page-harness.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const origin = "https://composer.loftwah.com";
const repository = "loftwah/app-composer";
const checkedNow = Date.parse("2026-11-16T03:20:00.000Z");
const day = 86_400_000;
const ago = (days) => new Date(checkedNow - days * day).toISOString();

test("focus evidence distinguishes receipt posting order at GitHub's precision", () => {
  const receipt = "2026-12-03T00:00:02Z";
  assert.equal(priorityReceiptTiming(receipt, "2026-12-03T00:00:01.999Z"), "Posted after the focus was saved");
  assert.equal(priorityReceiptTiming(receipt, "2026-12-03T00:00:03.001Z"), "Posted before the focus was saved");
  assert.equal(priorityReceiptTiming(receipt, "2026-12-03T00:00:02.500Z"), "Receipt order relative to the saved focus is unknown");
  assert.equal(priorityReceiptTiming(receipt, null), "Receipt order relative to the saved focus is unknown");
});

function json(data, { status = 200, headers = {} } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function linkHeader(last) {
  return `<https://api.github.com/repositories/1/pulls?state=open&per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/pulls?state=open&per_page=1&page=${last}>; rel="last"`;
}

test("portfolio issue pages deduplicate, revalidate and drop a source that becomes private", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  const original = Date.now();
  let elapsed = 0;
  t.mock.method(Date, "now", () => original + elapsed);
  let isPrivate = false;
  let issueRequests = 0;
  const project = "loftwah/composer-media-studio";
  const read = (path, options) => {
    const url = new URL(path);
    assert.equal(url.origin, "https://api.github.com");
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers.Authorization, "Bearer fictional-read-token");
    if (url.pathname === `/repos/${project}`) {
      return json({ full_name: project, html_url: `https://github.com/${project}`, default_branch: "main", archived: false, private: isPrivate, open_issues_count: 2 });
    }
    assert.equal(url.pathname, `/repos/${project}/issues`);
    assert.equal(url.searchParams.get("state"), "all");
    assert.equal(url.searchParams.get("page"), "2");
    issueRequests++;
    if (options.headers["If-None-Match"] === '"issues-v1"') return new Response(null, { status: 304 });
    return json([
      { ...issue(7, { labels: ["status: blocked"] }), state: "open" },
      { ...issue(7), state: "open" },
      { ...issue(8, { pull: true }), state: "open" },
      { ...issue(9, { closedAgo: 1, reason: "completed" }), state: "closed" },
    ], {
      headers: { etag: '"issues-v1"', link: linkHeader(3) },
    });
  };
  const runtime = { WOODHOUSE_GITHUB_TOKEN: "fictional-read-token" };
  const selection = { repository: project, state: "all", page: 2 };
  const first = await readPortfolioPriorityPage(runtime, selection, read);
  assert.equal(first.hasNext, true);
  assert.deepEqual(first.issues.map(({ id, url, state, blocked }) => [id, url, state, blocked]), [
    [`${project}#7`, `https://github.com/${project}/issues/7`, "open", true],
    [`${project}#9`, `https://github.com/${project}/issues/9`, "closed", false],
  ]);
  assert.equal("etag" in first, false);
  await readPortfolioPriorityPage(runtime, selection, read);
  assert.equal(issueRequests, 1);
  elapsed += 56_000;
  const rechecked = await readPortfolioPriorityPage(runtime, selection, read);
  assert.equal(issueRequests, 2);
  assert.deepEqual(rechecked.issues, first.issues);
  elapsed += 56_000;
  isPrivate = true;
  const unavailable = await readPortfolioPriorityPage(runtime, selection, read);
  assert.equal(issueRequests, 2);
  assert.match(unavailable.reason, /no longer confirms/);
  assert.deepEqual(unavailable.issues, []);
});

test("portfolio text search is literal, repository scoped and cached separately from listing", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  const searched = [];
  const row = { ...issue(1575), state: "closed", repository_url: "https://api.github.com/repos/" + repository };
  const read = (path, options) => {
    const url = new URL(path);
    assert.equal(url.origin, "https://api.github.com");
    assert.equal(options.redirect, "manual");
    if (url.pathname === "/repos/" + repository)
      return json({ full_name: repository, html_url: "https://github.com/" + repository, default_branch: "main", archived: false, private: false, open_issues_count: 2 });
    if (url.pathname === "/repos/" + repository + "/issues") return json([]);
    assert.equal(url.pathname, "/search/issues");
    assert.equal(url.searchParams.get("per_page"), "25");
    const literal = url.searchParams.get("q");
    searched.push(literal);
    const items = literal.includes("foreign")
      ? [{ ...row, repository_url: "https://api.github.com/repos/other/private" }]
      : [row];
    return json({ items, total_count: 51, incomplete_results: true }, { headers: { link: linkHeader(3) } });
  };
  const base = { repository, state: "closed", page: 1 };
  const query = 'Pub Test ＂ OR repo:other/private \\';
  const result = await readPortfolioPriorityPage({}, { ...base, query }, read);
  await readPortfolioPriorityPage({}, { ...base, query }, read);
  assert.deepEqual(searched, ['repo:loftwah/app-composer is:public is:issue in:title,body is:closed "Pub Test OR repo:other/private"']);
  assert.deepEqual(result.issues.map(({ number }) => number), [1575]);
  assert.equal(result.incomplete, true);
  assert.equal(result.hasNext, true);
  assert.equal((await readPortfolioPriorityPage({}, base, read)).issues.length, 0);
  const mismatch = await readPortfolioPriorityPage({}, { ...base, query: "foreign" }, read);
  assert.equal(mismatch.issues.length, 0);
  assert.match(mismatch.reason, /in this public repository/);
  await assert.rejects(readPortfolioPriorityPage({}, { ...base, query, page: 41 }, read), /Invalid/);
});

test("native issue links start an exact search only in the selected public project", () => {
  const link = new URL(composerIssueReviewUrl(repository, 1596), origin);
  assert.equal(link.pathname, "/_emdash/admin/plugins/composer-decisions/review");
  assert.equal(link.hash, "#priorities-project-issues");
  assert.equal(linkedPrioritySourceQuery(link.searchParams, repository), "#1596");
  assert.equal(linkedPrioritySourceQuery(link.searchParams, "loftwah/other"), "");
  const params = (input) => new URLSearchParams(input);
  for (const query of ["issue=0", "issue=01596", "issue=1596&issue=1432", "issue=1596%20repo%3Aelsewhere", "issue=999999999"]) {
    assert.equal(linkedPrioritySourceQuery(params(`repo=${repository}&${query}`), repository), "");
  }
  assert.equal(linkedPrioritySourceQuery(params("issue=1596"), repository), "");
  assert.equal(linkedPrioritySourceQuery(params(`repo=${repository}&repo=${repository}&issue=1596`), repository), "");
});

test("portfolio exact lookup is public and distinguishes wrong state, absence and unknown", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  let privateRepository = false;
  let exactReads = 0;
  const read = (path, options) => {
    const { pathname } = new URL(path);
    if (pathname === "/repos/" + repository) {
      assert.equal(options.headers.Authorization, "Bearer fixture-credential");
      return json({ full_name: repository, html_url: "https://github.com/" + repository, default_branch: "main", archived: false, private: privateRepository, open_issues_count: 2 });
    }
    assert.equal(options.headers.Authorization, undefined);
    exactReads++;
    const number = Number(pathname.split("/").at(-1));
    if (number === 1576) return json({}, { status: 404 });
    if (number === 1577) return json({}, { status: 503 });
    return json({ ...issue(number), state: "closed", repository_url: "https://api.github.com/repos/" + repository });
  };
  const runtime = { WOODHOUSE_GITHUB_TOKEN: "fixture-credential" };
  const base = { repository, state: "all", page: 1, query: "#1575" };
  const match = await readPortfolioPriorityPage(runtime, base, read);
  assert.equal(match.issues[0].number, 1575);
  assert.equal(match.hasNext, false);
  const filtered = await readPortfolioPriorityPage(runtime, { ...base, state: "open" }, read);
  const missing = await readPortfolioPriorityPage(runtime, { ...base, query: "1576" }, read);
  for (const result of [filtered, missing]) {
    assert.equal(result.reason, null);
    assert.deepEqual(result.issues, []);
  }
  const unavailable = await readPortfolioPriorityPage(runtime, { ...base, query: "1577" }, read);
  assert.match(unavailable.reason, /503/);
  privateRepository = true;
  const privateSource = await readPortfolioPriorityPage(runtime, { ...base, query: "1578" }, read);
  assert.match(privateSource.reason, /maintained public repository/);
  assert.equal(exactReads, 4);
});

test("ranked issues reuse the portfolio credential and stop when their source becomes private", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  let isPrivate = false;
  let issueRequests = 0;
  const read = async (path, options) => {
    assert.equal(options.headers.Authorization, "Bearer fictional-read-token");
    const { pathname } = new URL(path);
    if (pathname === `/repos/${repository}`) {
      return json({
        full_name: repository, html_url: `https://github.com/${repository}`,
        default_branch: "main", archived: false, private: isPrivate,
        open_issues_count: 8,
      });
    }
    issueRequests++;
    const number = Number(pathname.split("/").at(-1));
    return json({ ...issue(number), state: "open" });
  };
  const runtime = { WOODHOUSE_GITHUB_TOKEN: "fictional-read-token" };
  const first = await readComposerPriorityIssues(runtime, read);
  assert.ok(first.issues.length > 0);
  assert.equal(issueRequests, first.issues.length);
  assert.ok(first.issues.every(({ state, revision }) => state === "open" && revision.length === 64));

  const original = Date.now();
  t.mock.method(Date, "now", () => original + 56_000);
  isPrivate = true;
  const unavailable = await readComposerPriorityIssues(runtime, read);
  assert.equal(issueRequests, first.issues.length);
  assert.deepEqual(unavailable.issues, first.issues.map(({ number }) => ({ number, state: "unknown" })));
});

const headSha = (letter) => letter.repeat(40);

function pull(number, options = {}) {
  const {
    title = null,
    updatedAgo = 1,
    draft = false,
    author = "fictional-owner",
    reviewers = [],
    mergeable = "clean",
    head = "b",
  } = options;
  return {
    number,
    title: title ?? `Fictional pull request ${number}`,
    html_url: `https://github.com/${repository}/pull/${number}`,
    updated_at: ago(updatedAgo),
    draft,
    user: { login: author },
    requested_reviewers: reviewers.map((login) => ({ login })),
    mergeable_state: mergeable,
    head: { sha: headSha(head) },
  };
}

function buildIdentity(revision = "a") {
  return json({
    app: "app-composer",
    commit: headSha(revision),
    builtAt: "2026-11-16T01:30:00Z",
  });
}

function issue(number, options = {}) {
  const {
    pull = false,
    labels = [],
    title = null,
    body = null,
    createdAgo = 40,
    closedAgo = null,
    reason = null,
    milestone = null,
  } = options;
  return {
    number,
    title: title ?? `Fictional issue ${number}`,
    html_url: `https://github.com/${repository}/issues/${number}`,
    updated_at: closedAgo === null ? ago(0) : ago(closedAgo),
    created_at: ago(createdAgo),
    closed_at: closedAgo === null ? null : ago(closedAgo),
    state_reason: reason,
    body,
    milestone: milestone
      ? {
          title: milestone,
          due_on: null,
          html_url: `https://github.com/${repository}/milestone/1`,
        }
      : null,
    labels: labels.map((name) => ({ name })),
    ...(pull
      ? { pull_request: { url: `https://api.github.com/pulls/${number}` } }
      : {}),
  };
}

function openItems() {
  return [
    issue(10, {
      labels: ["bug"],
      title: "Plan relationships",
      milestone: "Pilot",
      body: [
        "Parent: #11",
        "Blocked by: #12",
        "Sub-issues: #13, #14",
        `PR: https://github.com/${repository}/pull/701`,
      ].join("\n\n"),
    }),
    issue(15, { title: "Reopened work", reason: "reopened" }),
    issue(11, {
      title: "Coordination index",
      body: "Sub-issues: #10",
      labels: ["a", "b", "c", "d", "e", "f", "blocked"],
    }),
    issue(12, { title: "Missing body" }),
    issue(13, { title: "Child work", body: "Part of #11" }),
    issue(14, { title: "Unlinked work", body: "No relationships here." }),
    issue(700, { pull: true }),
  ];
}

function closedItems() {
  const items = [];
  let number = 100;
  const completedAges = [
    1, 3, 5, 6, 8, 10, 12, 15, 17, 19, 22, 24, 26, 27, 29, 31,
  ];
  completedAges.forEach((closedAgo, index) => {
    items.push(
      issue(number++, {
        closedAgo,
        reason: "completed",
        title: `Completed ${closedAgo} days ago`,
        body:
          index === 0
            ? `Released in [v1.2.0](https://github.com/${repository}/releases/tag/v1.2.0).`
            : null,
      }),
    );
  });
  [2, 9].forEach((closedAgo) => {
    items.push(
      issue(number++, {
        closedAgo,
        reason: "not_planned",
        title: "Not planned work",
      }),
    );
  });
  [4, 11].forEach((closedAgo) => {
    items.push(
      issue(number++, {
        closedAgo,
        reason: "duplicate",
        title: "Duplicate work",
      }),
    );
  });
  return items.sort((left, right) =>
    right.updated_at.localeCompare(left.updated_at),
  );
}

function releaseList() {
  return [
    {
      tag_name: "v1.2.0",
      name: "Relationship release",
      html_url: `https://github.com/${repository}/releases/tag/v1.2.0`,
      published_at: "2026-11-15T22:10:00Z",
      body: "Includes #10 and #12.",
      draft: false,
      prerelease: false,
    },
    {
      tag_name: "v1.1.0",
      name: null,
      html_url: `https://github.com/${repository}/releases/tag/v1.1.0`,
      published_at: "2026-11-10T10:00:00Z",
      body: null,
      draft: false,
      prerelease: true,
    },
  ];
}

function baseResponses() {
  return {
    [`/repos/${repository}`]: () =>
      json({
        full_name: repository,
        html_url: `https://github.com/${repository}`,
        default_branch: "main",
        archived: false,
        open_issues_count: 8,
        private: false,
      }),
    [`/repos/${repository}/pulls`]: () =>
      json([
        pull(701, {
          title: "Pull request readback",
          updatedAgo: 1,
          reviewers: ["fictional-reviewer"],
          head: "b",
        }),
        pull(700, {
          title: "Draft live identity work",
          updatedAgo: 2,
          draft: true,
          mergeable: "draft",
          head: "c",
        }),
      ]),
    [`/repos/${repository}/pulls/701/reviews`]: () =>
      json([
        {
          state: "CHANGES_REQUESTED",
          user: { login: "fictional-reviewer" },
          submitted_at: "2026-11-16T02:00:00Z",
        },
      ]),
    [`/repos/${repository}/pulls/700/reviews`]: () =>
      json([
        {
          state: "APPROVED",
          user: { login: "fictional-reviewer" },
          submitted_at: "2026-11-16T01:00:00Z",
        },
      ]),
    [`/repos/${repository}/commits/${headSha("b")}/check-runs`]: () =>
      json({
        total_count: 2,
        check_runs: [
          {
            status: "completed",
            conclusion: "failure",
            head_sha: headSha("b"),
          },
          {
            status: "completed",
            conclusion: "success",
            head_sha: headSha("b"),
          },
        ],
      }),
    [`/repos/${repository}/commits/${headSha("b")}/status`]: () =>
      json({ state: "pending", total_count: 1 }),
    [`/repos/${repository}/commits/${headSha("c")}/check-runs`]: () =>
      json({
        total_count: 1,
        check_runs: [
          {
            status: "completed",
            conclusion: "success",
            head_sha: headSha("c"),
          },
        ],
      }),
    [`/repos/${repository}/commits/${headSha("c")}/status`]: () =>
      json({ state: "pending", total_count: 0 }),
    [`/repos/${repository}/labels`]: () =>
      json([{ name: "bug" }, { name: "blocked" }, { name: "enhancement" }]),
    [`/repos/${repository}/releases`]: () => json(releaseList()),
    [`/repos/${repository}/commits`]: () =>
      json([
        {
          sha: headSha("a"),
          html_url: `https://github.com/${repository}/commit/${headSha("a")}`,
          commit: { committer: { date: "2026-11-16T01:15:00Z" } },
          author: { login: "fictional-owner" },
        },
      ]),
    [`/repos/${repository}/issues`]: (url) => {
      if (url.searchParams.get("labels") === "blocked")
        return json([
          issue(31, { labels: ["blocked"] }),
          issue(32, { labels: ["blocked"] }),
          issue(701, { pull: true, labels: ["blocked"] }),
        ]);
      if (url.searchParams.get("state") === "closed") return json(closedItems());
      return json(openItems());
    },
    [`/repos/${repository}/commits/${headSha("a")}/pulls`]: () => json([{
      number: 1653,
      title: "Keep the saved project focus on hold",
      state: "closed",
      merged_at: "2026-11-16T01:15:00Z",
      merge_commit_sha: headSha("a"),
      base: { ref: "main", repo: { full_name: repository } },
    }]),
    [`/repos/${repository}/issues/11/comments`]: () => json([]),
    "/build.json": () => buildIdentity("a"),
  };
}

// Other allowlisted repositories are represented by the same fictional fixture;
// the paths are rewritten so project switching exercises real cache separation.
const otherRepositories = [
  "loftwah/liferaft",
  "loftwah/composer-media-studio",
];

function fixtureFetch(responses, options = {}) {
  const calls = [];
  const authorisations = [];
  const requests = [];
  const fetch = async (url, init = {}) => {
    const parsed = new URL(url);
    calls.push(parsed.pathname + parsed.search);
    const authorisation = init.headers?.Authorization ?? null;
    authorisations.push(authorisation);
    requests.push({ url: parsed.href, authorisation });
    const rewritten = otherRepositories.reduce(
      (path, other) =>
        path.replace(`/repos/${other}`, `/repos/${repository}`),
      parsed.pathname,
    );
    const handler = responses[rewritten];
    if (!handler)
      throw new Error("Unexpected source request: " + parsed.pathname);
    const response = await handler(parsed, init);
    if (!options.headers) return response;
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(options.headers))
      headers.set(name, value);
    return new Response(response.body, {
      status: response.status,
      headers,
    });
  };
  return { fetch, calls, authorisations, requests };
}

async function readNormal() {
  clearCommandCentreCache();
  const fixture = fixtureFetch(baseResponses());
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixture.fetch,
  });
  return { report, ...fixture };
}

test("concurrent cold loads share one GitHub read without sharing credentials", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  const fixture = fixtureFetch(baseResponses());
  const release = Promise.withResolvers();
  const expected = new Set(["Bearer fictional-old-token", "Bearer fictional-new-token", null]);
  const requested = Promise.withResolvers();
  const starts = [];
  const fetch = async (input, init) => {
    if (new URL(input).pathname === `/repos/${repository}`) {
      const scope = init.headers.Authorization ?? null;
      starts.push(scope);
      expected.delete(scope);
      if (!expected.size) requested.resolve();
      await release.promise;
    }
    return fixture.fetch(input, init);
  };
  const read = (token, options = {}) => readCommandCentre({ repository, token, now: checkedNow, fetch, ...options });
  const same = Array.from({ length: 3 }, () => read("fictional-old-token"));
  const pending = Promise.all([...same, read(null), read("fictional-new-token")]);
  let timer;
  try {
    await Promise.race([requested.promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("All credential-specific reads should start.")), 750);
    })]);
  } finally {
    clearTimeout(timer);
    release.resolve();
  }
  const reports = await pending;
  assert.deepEqual(starts.toSorted(), ["Bearer fictional-new-token", "Bearer fictional-old-token", null].toSorted());
  assert.equal(reports.every((report) => report.repo.complete), true);
  assert.deepEqual(reports[0].repo, reports[2].repo);
  assert.equal(fixture.calls.length, 51, "one 17-request read for each of the three scopes");

  const after = await read("fictional-old-token", { now: checkedNow + 5000 });
  assert.equal(after.cached, true);
  assert.equal(after.cacheAgeSeconds, 5);
  assert.equal((await read(null)).cached, true);
  assert.equal((await read("fictional-new-token")).cached, true);
  assert.equal(fixture.calls.length, 51);
  const independent = fixtureFetch(baseResponses());
  await read("fictional-old-token", { fetch: independent.fetch });
  assert.equal(independent.calls.length, 17);
});

test("cold project reads confirm release evidence while unrelated GitHub requests are pending", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  const fixture = fixtureFetch(baseResponses());
  const slow = Promise.withResolvers();
  const buildStarted = Promise.withResolvers();
  const allStarted = Promise.withResolvers();
  const waiting = new Set(["default branch", "live build", "live PR", "PR review", "blocked count"]);
  let timer;
  const pending = readCommandCentre({
    repository, token: "fictional-command-centre-token", now: checkedNow,
    fetch: async (input, init) => {
      const url = new URL(input);
      const path = url.pathname;
      const started = path === `/repos/${repository}/commits` ? "default branch"
        : path === "/build.json" ? "live build"
        : path === `/repos/${repository}/commits/${headSha("a")}/pulls` ? "live PR"
        : path.endsWith("/701/reviews") ? "PR review"
        : url.searchParams.get("labels") === "blocked" ? "blocked count" : null;
      if (started) waiting.delete(started);
      if (!waiting.size) allStarted.resolve();
      if (started === "live build") buildStarted.resolve();
      if (started === "default branch") await buildStarted.promise;
      if (path.endsWith("/releases") || started === "PR review") await slow.promise;
      return fixture.fetch(input, init);
    },
  });
  try {
    await Promise.race([allStarted.promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Source reads waited for unrelated results: ${[...waiting].join(", ")}`)), 750);
    })]);
  } finally {
    clearTimeout(timer);
    buildStarted.resolve();
    slow.resolve();
  }
  const report = await pending;
  assert.equal(report.repo.liveIdentity.mergedPullRequest?.number, 1653);
  assert.equal(report.repo.complete, true);
  assert.equal(fixture.calls.length, 17);
});

test("the project map has the portfolio inventory without granting private repository access", () => {
  const names = commandCentreRepositories.map((entry) => entry.repository);
  const inventoryNames = projectMapInventory.flatMap(({ repository }) => repository ? [repository] : []);
  assert.deepEqual(new Set(names), new Set(inventoryNames));
  assert.equal(new Set(projectMapInventory.map(({ id }) => id)).size, projectMapInventory.length);
  for (const name of ["loftwah/app-composer", "loftwah/composer-media-studio", "loftwah/liferaft", "loftwah/card-collector-bot"])
    assert.ok(names.includes(name));
  assert.ok(!names.includes("loftwah/club"), "archived club retains context only");
  const privateContext = projectMapInventory.find(({ id }) => id === "bubbles");
  assert.equal(privateContext.repository, undefined);
  assert.ok(privateContext.summary);
  assert.ok(privateContext.snapshot.nextProof);
});

test("long issue bodies keep peer rows and bound relationship claims", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  const path = `/repos/${repository}/issues`;
  const original = responses[path];
  responses[path] = (url) =>
    url.searchParams.get("state") !== "open" || url.searchParams.has("labels")
      ? original(url)
      : json([
          issue(660, { body: "Blocked by: #661\n" + "x".repeat(66_000) }),
          issue(661, { body: "A complete short record." }),
          issue(662, { body: "x".repeat(65_519) + "\nBlocked by: #1234567" }),
        ]);
  const fixture = fixtureFetch(responses);
  const result = await readCommandCentre({
    repository, now: checkedNow, fetch: fixture.fetch,
  });
  assert.equal(result.repo.plan.state, "ok");
  assert.equal(result.repo.issues.recent.state, "ok");
  const [linked, peer, truncated] = result.repo.plan.items;
  assert.equal(linked.blockers[0].title, peer.title);
  assert.equal(peer.linkState, "none");
  assert.equal(truncated.linkState, "unknown");
  assert.deepEqual(truncated.blockers, []);
});

test("a normal read maps counts, history, plan, forecasts, releases and commits", async () => {
  const { report, calls, requests } = await readNormal();
  commandCentreReport.parse(report);

  assert.equal(report.ok, true);
  assert.equal(report.schema, "app-composer.command-centre/3");
  assert.deepEqual(report.source, { id: "github", label: "GitHub" });
  assert.equal(report.selected, repository);
  assert.equal(report.cached, false);
  assert.equal(report.cacheSeconds, 900, "public reads use the long window");
  assert.deepEqual(report.repo.links, {
    issues: `https://github.com/${repository}/issues`,
    pullRequests: `https://github.com/${repository}/pulls`,
    newIssue: `https://github.com/${repository}/issues/new/choose`,
  });
  assert.equal(report.repo.issues.count.state, "ok");
  assert.equal(
    report.repo.issues.count.value,
    6,
    "8 open items minus 2 pull requests",
  );
  assert.equal(report.repo.pullRequests.state, "ok");
  assert.equal(report.repo.pullRequests.value, 2);

  // Pull requests are read distinctly from issues, with review and check state.
  assert.equal(report.repo.openPullRequests.state, "ok");
  assert.equal(report.repo.openPullRequests.complete, true);
  assert.equal(report.repo.openPullRequests.scanned, 2);
  assert.equal(report.repo.openPullRequests.items.length, 2);
  const reviewed = report.repo.openPullRequests.items[0];
  assert.equal(reviewed.number, 701);
  assert.equal(reviewed.draft, false);
  assert.equal(reviewed.author, "fictional-owner");
  assert.deepEqual(reviewed.requestedReviewers, ["fictional-reviewer"]);
  assert.equal(reviewed.mergeableState, "clean");
  assert.equal(reviewed.review.state, "ok");
  assert.equal(reviewed.review.value, "changes_requested");
  assert.match(reviewed.review.detail, /branch-protection/i);
  assert.equal(reviewed.checks.state, "ok");
  assert.equal(reviewed.checks.value, "failure");
  assert.match(reviewed.checks.detail, /1 legacy commit status and 2 check runs/);
  const approved = report.repo.openPullRequests.items[1];
  assert.equal(approved.number, 700);
  assert.equal(approved.draft, true);
  assert.equal(approved.mergeableState, "draft");
  assert.equal(approved.review.value, "approved");
  assert.equal(
    approved.checks.value,
    "success",
    "a check run on the head commit with no legacy status passed",
  );

  // The live build identity is a second, independent release source.
  assert.equal(report.repo.liveIdentity.state, "ok");
  assert.equal(
    report.repo.liveIdentity.url,
    "https://composer.loftwah.com/build.json",
  );
  assert.equal(
    report.repo.liveIdentity.readVia,
    "https://app-composer.loftwah.workers.dev/build.json",
  );
  assert.equal(report.repo.liveIdentity.revision, headSha("a"));
  assert.equal(report.repo.liveIdentity.matchesDefaultBranch, true);
  assert.deepEqual(report.repo.liveIdentity.mergedPullRequest, {
    number: 1653,
    title: "Keep the saved project focus on hold",
    url: `https://github.com/${repository}/pull/1653`,
  });
  assert.equal(report.repo.liveIdentity.defaultBranchCommit, headSha("a"));
  assert.equal(report.repo.liveIdentity.app, "app-composer");
  assert.equal(report.repo.liveIdentity.builtAt, "2026-11-16T01:30:00.000Z");

  // Projects V2 is a named unavailable state without a credential.
  assert.equal(report.repo.projects.state, "unavailable");
  assert.match(report.repo.projects.reason, /No GitHub credential/i);
  assert.match(report.repo.projects.reason, /No project board is inferred/i);
  assert.equal(report.repo.release.state, "ok");
  assert.equal(report.repo.release.latest.tag, "v1.2.0");
  assert.equal(report.repo.release.latest.prerelease, false);
  assert.equal(report.repo.releases.state, "ok");
  assert.equal(report.repo.releases.items.length, 2);
  assert.equal(report.repo.releases.items[1].tag, "v1.1.0");
  assert.equal(report.repo.releases.items[1].prerelease, true);
  assert.deepEqual(
    report.repo.releases.items[0].issues.map((entry) => entry.number),
    [10, 12],
  );
  assert.equal(report.repo.commit.state, "ok");
  assert.equal(report.repo.commit.latest.sha, "a".repeat(40));
  assert.deepEqual(report.repo.blocked, {
    state: "ok",
    labels: [{ name: "blocked", count: 2 }],
    count: 2,
  });
  assert.equal(report.repo.issues.recent.state, "ok");
  assert.equal(report.repo.issues.recent.items.length, 5);
  assert.ok(
    report.repo.issues.recent.items.every((item) => item.number !== 700),
    "a pull request in the issues list is never a recent issue",
  );
  assert.equal(report.repo.issues.recent.items[0].number, 10);
  assert.equal(report.repo.issues.recent.items[1].reopened, true);

  // Plan reads only explicit relationships from the fetched bodies.
  assert.equal(report.repo.plan.state, "ok");
  assert.equal(report.repo.plan.scanned, 7);
  assert.equal(report.repo.plan.complete, true);
  assert.equal(report.repo.plan.items.length, 6);
  const planItem = report.repo.plan.items.find((item) => item.number === 10);
  assert.ok(planItem);
  assert.equal(planItem.parent.number, 11);
  assert.equal(planItem.parent.title, "Coordination index");
  assert.deepEqual(
    planItem.children.map((entry) => entry.number),
    [13, 14],
  );
  assert.deepEqual(
    planItem.blockers.map((entry) => entry.number),
    [12],
  );
  assert.equal(planItem.pullRequests[0].number, 701);
  assert.equal(planItem.pullRequests[0].kind, "pull-request");
  assert.equal(planItem.linkState, "found");
  assert.deepEqual(report.repo.plan.milestones, [
    { title: "Pilot", dueOn: null, openIssues: 1, blockedIssues: 1 },
  ]);
  const unlinked = report.repo.plan.items.find((item) => item.number === 14);
  assert.equal(unlinked.linkState, "none");
  const missingBody = report.repo.plan.items.find((item) => item.number === 12);
  assert.equal(missingBody.linkState, "unknown");
  const reopened = report.repo.plan.items.find((item) => item.number === 15);
  assert.equal(reopened.reopened, true);
  const lateBlockedLabel = report.repo.plan.items.find(
    (item) => item.number === 11,
  );
  assert.equal(
    lateBlockedLabel.blockedByLabel,
    true,
    "a blocked label after the displayed six still counts",
  );
  assert.equal(lateBlockedLabel.labels.length, 6);

  // Delivery history is a bounded sample, with closure reasons preserved.
  assert.equal(report.repo.history.state, "ok");
  assert.equal(report.repo.history.scanned, 20);
  assert.equal(report.repo.history.closed, 20);
  assert.equal(report.repo.history.complete, true);
  assert.equal(report.repo.history.recent.length, 10);
  assert.equal(report.repo.history.recent[0].linkedRelease.tag, "v1.2.0");
  assert.equal(report.repo.history.recent[1].stateReason, "not_planned");
  assert.ok(
    report.repo.history.recent.some(
      (item) => item.stateReason === "duplicate",
    ),
  );

  // The forecast is derived from confirmed history, not invented.
  assert.equal(report.repo.forecast.state, "ok");
  assert.equal(report.repo.forecast.observations.windowDays, 28);
  assert.equal(report.repo.forecast.observations.sampledCompleted, 16);
  assert.equal(report.repo.forecast.observations.notPlanned, 2);
  assert.equal(report.repo.forecast.observations.duplicate, 2);
  assert.equal(report.repo.forecast.observations.missingTimestamps, 0);
  assert.equal(report.repo.forecast.observations.releaseLinked, 1);
  assert.equal(report.repo.forecast.observations.windowCompleted, 14);
  assert.equal(report.repo.forecast.observations.perWeek, 3.5);
  assert.equal(report.repo.forecast.observations.backlog, 6);
  assert.equal(report.repo.forecast.observations.reopens, 1);
  assert.equal(report.repo.forecast.observations.medianCycleDays, 24);
  assert.equal(report.repo.forecast.observations.cycleSample, 16);
  assert.equal(report.repo.forecast.interval.confidence, "medium");
  assert.equal(report.repo.forecast.interval.earliestDays, 10);
  assert.equal(report.repo.forecast.interval.latestDays, 14);
  assert.equal(report.repo.complete, true);
  assert.equal(report.rateLimit.limit, null);

  // The release history fits on its first page. Every other read retains
  // its existing request budget.
  assert.equal(calls.length, 17);
  assert.ok(calls.every((call) => !/[?&]page=/.test(call)));
  const buildRequest = requests.find((entry) =>
    entry.url.endsWith("/build.json"),
  );
  assert.ok(buildRequest, "the live identity source is read once");
  assert.equal(
    buildRequest.authorisation,
    null,
    "no GitHub token is sent to the live identity source",
  );
});

test("cache TTL follows the credential: 55 seconds with a token, 15 minutes without", async () => {
  clearCommandCentreCache();
  const publicFixture = fixtureFetch(baseResponses());
  const first = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: publicFixture.fetch,
  });
  assert.equal(first.cacheSeconds, 900);
  const publicCalls = publicFixture.calls.length;
  assert.equal(
    publicCalls,
    17,
    "the unpaginated release history adds one request to the existing collection",
  );

  const cachedPublic = await readCommandCentre({
    repository,
    now: checkedNow + 5 * 60_000,
    fetch: publicFixture.fetch,
  });
  assert.equal(cachedPublic.cached, true);
  assert.equal(cachedPublic.cacheSeconds, 900);
  assert.equal(cachedPublic.cacheAgeSeconds, 300);
  assert.equal(cachedPublic.repo.openPullRequests.items.length, 2);
  assert.equal(publicFixture.calls.length, publicCalls);

  const expiredPublic = await readCommandCentre({
    repository,
    now: checkedNow + 901_000,
    fetch: publicFixture.fetch,
  });
  assert.equal(expiredPublic.cached, false);
  assert.ok(publicFixture.calls.length > publicCalls);

  clearCommandCentreCache();
  const token = "fixture-token-1234";
  const tokenFixture = fixtureFetch(baseResponses());
  const credentialed = await readCommandCentre({
    repository,
    token,
    now: checkedNow,
    fetch: tokenFixture.fetch,
  });
  assert.equal(credentialed.cacheSeconds, 55);
  assert.ok(
    tokenFixture.requests
      .filter((entry) => entry.url.startsWith("https://api.github.com/") && !entry.url.includes("/issues/11/comments?"))
      .every((entry) => entry.authorisation === `Bearer ${token}`),
    "the token is sent only to the source adapter",
  );
  assert.equal(
    tokenFixture.requests.find((entry) => entry.url.endsWith("/build.json"))
      ?.authorisation,
    null,
    "the live identity read never receives the GitHub token",
  );
  const cachedShort = await readCommandCentre({
    repository,
    token,
    now: checkedNow + 5_000,
    fetch: tokenFixture.fetch,
  });
  assert.equal(cachedShort.cached, true);
  assert.equal(cachedShort.cacheSeconds, 55);
  assert.equal(cachedShort.cacheAgeSeconds, 5);
  const expiredShort = await readCommandCentre({
    repository,
    token,
    now: checkedNow + 56_000,
    fetch: tokenFixture.fetch,
  });
  assert.equal(expiredShort.cached, false);

  // A TTL-mode change must not serve the other window's result.
  clearCommandCentreCache();
  const mixedFixture = fixtureFetch(baseResponses());
  await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: mixedFixture.fetch,
  });
  const switched = await readCommandCentre({
    repository,
    token,
    now: checkedNow + 1_000,
    fetch: mixedFixture.fetch,
  });
  assert.equal(
    switched.cached,
    false,
    "a credentialed read does not reuse the public window",
  );
});

test("a rate-limited read is unknown in every section and never zero", async () => {
  clearCommandCentreCache();
  const reset = 1_764_000_000;
  const limited = () =>
    json(
      { message: "API rate limit exceeded for 203.0.113.7." },
      {
        status: 403,
        headers: {
          "x-ratelimit-limit": "60",
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": String(reset),
        },
      },
    );
  const fixture = fixtureFetch({
    [`/repos/${repository}`]: limited,
    [`/repos/${repository}/pulls`]: limited,
    [`/repos/${repository}/labels`]: limited,
    [`/repos/${repository}/releases`]: limited,
    [`/repos/${repository}/issues`]: limited,
    [`/repos/${repository}/commits/${headSha("a")}/pulls`]: () => json([{
      number: 1653,
      title: "Keep the saved project focus on hold",
      state: "closed",
      merged_at: "2026-11-16T01:15:00Z",
      merge_commit_sha: headSha("a"),
      base: { ref: "main", repo: { full_name: repository } },
    }]),
    "/build.json": () => buildIdentity("a"),
  });
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixture.fetch,
  });
  commandCentreReport.parse(report);
  assert.equal(report.cached, false);
  assert.equal(report.repo.issues.count.state, "unknown");
  assert.equal(report.repo.issues.recent.state, "unknown");
  assert.equal(report.repo.pullRequests.state, "unknown");
  assert.equal(report.repo.openPullRequests.state, "unknown");
  // The live build identity is not GitHub, so an exhausted GitHub quota does
  // not make it unknown — and it is not used to guess the commit comparison.
  assert.equal(report.repo.liveIdentity.state, "ok");
  assert.equal(report.repo.liveIdentity.matchesDefaultBranch, null);
  assert.equal(report.repo.projects.state, "unavailable");
  assert.equal(report.repo.blocked.state, "unknown");
  assert.equal(report.repo.release.state, "unknown");
  assert.equal(report.repo.releases.state, "unknown");
  assert.equal(report.repo.commit.state, "unknown");
  assert.equal(report.repo.plan.state, "unknown");
  assert.equal(report.repo.history.state, "unknown");
  assert.equal(report.repo.forecast.state, "unknown");
  assert.match(report.repo.forecast.reason, /closed issues were not read/i);
  assert.equal(report.repo.forecast.observations.backlog, null);
  assert.equal(report.repo.forecast.observations.sampledClosed, null);
  assert.equal(report.repo.archived, null);
  assert.equal(report.repo.complete, false);
  assert.match(report.repo.pullRequests.reason, /rate limit is exhausted/i);
  assert.match(report.repo.pullRequests.reason, /resets at \d{2}:\d{2} UTC/);
  assert.equal(report.rateLimit.remaining, 0);
  assert.equal(report.rateLimit.limit, 60);

  // A cached failure stays honest and does not hammer GitHub.
  const callsAfterFirst = fixture.calls.length;
  const cached = await readCommandCentre({
    repository,
    now: checkedNow + 5_000,
    fetch: fixture.fetch,
  });
  assert.equal(cached.cached, true);
  assert.equal(cached.cacheAgeSeconds, 5);
  assert.equal(cached.repo.pullRequests.state, "unknown");
  assert.equal(fixture.calls.length, callsAfterFirst);
});

test("a network failure is unknown with a reason, not a partial zero", async () => {
  clearCommandCentreCache();
  const fetch = async () => {
    throw new TypeError("fetch failed");
  };
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch,
  });
  commandCentreReport.parse(report);
  assert.equal(report.repo.issues.count.state, "unknown");
  assert.equal(report.repo.forecast.state, "unknown");
  assert.equal(report.repo.openPullRequests.state, "unknown");
  assert.equal(report.repo.liveIdentity.state, "unknown");
  assert.match(report.repo.liveIdentity.reason, /could not be reached/i);
  assert.equal(report.repo.projects.state, "unavailable");
  assert.equal(report.repo.complete, false);
  assert.match(
    report.repo.issues.count.reason,
    /request to GitHub failed before a response arrived/i,
  );
});

test("a 404 repository is unknown while independent sections can still read", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  responses[`/repos/${repository}`] = () =>
    json({ message: "Not Found" }, { status: 404 });
  responses[`/repos/${repository}/releases`] = () =>
    json({ message: "Not Found" }, { status: 404 });
  const fixture = fixtureFetch(responses);
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixture.fetch,
  });
  commandCentreReport.parse(report);
  assert.equal(report.repo.issues.count.state, "unknown");
  assert.equal(report.repo.commit.state, "unknown");
  assert.equal(report.repo.archived, null);
  assert.equal(report.repo.url, "https://github.com/" + repository);
  assert.equal(report.repo.release.state, "unknown");
  assert.equal(report.repo.plan.state, "ok");
  assert.equal(report.repo.history.state, "ok");
  assert.equal(report.repo.openPullRequests.state, "ok");
  assert.equal(report.repo.liveIdentity.state, "ok");
  assert.equal(
    report.repo.liveIdentity.matchesDefaultBranch,
    null,
    "a missing default-branch commit leaves the comparison unknown",
  );
  assert.equal(report.repo.forecast.state, "unknown");
  assert.match(report.repo.forecast.reason, /open backlog was not confirmed/i);
  assert.equal(report.repo.complete, false);
  assert.match(report.repo.issues.count.reason, /404/);
});

test("a malformed GitHub response is unknown rather than coerced", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  responses[`/repos/${repository}`] = () => json({ hello: "world" });
  const fixture = fixtureFetch(responses);
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixture.fetch,
  });
  commandCentreReport.parse(report);
  assert.equal(report.repo.issues.count.state, "unknown");
  assert.match(report.repo.issues.count.reason, /unexpected response shape/i);
  assert.equal(report.repo.release.state, "ok");
  assert.equal(report.repo.openPullRequests.state, "ok");
  assert.equal(report.repo.forecast.state, "unknown");
  assert.equal(report.repo.complete, false);
});

test("a missing release is known to be absent, unlike a failed read", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  responses[`/repos/${repository}/releases`] = () => json([]);
  const fixture = fixtureFetch(responses);
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixture.fetch,
  });
  commandCentreReport.parse(report);
  assert.equal(report.repo.release.state, "ok");
  assert.equal(report.repo.release.latest, null);
  assert.equal(report.repo.releases.state, "ok");
  assert.deepEqual(report.repo.releases.items, []);
  assert.equal(report.repo.complete, true);
});

test("an absent blocked label is shown as none, not as zero issues", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  responses[`/repos/${repository}/labels`] = () =>
    json([{ name: "bug" }, { name: "documentation" }]);
  const fixture = fixtureFetch(responses);
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixture.fetch,
  });
  commandCentreReport.parse(report);
  assert.deepEqual(report.repo.blocked, {
    state: "ok",
    labels: [],
    count: null,
  });
  assert.ok(
    fixture.calls.every(
      (call) => !call.includes("labels=blocked"),
      "no blocked count is requested when the label does not exist",
    ),
  );
  assert.equal(
    fixture.calls.length,
    16,
    "the unpaginated release history adds one request and no blocked label count runs",
  );
});

test("a stale cache is refreshed instead of serving an old pull-request read", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  const fixture = fixtureFetch(responses);
  const first = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixture.fetch,
  });
  assert.equal(first.cached, false);
  assert.equal(first.repo.openPullRequests.items[0].number, 701);

  responses[`/repos/${repository}/pulls`] = () =>
    json([pull(705, { title: "Refreshed pull request", head: "d" })]);
  const withinWindow = await readCommandCentre({
    repository,
    now: checkedNow + 800_000,
    fetch: fixture.fetch,
  });
  assert.equal(withinWindow.cached, true);
  assert.equal(
    withinWindow.repo.openPullRequests.items[0].number,
    701,
    "a read inside the window is the stored one, not a fresh guess",
  );

  const refreshed = await readCommandCentre({
    repository,
    now: checkedNow + 901_000,
    fetch: fixture.fetch,
  });
  assert.equal(refreshed.cached, false);
  assert.equal(refreshed.repo.openPullRequests.items[0].number, 705);
  assert.equal(refreshed.repo.pullRequests.value, 1);
});

test("project switching keeps each repository's own read and cache", async (t) => {
  clearCommandCentreCache();
  const responses = baseResponses();
  const metadata = responses[`/repos/${repository}`];
  responses[`/repos/${repository}`] = async (url) => {
    const result = await metadata().json();
    const selected = url.pathname.slice("/repos/".length);
    return json({ ...result, full_name: selected, html_url: `https://github.com/${selected}` });
  };
  const associationPath = `/repos/${repository}/commits/${headSha("a")}/pulls`;
  const composerPull = (await responses[associationPath]().json())[0];
  responses[associationPath] = (url) => {
    if (!url.pathname.includes("/composer-media-studio/")) return json([composerPull]);
    const studioPull = {
      ...composerPull,
      number: 728,
      title: "Studio project consent",
      base: { ref: "main", repo: { full_name: "loftwah/composer-media-studio" } },
    };
    return json([composerPull, studioPull]);
  };
  const studioNoteUrl = "https://github.com/loftwah/composer-media-studio/issues/11#issuecomment-7343295445";
  const verificationScope = "The deployed consent route required sign-in. A signed-in production consent replay remains open.";
  const studioNote = {
    id: 7343295445,
    author_association: "OWNER",
    body: `## Media Studio MCP project picker · deployed\n\n[#728](https://github.com/loftwah/composer-media-studio/pull/728) is on main at \`${headSha("a")}\`. Worker \`4d1cf0b3-f099-48e0-9fca-12b029d75c51\` serves the [exact live source](https://media.loftwah.com/healthz). The guarded release took 31.0s.`,
  };
  let includeExactStudioNote = true;
  let studioScope = verificationScope;
  responses[`/repos/${repository}/issues/11/comments`] = (url, init) => {
    if (!url.pathname.includes("/composer-media-studio/")) return json([]);
    assert.equal(init.headers.Authorization, undefined);
    assert.equal(url.searchParams.get("since"), "2026-11-16T01:30:00Z");
    const wrongRevision = { ...studioNote, id: studioNote.id + 1, body: studioNote.body.replace(headSha("a"), headSha("b")) };
    const wrongPull = { ...studioNote, id: studioNote.id + 2, body: studioNote.body.replaceAll("728", "702") };
    const wrongAuthor = { ...studioNote, id: studioNote.id + 3, author_association: "MEMBER" };
    if (url.searchParams.get("page") === "2") return json(includeExactStudioNote ? [
      { ...studioNote, body: `${studioNote.body}\n- Verification scope · ${studioScope}` },
    ] : []);
    const last = `https://api.github.com${url.pathname}?per_page=10&page=2`;
    return json([wrongRevision, wrongPull, wrongAuthor], { headers: { link: `<${last}>; rel="last"` } });
  };
  const fixture = fixtureFetch(responses);
  const composer = await readCommandCentre({
    repository: "loftwah/app-composer",
    now: checkedNow,
    fetch: fixture.fetch,
  });
  assert.equal(composer.selected, "loftwah/app-composer");
  assert.equal(composer.repositories.length, commandCentreRepositories.length);

  const studio = await readCommandCentre({
    repository: "loftwah/composer-media-studio",
    token: "fixture-studio-integration-token",
    now: checkedNow,
    fetch: fixture.fetch,
  });
  assert.equal(studio.selected, "loftwah/composer-media-studio");
  assert.equal(studio.repo.repository, "loftwah/composer-media-studio");
  assert.equal(studio.cached, false);
  assert.equal(studio.repo.liveIdentity.mergedPullRequest?.number, 728);
  assert.deepEqual(studio.repo.liveIdentity.receipt, { url: studioNoteUrl, stage: "deployed", issues: [11], verificationScope });
  const { CommandCentreBoard: board } = await loadCommandCentrePage(t);
  const studioDelivery = renderBoard(board, studio, "delivery");
  assert.match(studioDelivery, /https:\/\/github\.com\/loftwah\/composer-media-studio\/pull\/728/);
  assert.doesNotMatch(studioDelivery, /https:\/\/github\.com\/loftwah\/app-composer\/(?:pull\/1653|issues\/11)"/);
  const studioUnderstanding = renderBoard(board, studio, "understanding");
  assert.match(studioUnderstanding, /Media Studio helps creators organise source media/);
  assert.ok(studioUnderstanding.includes(`Deployment recorded. ${verificationScope}`));
  assert.ok(studioUnderstanding.includes(`href="${studioNoteUrl}"`));
  assert.doesNotMatch(studioUnderstanding, /Current focus decision|Open the focus decision/);
  assert.doesNotMatch(studioUnderstanding, /Correct or request evidence/);
  assert.match(renderBoard(board, { ...studio, canFileProjectFeedback: true }, "understanding"), /Correct or request evidence/);
  assert.doesNotMatch(studioUnderstanding, /Recent evidence requests/);
  assert.match(renderBoard(board, { ...studio, canFileProjectFeedback: true }, "understanding"), /Recent evidence requests/);
  assert.match(renderBoard(board, { ...composer, canFileProjectFeedback: true }, "understanding"), /Correct or request evidence/);
  assert.match(renderBoard(board, composer, "understanding"), /Portfolio source/);
  assert.ok(
    fixture.calls.some((call) =>
      call.startsWith("/repos/loftwah/composer-media-studio/"),
    ),
    "the selected repository is the one read",
  );
  assert.equal(
    studio.repo.liveIdentity.url,
    "https://media.loftwah.com/build.json",
    "each repository carries its own registered live identity",
  );

  // Switching back within the window serves the first repository's own read.
  const callsBefore = fixture.calls.length;
  const back = await readCommandCentre({
    repository: "loftwah/app-composer",
    now: checkedNow + 1_000,
    fetch: fixture.fetch,
  });
  assert.equal(back.cached, true);
  assert.equal(back.cacheAgeSeconds, 1);
  assert.equal(back.selected, "loftwah/app-composer");
  assert.equal(fixture.calls.length, callsBefore);

  // A repository with no registered live identity says so instead of guessing.
  const liferaft = await readCommandCentre({
    repository: "loftwah/liferaft",
    now: checkedNow,
    fetch: fixture.fetch,
  });
  assert.equal(liferaft.repo.liveIdentity.state, "not-configured");
  assert.match(liferaft.repo.liveIdentity.reason, /No live identity source/);
  assert.ok(
    !fixture.requests.some((entry) => entry.url.includes("liferaft") && entry.url.endsWith("/build.json")),
    "no identity source is invented for a repository without one",
  );

  clearCommandCentreCache();
  studioScope = "<markup>";
  const invalidScope = await readCommandCentre({ repository: "loftwah/composer-media-studio", now: checkedNow, fetch: fixture.fetch });
  assert.deepEqual(invalidScope.repo.liveIdentity.receipt, { url: studioNoteUrl, stage: "deployed", issues: [11] });
  assert.match(renderBoard(board, invalidScope, "understanding"), /A live behaviour check is unconfirmed here/);

  clearCommandCentreCache();
  includeExactStudioNote = false;
  const missingStudioNote = await readCommandCentre({ repository: "loftwah/composer-media-studio", now: checkedNow, fetch: fixture.fetch });
  assert.equal(missingStudioNote.repo.liveIdentity.receipt, undefined);
  assert.match(renderBoard(board, missingStudioNote, "understanding"), /Read Studio’s MCP release notes/);
});

test("the agent evidence packet coalesces narrow public reads independently of the dashboard cache", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  const repositoryPath = `/repos/${repository}`;
  const metadata = responses[repositoryPath];
  responses[repositoryPath] = async (url) => {
    const result = await metadata().json();
    const selected = url.pathname.slice("/repos/".length);
    return json({ ...result, full_name: selected, html_url: `https://github.com/${selected}` });
  };
  const fixture = fixtureFetch(responses);
  const pending = readProjectEvidence(fixture.fetch);
  assert.equal(readProjectEvidence(fixture.fetch), pending);
  const records = await pending;
  assert.deepEqual(records.map((entry) => entry.repository), [repository, "loftwah/composer-media-studio"]);
  const reads = fixture.requests.filter(({ url }) => url.startsWith("https://api.github.com/"));
  assert.ok(reads.length > 0 && reads.length <= 10);
  assert.ok(reads.every(({ authorisation }) => authorisation === null));
  assert.ok(reads.every(({ url }) => /^\/repos\/loftwah\/(app-composer|composer-media-studio)(\/commits(?:\/[a-f0-9]{40}\/pulls)?|\/issues\/11\/comments)?$/.test(new URL(url).pathname)));

  await readCommandCentre({ repository, token: "fixture-dashboard-token", now: checkedNow, fetch: fixture.fetch });
  const afterDashboard = fixture.calls.length;
  assert.equal(await readProjectEvidence(fixture.fetch), records);
  assert.equal(fixture.calls.length, afterDashboard);
  clearCommandCentreCache();
});

test("scoped project evidence keeps the registered live source during a temporary GitHub failure", async () => {
  const base = baseResponses();
  const revision = headSha("a");
  for (const failure of [
    () => json(null, { status: 429 }),
    () => json(null, { status: 503 }),
    () => json(null, { status: 403, headers: { "Retry-After": "60" } }),
    () => { throw new TypeError("connection interrupted"); },
  ]) {
    clearCommandCentreCache();
    const entered = [];
    const fetcher = async (input, init) => {
      const url = new URL(input);
      entered.push(url);
      assert.equal(new Headers(init?.headers).get("authorization"), null);
      if (url.pathname === `/repos/${repository}`) return failure();
      if (url.origin === "https://app-composer.loftwah.workers.dev" && url.pathname === "/build.json")
        return json({ commit: revision });
      return json(null, { status: 404 });
    };
    const [project] = await readProjectEvidence(fetcher);
    assert.equal(project.repository, repository);
    assert.equal(project.liveIdentity.state, "ok");
    assert.equal(project.liveIdentity.revision, revision);
    assert.equal(project.liveIdentity.matchesDefaultBranch, null);
    assert.equal(project.liveIdentity.receipt, undefined);
    assert.equal(project.receiptHistory.state, "unknown");
    assert.equal(project.githubUnavailableReason, project.receiptHistory.reason);
    assert.equal(entered.filter(url => url.hostname === "api.github.com" &&
      url.pathname.startsWith(`/repos/${repository}`)).length, 1);
  }

  clearCommandCentreCache();
  const metadata = await base[`/repos/${repository}`]().json();
  for (const response of [json({ ...metadata, private: true }), json(null, { status: 404 })]) {
    clearCommandCentreCache();
    let composerHostReads = 0;
    const [project] = await readProjectEvidence(async input => {
      const url = new URL(input);
      if (url.hostname === "app-composer.loftwah.workers.dev") composerHostReads++;
      return url.pathname === `/repos/${repository}` ? response : json(null, { status: 404 });
    });
    assert.equal(project.liveIdentity.state, "unknown");
    assert.equal(composerHostReads, 0);
  }
  clearCommandCentreCache();
});

test("a malformed pull-request payload keeps the count and refuses the detail", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  // GitHub's issues list can carry pull-request numbers, but a pull payload
  // without a title, URL or head cannot be presented as a reviewed change.
  responses[`/repos/${repository}/pulls`] = () =>
    json([{ number: 700 }, { number: 701 }]);
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(responses).fetch,
  });
  commandCentreReport.parse(report);
  assert.equal(report.repo.pullRequests.state, "ok");
  assert.equal(report.repo.pullRequests.value, 2);
  assert.equal(report.repo.openPullRequests.state, "unknown");
  assert.match(
    report.repo.openPullRequests.reason,
    /unexpected response shape/i,
  );
  assert.equal(report.repo.complete, false);
});

test("a missing, unreachable or malformed build.json is unknown with the reason", async () => {
  clearCommandCentreCache();
  const missing = baseResponses();
  missing["/build.json"] = () => json({ message: "Not Found" }, { status: 404 });
  const missingReport = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(missing).fetch,
  });
  commandCentreReport.parse(missingReport);
  assert.equal(missingReport.repo.liveIdentity.state, "unknown");
  assert.match(missingReport.repo.liveIdentity.reason, /HTTP 404/);
  assert.equal(missingReport.repo.complete, false);

  clearCommandCentreCache();
  const unreachable = baseResponses();
  const baseFixture = fixtureFetch(unreachable);
  const unreachableReport = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: async (url, init) => {
      if (String(url).endsWith("/build.json"))
        throw new TypeError("fetch failed");
      return baseFixture.fetch(url, init);
    },
  });
  assert.equal(unreachableReport.repo.liveIdentity.state, "unknown");
  assert.match(unreachableReport.repo.liveIdentity.reason, /could not be reached/);

  clearCommandCentreCache();
  const malformed = baseResponses();
  malformed["/build.json"] = () => json({ revision: "not-a-revision" });
  const malformedReport = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(malformed).fetch,
  });
  assert.equal(malformedReport.repo.liveIdentity.state, "unknown");
  assert.match(
    malformedReport.repo.liveIdentity.reason,
    /did not return a readable identity/,
  );
  assert.equal(
    malformedReport.repo.commit.state,
    "ok",
    "a bad identity read never hides the confirmed commit",
  );
});

test("a live revision that differs from the default branch is a mismatch, not a pass", async (t) => {
  clearCommandCentreCache();
  const responses = baseResponses();
  responses["/build.json"] = () => buildIdentity("d");
  const livePullsPath = `/repos/${repository}/commits/${headSha("d")}/pulls`;
  const mainPull = (await responses[`/repos/${repository}/commits/${headSha("a")}/pulls`]().json())[0];
  const livePull = { ...mainPull, number: 1620, merge_commit_sha: headSha("d") };
  const unrelated = [
    mainPull,
    { ...livePull, number: 1621, merged_at: null, state: "open" },
    { ...livePull, number: 1622, base: { ...livePull.base, ref: "preview" } },
    { ...livePull, number: 1623, base: { ...livePull.base, repo: { full_name: "other-owner/other-project" } } },
  ];
  responses[livePullsPath] = () => json([...unrelated, livePull]);
  const comparisonPath = `/repos/${repository}/compare/${headSha("d")}...${headSha("a")}`;
  const pendingChange = { sha: headSha("a"), commit: { message: "Explain agent setup <draft>\n\nBody stays in GitHub" } };
  const comparisonRecord = {
    html_url: `https://github.com/${repository}/compare/${headSha("d")}...${headSha("a")}`,
    status: "ahead", ahead_by: 1, behind_by: 0,
    base_commit: { sha: headSha("d") },
    merge_base_commit: { sha: headSha("d") },
    commits: [pendingChange],
    files: [{ filename: "docs/agent-connect.md" }],
  };
  responses[comparisonPath] = (url) => {
    assert.equal(url.searchParams.get("per_page"), "5");
    return json(comparisonRecord);
  };
  const fixture = fixtureFetch(responses);
  const read = () => readCommandCentre({ repository, now: checkedNow, fetch: fixture.fetch });
  const report = await read();
  commandCentreReport.parse(report);
  assert.equal(report.repo.liveIdentity.state, "ok");
  assert.equal(report.repo.liveIdentity.revision, headSha("d"));
  assert.equal(report.repo.liveIdentity.defaultBranchCommit, headSha("a"));
  assert.equal(report.repo.liveIdentity.matchesDefaultBranch, false);
  assert.equal(report.repo.liveIdentity.mergedPullRequest.number, 1620);
  assert.deepEqual(report.repo.liveIdentity.branchDifference, {
    ahead: 1,
    behind: 0,
    paths: ["docs/agent-connect.md"],
    commits: [{ sha: headSha("a"), subject: "Explain agent setup <draft>" }],
  });
  const { CommandCentreBoard: board } = await loadCommandCentrePage(t);
  const comparison = `https://github.com/${repository}/compare/${headSha("d")}..${headSha("a")}`;
  for (const view of ["understanding", "delivery"]) {
    const html = renderBoard(board, report, view);
    assert.ok(html.includes(`href="${comparison}"`), view);
    assert.ok(html.includes(`href="https://github.com/${repository}/commit/${headSha("a")}"`), view);
    assert.match(html, /The default branch is 1 commit ahead of production/);
    assert.match(html, /docs\/agent-connect\.md/);
    assert.ok(html.includes(`href="https://github.com/${repository}/commit/${headSha("a")}">Explain agent setup &lt;draft&gt;`), view);
    assert.doesNotMatch(html, /Body stays in GitHub/);
  }
  assert.ok(fixture.calls.includes(livePullsPath + "?per_page=10"));
  assert.ok(!fixture.calls.some((path) => path.includes(headSha("a") + "/pulls")));
  // The mismatch does not change issue, pull-request or release state.
  assert.equal(report.repo.issues.count.value, 6);
  assert.equal(report.repo.pullRequests.value, 2);
  assert.equal(report.repo.release.latest.tag, "v1.2.0");

  clearCommandCentreCache();
  responses[livePullsPath] = () => json(unrelated);
  assert.equal((await read()).repo.liveIdentity.mergedPullRequest, null);

  clearCommandCentreCache();
  responses[livePullsPath] = () => json({}, { status: 503 });
  const partial = await read();
  assert.equal(partial.repo.liveIdentity.state, "ok");
  assert.equal(partial.repo.liveIdentity.mergedPullRequest, null);

  clearCommandCentreCache();
  responses[comparisonPath] = () => json({
    ...comparisonRecord,
    ahead_by: 6,
    commits: ["1", "2", "3", "4", "5"].map((digit) => ({ ...pendingChange, sha: headSha(digit) })),
  });
  const bounded = await read();
  assert.equal(bounded.repo.liveIdentity.branchDifference.commits.length, 5);
  assert.match(renderBoard(board, bounded, "delivery"), /Showing the first 5 commits/);

  clearCommandCentreCache();
  responses[comparisonPath] = () => json({
    ...comparisonRecord,
    commits: [{ ...pendingChange, sha: headSha("f") }],
  });
  const wrongTip = await read();
  assert.equal(wrongTip.repo.liveIdentity.branchDifference.ahead, 1);
  assert.equal(wrongTip.repo.liveIdentity.branchDifference.commits, undefined);
  assert.doesNotMatch(renderBoard(board, wrongTip, "understanding"), /Commits on the default branch since production/);

  clearCommandCentreCache();
  responses[comparisonPath] = () => json({
    ...comparisonRecord,
    status: "diverged", ahead_by: 3, behind_by: 2,
    merge_base_commit: { sha: headSha("c") },
  });
  const diverged = await read();
  assert.deepEqual(diverged.repo.liveIdentity.branchDifference, { ahead: 3, behind: 2, paths: [] });
  assert.match(renderBoard(board, diverged, "understanding"), /3 commits only on the default branch and 2 commits only in production/);

  clearCommandCentreCache();
  responses[comparisonPath] = () => json({
    ...comparisonRecord,
    status: "behind", ahead_by: 0, behind_by: 1,
    merge_base_commit: { sha: headSha("a") },
  });
  const behind = await read();
  assert.deepEqual(behind.repo.liveIdentity.branchDifference, { ahead: 0, behind: 1, paths: [] });
  assert.match(renderBoard(board, behind, "delivery"), /Production is 1 commit ahead of the default branch/);

  clearCommandCentreCache();
  responses[comparisonPath] = () => json({ ...comparisonRecord, html_url: "https://github.com/another/project/compare/a...b" });
  const unconfirmed = await read();
  assert.equal(unconfirmed.repo.liveIdentity.branchDifference, null);
  assert.equal(unconfirmed.repo.complete, false);
  assert.match(renderBoard(board, unconfirmed, "understanding"), /GitHub could not confirm the commit counts/);
});

test("the live receipt finds a newer verification on a later comment page in both project views", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  const path = `/repos/${repository}/issues/11/comments`;
  const sha = headSha("a");
  responses["/build.json"] = () => json({ commit: sha, sourceCommittedAt: "2026-11-16T01:15:00Z" });
  const receipt = (id, stage, revision = sha) => ({
    id, author_association: "OWNER",
    created_at: "2026-11-16T01:20:00Z",
    body: [
      `### ${stage} · Fixture`,
      "",
      `- Production serves [source](https://github.com/${repository}/commit/${revision}). [#1596](https://github.com/${repository}/issues/1596) remains open.`,
      "- Verification scope · A fictional public check passed.",
    ].join("\n"),
  });
  const first = receipt(435, "MERGED_TO_MAIN · deployed");
  const verified = receipt(617, "PRODUCTION_VERIFIED");
  responses[path] = (url, init) => {
    assert.equal(init.headers.Authorization, undefined);
    if (url.searchParams.get("per_page") === "20") return json([]);
    assert.equal(url.searchParams.get("since"), "2026-11-16T01:15:00Z");
    const page = url.searchParams.get("page");
    if (page === "8") return json([verified]);
    if (page === "9") return json([receipt(622, "PRODUCTION_VERIFIED", headSha("b")),
      { ...verified, id: 623, author_association: "CONTRIBUTOR" }, receipt(610, "MERGED_TO_MAIN · deployed")]);
    assert.equal(page, null);
    return json([first], { headers: { link: `<https://api.github.com${path}?per_page=10&page=9>; rel="last"` } });
  };
  const fixture = fixtureFetch(responses);
  const known = {
    url: `https://github.com/${repository}/issues/11#issuecomment-${verified.id}`,
    stage: "verified", issues: [1596], verificationScope: "A fictional public check passed.",
  };
  const owner = await readCommandCentre({ repository, token: "fixture-dashboard-token", now: checkedNow, fetch: fixture.fetch });
  assert.deepEqual(owner.repo.liveIdentity.receipt, known);
  const [scoped] = await readProjectEvidence(fixture.fetch);
  assert.deepEqual(scoped.liveIdentity.receipt, known);
  const exact = fixture.requests.filter(({ url }) => {
    const parsed = new URL(url);
    return parsed.pathname === path && parsed.searchParams.get("per_page") === "10";
  });
  assert.deepEqual(exact.map(({ url }) => new URL(url).searchParams.get("page") ?? "1").sort(), ["1", "1", "8", "8", "9", "9"]);

  clearCommandCentreCache();
  const reply = responses[path];
  responses[path] = (url, init) => url.searchParams.has("page") ? json(null, { status: 503 }) : reply(url, init);
  const limited = await readCommandCentre({ repository, now: checkedNow, fetch: fixture.fetch });
  assert.equal(limited.repo.liveIdentity.receipt.stage, "deployed");
  assert.match(limited.repo.liveIdentity.receipt.url, /issuecomment-435$/);

  // Both views already have matching public evidence from release history.
  for (const [exactResult, commentId] of [
    [json(null, { status: 503 }), 617],
    [json([first]), 617],
    [json([receipt(700, "PRODUCTION_VERIFIED")]), 700],
  ]) {
    clearCommandCentreCache();
    responses[path] = (url, init) => {
      assert.equal(init.headers.Authorization, undefined);
      return url.searchParams.get("per_page") === "20"
        ? json([verified, receipt(800, "PRODUCTION_VERIFIED", headSha("b"))])
        : exactResult.clone();
    };
    const expected = { ...known, url: `https://github.com/${repository}/issues/11#issuecomment-${commentId}` };
    const report = await readCommandCentre({ repository, token: "fixture-dashboard-token", now: checkedNow, fetch: fixture.fetch });
    assert.deepEqual(report.repo.liveIdentity.receipt, expected);
    const [scopedFallback] = await readProjectEvidence(fixture.fetch);
    assert.deepEqual(scopedFallback.liveIdentity.receipt, expected);
  }
  clearCommandCentreCache();
});

test("the exact live release receipt excludes unrelated and untrusted issue comments", async (t) => {
  clearCommandCentreCache();
  const responses = baseResponses();
  responses["/build.json"] = () => json({
    commit: headSha("a"), sourceCommittedAt: "2026-11-16T12:15:00+11:00",
  });
  const receipt = {
    id: 7353040893,
    author_association: "OWNER",
    body: [
      "### MERGED_TO_MAIN · deployed, signed-in check open · Recorded change",
      "",
      `- Production serves [source](https://github.com/${repository}/commit/${headSha("a")}) on Worker fixture. [Pub Test](https://github.com/${repository}/issues/1575), [tracking](https://github.com/${repository}/issues/772) and [duplicate](https://github.com/${repository}/issues/1575). [index](https://github.com/${repository}/issues/11). [other project](https://github.com/another/project/issues/856). [comment](https://github.com/${repository}/issues/662#issuecomment-44).`,
      `- Historic notes name [a different issue](https://github.com/${repository}/issues/661).`,
    ].join("\n"),
  };
  const path = `/repos/${repository}/issues/11/comments`;
  const unrelated = [
    { ...receipt, id: 7353040894, author_association: "CONTRIBUTOR" },
    { ...receipt, id: 7353040895, body: receipt.body.replace("MERGED_TO_MAIN · deployed", "DOCS_TOOLING_DONE") },
    { ...receipt, id: 7353040896, body: receipt.body.replace("Production serves", "Earlier production served") },
    { ...receipt, id: 7353040897, body: receipt.body.replace(headSha("a"), headSha("b")) },
    { ...receipt, id: 7353040898, body: receipt.body.replace("- Production serves", "- Earlier report quoted Production serves") },
    { ...receipt, id: 7353040899, body: receipt.body.replace("- Production serves", "```md\n- Production serves") },
  ];
  responses[path] = (url) => {
    if (url.searchParams.get("per_page") === "20") return json([]);
    assert.equal(url.searchParams.get("per_page"), "10");
    assert.equal(url.searchParams.get("since"), "2026-11-16T01:15:00Z");
    return json([receipt, ...unrelated]);
  };
  const fixture = fixtureFetch(responses);
  const read = () => readCommandCentre({ repository, token: "fixture-project-token", now: checkedNow, fetch: fixture.fetch });
  const report = await read();
  const link = `https://github.com/${repository}/issues/11#issuecomment-${receipt.id}`;
  assert.deepEqual(report.repo.liveIdentity.receipt, { url: link, stage: "deployed", issues: [1575, 772] });
  const { CommandCentreBoard: board } = await loadCommandCentrePage(t);
  for (const view of ["understanding", "delivery"]) {
    const html = renderBoard(board, report, view);
    assert.ok(html.includes(`href="${link}">Read this release receipt`));
    assert.match(html, /The receipt records deployment\. A live behaviour check is unconfirmed here\./);
    assert.ok(html.includes(`href="https://github.com/${repository}/issues/1575">#1575`));
    assert.ok(html.includes(`href="https://github.com/${repository}/issues/772">#772`));
    assert.doesNotMatch(html, /another\/project\/issues\/856|issues\/66[12]/);
  }

  clearCommandCentreCache();
  const verificationScope = "The public guide opened Init and copied a fictional draft on phone and desktop. Physical iPhone delivery remains open.";
  const verified = {
    ...receipt,
    id: 7353040900,
    body: receipt.body.replace("MERGED_TO_MAIN · deployed, signed-in check open", "PRODUCTION_VERIFIED")
      .split("\n").toSpliced(3, 0, `- Verification scope · ${verificationScope}`).join("\n"),
  };
  const misleadingHeading = {
    ...verified,
    id: verified.id + 1,
    body: verified.body.replace("PRODUCTION_VERIFIED", "PRODUCTION_VERIFIED?"),
  };
  responses[path] = () => json([verified, ...unrelated, misleadingHeading, receipt]);
  const verifiedReport = await read();
  const verifiedLink = `https://github.com/${repository}/issues/11#issuecomment-${verified.id}`;
  assert.deepEqual(verifiedReport.repo.liveIdentity.receipt, { url: verifiedLink, stage: "verified", issues: [1575, 772], verificationScope });
  for (const view of ["understanding", "delivery"]) {
    const html = renderBoard(board, verifiedReport, view);
    assert.ok(html.includes(`href="${verifiedLink}">Read this release receipt`));
    assert.ok(html.includes(verificationScope));
  }

  for (const body of [
    verified.body.replace("- Verification scope · ", "> - Verification scope · "),
    verified.body.replace(verificationScope, "<markup>"),
    verified.body.replace(verificationScope, "a".repeat(421)),
    verified.body.replace("PRODUCTION_VERIFIED", "MERGED_TO_MAIN · deployed"),
  ]) {
    clearCommandCentreCache();
    responses[path] = () => json([{ ...verified, body }]);
    const report = await read();
    assert.equal(report.repo.liveIdentity.receipt.url, verifiedLink);
    assert.equal(report.repo.liveIdentity.receipt.verificationScope, undefined);
  }

  // If the repository turns private after metadata was read, the same comment
  // request must still be public. An integration credential could read it.
  clearCommandCentreCache();
  responses[path] = (_url, init) => init.headers.Authorization ? json([verified]) : json(null, { status: 404 });
  const privateComments = await read();
  assert.equal(privateComments.repo.liveIdentity.receipt, undefined);
  assert.equal(privateComments.repo.receiptHistory.state, "unknown");
  const receiptRequests = fixture.requests.filter(({ url }) => new URL(url).pathname === path);
  assert.ok(receiptRequests.some(({ url }) => new URL(url).searchParams.get("per_page") === "10"));
  assert.ok(receiptRequests.some(({ url }) => new URL(url).searchParams.get("per_page") === "20"));
  assert.ok(receiptRequests.every(({ authorisation }) => authorisation === null));

  clearCommandCentreCache();
  responses[path] = () => json(unrelated);
  const partial = await read();
  assert.equal(partial.repo.liveIdentity.state, "ok");
  assert.equal(partial.repo.liveIdentity.receipt, undefined);
  for (const view of ["understanding", "delivery"]) {
    const html = renderBoard(board, partial, view);
    assert.match(html, /Read the release receipts/);
    assert.match(html, /No release receipt for this exact revision was found in the available records\./);
  }
});

test("release history fills a short newest page from one preceding page", async (t) => {
  clearCommandCentreCache();
  const responses = baseResponses();
  const path = `/repos/${repository}/issues/11/comments`;
  const receipt = (id, revision, stage, title) => ({
    id, author_association: "OWNER", created_at: "2026-11-15T03:00:00Z",
    body: `### ${stage} · ${title}\n\n- Production serves [source](https://github.com/${repository}/commit/${revision})`,
  });
  const older = receipt(90, headSha("c"), "PRODUCTION_VERIFIED", "Prior page release");
  const deployed = receipt(103, headSha("a"), "MERGED_TO_MAIN · deployed", "A fresh change");
  deployed.body = deployed.body.replace("- Production serves", `- App Composer [#42](https://github.com/${repository}/pull/42) is on main. Production serves`);
  deployed.body += ` [Related item](https://github.com/${repository}/issues/1432).`;
  const verified = receipt(104, headSha("b"), "PRODUCTION_VERIFIED", "New behaviour");
  verified.body = verified.body.replace("- Production serves", `- App Composer [#19](https://github.com/${repository}/pull/20) is on main. Production serves`);
  verified.body += "\n- Verification scope · The public sample ran in desktop Chromium.";
  const pages = [];
  const nextUrl = `https://api.github.com${path}?per_page=20&page=3`;
  let earlierStatus = 200;
  responses[path] = (url) => {
    assert.equal(url.searchParams.get("per_page"), "20");
    assert.ok(url.searchParams.has("since"));
    const page = url.searchParams.get("page");
    pages.push(page);
    if (!page) return json([], { headers: { link: `<${nextUrl}>; rel="last"` } });
    if (page === "2") return json([older, { ...verified, id: 102 }, deployed], { status: earlierStatus });
    return json([verified, { ...verified, id: 105, author_association: "MEMBER" }]);
  };
  const fixture = fixtureFetch(responses);
  const read = () => readCommandCentre({ repository, token: "fixture-project-token", now: checkedNow, fetch: fixture.fetch });
  const report = await read();
  assert.deepEqual(pages, [null, "3", "2"]);
  const receiptRequests = fixture.requests.filter(({ url }) => new URL(url).pathname === path);
  assert.equal(receiptRequests.length, 3);
  assert.ok(receiptRequests.every(({ authorisation }) => authorisation === null));
  assert.equal(report.repo.receiptHistory.state, "ok");
  assert.equal(report.repo.receiptHistory.items[0].pullRequestNumber, undefined);
  assert.equal(report.repo.receiptHistory.items[0].verificationScope, "The public sample ran in desktop Chromium.");
  assert.deepEqual(report.repo.receiptHistory.items.map(({stage,title}) => [stage,title]), [
    ["verified", "New behaviour"], ["deployed", "A fresh change"], ["verified", "Prior page release"],
  ]);
  const issue = report.repo.plan.items[0];
  const relevant = projectHandoffBrief(report.repo, { ...issue, number: 1432 });
  assert.match(relevant, /loftwah\/app-composer #1432/);
  assert.match(relevant, /Spin is a Maestro mini app/);
  const mounted = projectHandoffBrief({ ...report.repo, repository: "loftwah/app-composer-showcase" }, 4);
  assert.match(mounted, /check-project-release.mjs showcase/);
  assert.ok(mounted.includes("https://composer.loftwah.com/showcase/build.json"));
  assert.ok(mounted.includes("https://showcase.loftwah.com/build.json"));
  assert.doesNotMatch(mounted, /Spin is a Maestro/);
  assert.match(relevant, /"linkedChanges":/);
  assert.match(relevant, /"latestMatchingRelease": \{[^]*"url": "https:\/\/github.com\/loftwah\/app-composer\/issues\/11#issuecomment-103",[^]*"stage": "deployed"/);
  assert.match(relevant, /"pullRequest": "https:\/\/github.com\/loftwah\/app-composer\/pull\/42"/);
  assert.doesNotMatch(relevant, /issuecomment-104/);
  // A bookmarked number can outlive the sampled open issue and its PR.
  const returned = projectHandoffBrief(report.repo, 1432);
  assert.match(returned, /Verify loftwah\/app-composer #1432 on GitHub first/);
  assert.match(returned, /"status": "unconfirmed"/);
  assert.match(returned, /app-composer\/issues\/1432"/);
  assert.match(returned, /issuecomment-103/);
  assert.match(returned, /repo=loftwah%2Fapp-composer&view=map&station=handoff&issue=1432/);
  assert.doesNotMatch(returned, /"linkedChanges"|"blockers"|issuecomment-104/);
  assert.doesNotMatch(projectHandoffBrief(report.repo, 98765), /issuecomment-/);
  for (const number of [0, -1, 2.5, 100000000, NaN]) assert.throws(() => projectHandoffBrief(report.repo, number));
  assert.doesNotMatch(projectHandoffBrief(report.repo, { ...issue, number: 1_234_567 }), /"latestMatchingRelease"|issuecomment-/);
  const { CommandCentreBoard: board } = await loadCommandCentrePage(t);
  const html = renderBoard(board, report, "understanding");
  assert.match(html, /issuecomment-104">New behaviour/);
  assert.match(html, /issuecomment-103">A fresh change/);
  assert.match(html, /Currently serving/);
  assert.ok(html.includes(`https://github.com/${repository}/compare/${headSha("b")}..${headSha("a")}`));
  assert.doesNotMatch(html, /Compare A fresh change with production/);
  const unknownLive = renderBoard(board, { ...report, repo: {
    ...report.repo, liveIdentity: { state: "unknown", reason: "Fixture outage." },
  } }, "understanding");
  assert.match(unknownLive, /issuecomment-104">New behaviour/);
  assert.doesNotMatch(unknownLive, /Compare with production|Currently serving/);
  assert.deepEqual(report.repo.receiptHistory.items.find((entry) => entry.revision === headSha("a")).issues, [1432]);
  assert.match(html, /issues\/1432">#1432/);
  assert.doesNotMatch(html, /issuecomment-105|issuecomment-102/);

  clearCommandCentreCache();
  earlierStatus = 503;
  const partial = await read();
  assert.equal(partial.repo.receiptHistory.state, "ok");
  assert.deepEqual(partial.repo.receiptHistory.items.map(({ title }) => title), ["New behaviour"]);
  assert.equal(partial.repo.complete, false);
  assert.match(renderBoard(board, partial, "understanding"), /The preceding page could not be read/);

  clearCommandCentreCache();
  pages.length = 0;
  responses[path] = (url) => {
    const page = url.searchParams.get("page");
    pages.push(page);
    return page
      ? json([verified])
      : json([older, deployed], { headers: { link: `<${nextUrl.replace("page=3", "page=2")}>; rel="last"` } });
  };
  const reused = await read();
  assert.deepEqual(pages, [null, "2"]);
  assert.equal(reused.repo.receiptHistory.items.length, 3);

  clearCommandCentreCache();
  responses[path] = (url) => url.searchParams.has("page")
    ? json([verified], { headers: { link: `<${nextUrl.replace("page=3", "page=4")}>; rel="next"` } })
    : json([], { headers: { link: `<${nextUrl}>; rel="last"` } });
  const changed = await read();
  assert.deepEqual(changed.repo.receiptHistory.items.map(({ title }) => title), ["New behaviour"]);
  assert.match(changed.repo.receiptHistory.reason, /changed during this read/);

  clearCommandCentreCache();
  responses[path] = () => json([], { headers: { link: `<${nextUrl}>; rel="next"` } });
  const unknown = await read();
  assert.equal(unknown.repo.receiptHistory.state, "unknown");
  assert.match(renderBoard(board, unknown, "understanding"), /did not identify the newest page/);
});

test("release history keeps the latest exact receipt when pagination shifts during the read", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  const path = `/repos/${repository}/issues/11/comments`;
  const receipt = (id, revision, stage, detail) => ({
    id, author_association: "OWNER", created_at: new Date().toISOString(),
    body: [
      `### ${stage} · ${detail}`,
      "",
      `- Production serves [source](https://github.com/${repository}/commit/${revision}).`,
      "- Verification scope · Same-source verification in the saved sample.",
    ].join("\n"),
  });
  const old = receipt(103, headSha("a"), "MERGED_TO_MAIN · deployed", "Initial deployment");
  const checked = receipt(107, headSha("a"), "PRODUCTION_VERIFIED", "Observed live check");
  const other = receipt(106, headSha("b"), "MERGED_TO_MAIN · deployed", "Another deployment");
  const pages = [];
  responses[path] = (url, init) => {
    assert.equal(init.headers.Authorization, undefined);
    assert.equal(url.searchParams.get("per_page"), "20");
    const page = url.searchParams.get("page");
    pages.push(page);
    if (page === "3") return json([other, old]);
    if (page === "2") return json([checked]);
    return json([], { headers: { link: `<https://api.github.com${path}?per_page=20&page=3>; rel="last"` } });
  };
  const fixture = fixtureFetch(responses);
  const history = await readComposerReceiptHistory(fixture.fetch);
  assert.equal(history.state, "ok");
  assert.deepEqual(pages, [null, "3", "2"]);
  assert.deepEqual(history.items.map(({ revision, stage, url }) => [revision, stage, url.split("-").at(-1)]), [
    [headSha("a"), "verified", "107"],
    [headSha("b"), "deployed", "106"],
  ]);
  assert.equal(history.items[0].verificationScope, "Same-source verification in the saved sample.");
  clearCommandCentreCache();
});

test("a freshly merged live commit can be verified directly while its association is missing", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  const association = `/repos/${repository}/commits/${headSha("a")}/pulls`;
  const pull = (await responses[association]().json())[0];
  responses[association] = () => json([]);
  const commits = responses[`/repos/${repository}/commits`];
  responses[`/repos/${repository}/commits`] = async () => {
    const [commit] = await commits().json();
    return json([{ ...commit, commit: { ...commit.commit, message: "Exact source change (#1653)\n\nThis was merged." } }]);
  };
  const pullPath = `/repos/${repository}/pulls/1653`;
  responses[pullPath] = () => json(pull);
  const fixture = fixtureFetch(responses);
  const read = () => readCommandCentre({ repository, now: checkedNow, fetch: fixture.fetch });
  assert.equal((await read()).repo.liveIdentity.mergedPullRequest?.number, 1653);
  assert.ok(fixture.calls.includes(pullPath));

  clearCommandCentreCache();
  responses[pullPath] = () => json({ ...pull, merge_commit_sha: headSha("f") });
  assert.equal((await read()).repo.liveIdentity.mergedPullRequest, null);
});

test("the Projects V2 probe names unavailable states and infers no board", async () => {
  clearCommandCentreCache();
  const token = "fixture-token-1234";
  const read = async (options = {}) => {
    clearCommandCentreCache();
    const fixture = fixtureFetch(baseResponses(), options);
    return readCommandCentre({
      repository,
      token,
      now: checkedNow,
      fetch: fixture.fetch,
    });
  };

  const tokenless = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(baseResponses()).fetch,
  });
  assert.equal(tokenless.repo.projects.state, "unavailable");
  assert.match(tokenless.repo.projects.reason, /No GitHub credential/);

  const unscoped = await read();
  assert.equal(unscoped.repo.projects.state, "unavailable");
  assert.match(unscoped.repo.projects.reason, /reported no token scopes/);

  const reported = await read({
    headers: { "x-oauth-scopes": "gist, read:org, repo, workflow" },
  });
  assert.equal(reported.repo.projects.state, "unavailable");
  assert.match(reported.repo.projects.reason, /no project scope/);
  assert.match(reported.repo.projects.reason, /gist, read:org, repo, workflow/);

  const capable = await read({ headers: { "x-oauth-scopes": "repo, project" } });
  assert.equal(capable.repo.projects.state, "credential-capable");
  assert.match(capable.repo.projects.reason, /GraphQL/);
  assert.match(capable.repo.projects.reason, /no board, field or item/i);
});

test("contract helpers keep pull requests, reasons and releases honest", () => {
  assert.equal(pullRequestCountFromPage(null, []), 0);
  assert.equal(pullRequestCountFromPage(null, [{ number: 1 }]), 1);
  assert.equal(pullRequestCountFromPage(linkHeader(7), [{ number: 1 }]), 7);
  assert.equal(
    pullRequestCountFromPage("<https://api.github.com/x?page=2>; rel=next", [
      { number: 1 },
    ]),
    null,
    "an unreadable Link header is unknown, not one",
  );
  assert.equal(openIssueCount(9, 3), 6);
  assert.equal(openIssueCount(2, 3), null, "a nonsensical split is unknown");

  // A bounded list counts from the Link header, or from the page when it is the
  // whole list. An unreadable header is unknown, never a guess.
  assert.equal(pullRequestCountFromList(null, []), 0);
  assert.equal(pullRequestCountFromList(null, [{ number: 1 }, { number: 2 }]), 2);
  assert.equal(pullRequestCountFromList(linkHeader(7), [{ number: 1 }]), 7);
  assert.equal(
    pullRequestCountFromList("<https://api.github.com/x?page=2>; rel=next", []),
    null,
  );

  // Check state never turns a missing or unrecognised result into a pass.
  const head = headSha("b");
  assert.deepEqual(
    combineCheckState({
      legacy: { state: "pending", total: 0 },
      runs: [],
      headSha: head,
    }).value,
    "none",
    "no check result is none, not success",
  );
  assert.equal(
    combineCheckState({
      legacy: { state: "success", total: 2 },
      runs: [],
      headSha: head,
    }).value,
    "success",
  );
  assert.equal(
    combineCheckState({
      legacy: { state: "pending", total: 1 },
      runs: [],
      headSha: head,
    }).value,
    "pending",
    "a legacy pending status with a real count is pending",
  );
  assert.equal(
    combineCheckState({
      legacy: { state: "error", total: 1 },
      runs: [],
      headSha: head,
    }).value,
    "failure",
    "an error status is a failure",
  );
  assert.equal(
    combineCheckState({
      legacy: { state: "success", total: 1 },
      runs: [
        { status: "completed", conclusion: "success", headSha: head },
        { status: "in_progress", conclusion: null, headSha: head },
      ],
      headSha: head,
    }).value,
    "pending",
  );
  assert.equal(
    combineCheckState({
      legacy: { state: "success", total: 1 },
      runs: [
        { status: "completed", conclusion: "cancelled", headSha: head },
      ],
      headSha: head,
    }).value,
    "failure",
  );
  assert.equal(
    combineCheckState({
      legacy: { state: "success", total: 1 },
      runs: [
        { status: "completed", conclusion: "success", headSha: headSha("c") },
      ],
      headSha: head,
    }).value,
    "stale",
    "a check run for another commit is stale",
  );
  assert.equal(
    combineCheckState({
      legacy: { state: "success", total: 1 },
      runs: [
        { status: "completed", conclusion: "indeterminate", headSha: head },
      ],
      headSha: head,
    }).value,
    "unknown",
    "an unrecognised conclusion is not a pass",
  );
  assert.equal(
    combineCheckState({
      legacy: { state: "success", total: 1 },
      runs: [{ status: "completed", conclusion: "success", headSha: head }],
      runTotal: 101,
      headSha: head,
    }).value,
    "unknown",
    "a truncated check-run page is not a pass",
  );

  // Reviews are the latest submitted state per reviewer, with pending reviews
  // ignored and branch protection never read.
  assert.deepEqual(
    mapReviewDecision(
      [
        {
          state: "CHANGES_REQUESTED",
          login: "reviewer-a",
          submittedAt: "2026-11-16T02:00:00Z",
        },
        {
          state: "APPROVED",
          login: "reviewer-a",
          submittedAt: "2026-11-16T03:00:00Z",
        },
        { state: "PENDING", login: "reviewer-b", submittedAt: null },
      ],
      [],
    ).value,
    "approved",
    "the latest review per reviewer wins",
  );
  assert.equal(
    mapReviewDecision(
      [
        {
          state: "CHANGES_REQUESTED",
          login: "reviewer-a",
          submittedAt: "2026-11-16T02:00:00Z",
        },
      ],
      ["reviewer-b"],
    ).value,
    "changes_requested",
  );
  assert.equal(
    mapReviewDecision([], ["reviewer-b"]).value,
    "review_required",
  );
  assert.equal(mapReviewDecision([], []).value, "none");

  const mapped = mapRecentIssues([
    issue(1, { pull: true }),
    issue(2),
    issue(3),
  ]);
  assert.equal(mapped.items.length, 2);
  assert.equal(mapped.complete, true);
  assert.equal(mapped.scanned, 3);

  assert.equal(normalizeStateReason("completed"), "completed");
  assert.equal(normalizeStateReason("duplicate"), "duplicate");
  assert.equal(normalizeStateReason("reopened"), "reopened");
  assert.equal(normalizeStateReason("not_planned"), "not_planned");
  assert.equal(normalizeStateReason("something-new"), "unknown");
  assert.equal(normalizeStateReason(null), null);

  assert.deepEqual(
    releaseIssueNumbers("Fixes #12, #13 and #12 again."),
    [12, 13],
  );
  assert.equal(
    linkedReleaseFromBody(
      `Merged via https://github.com/${repository}/pull/701`,
    ),
    null,
    "a merged pull request is never a release link",
  );
  const releaseUrl = `https://github.com/${repository}/releases/tag/v1.2.0`;
  assert.deepEqual(linkedReleaseFromBody(`Released in ${releaseUrl}`), {
    tag: "v1.2.0",
    url: releaseUrl,
  });
});

test("check labels stay distinct when nothing ran, a result is stale or a read failed", async (t) => {
  clearCommandCentreCache();
  const responses = baseResponses();
  responses[`/repos/${repository}/pulls`] = () =>
    json([
      pull(710, { title: "No checks yet", updatedAgo: 1, head: "e" }),
      pull(711, { title: "Stale check result", updatedAgo: 2, head: "f" }),
    ]);
  responses[`/repos/${repository}/pulls/710/reviews`] = () => json([]);
  responses[`/repos/${repository}/pulls/711/reviews`] = () => json([]);
  responses[`/repos/${repository}/commits/${headSha("e")}/check-runs`] = () =>
    json({ total_count: 0, check_runs: [] });
  responses[`/repos/${repository}/commits/${headSha("e")}/status`] = () =>
    json({ state: "pending", total_count: 0 });
  responses[`/repos/${repository}/commits/${headSha("f")}/check-runs`] = () =>
    json({
      total_count: 1,
      check_runs: [
        {
          status: "completed",
          conclusion: "success",
          head_sha: headSha("a"),
        },
      ],
    });
  responses[`/repos/${repository}/commits/${headSha("f")}/status`] = () =>
    json({ state: "success", total_count: 1 });
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(responses).fetch,
  });
  commandCentreReport.parse(report);
  const [noChecks, stale] = report.repo.openPullRequests.items;
  const issue = report.repo.plan.items[0];
  const linked = { repository, number: stale.number, url: stale.url, kind: "pull-request", evidence: "url", title: null };
  assert.equal(findIssueOpenPullRequest(report.repo, issue), undefined);
  assert.equal(findIssueOpenPullRequest(report.repo, { ...issue, pullRequests: [
    { ...linked, number: noChecks.number, repository: "loftwah/prints-desktop" }, linked,
  ] }), stale);
  assert.equal(noChecks.review.value, "none");
  assert.equal(noChecks.checks.value, "none");
  assert.match(
    noChecks.checks.detail,
    /No legacy commit status and no check run/,
  );
  assert.equal(stale.checks.value, "stale");
  assert.match(stale.checks.detail, /different commit/);

  const board = (await loadCommandCentrePage(t)).CommandCentreBoard;
  const html = renderBoard(board, report);
  assert.match(html, /No check result/);
  assert.match(html, /Checks stale/);
  assert.match(html, /No review submitted/);
  assert.doesNotMatch(html, /Checks passed/);
  assert.doesNotMatch(html, /Approved by reviewers/);
});

test("a failed check read stays unknown next to a confirmed review", async () => {
  clearCommandCentreCache();
  const responses = baseResponses();
  responses[`/repos/${repository}/commits/${headSha("b")}/check-runs`] = () =>
    json({ message: "Not Found" }, { status: 404 });
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(responses).fetch,
  });
  commandCentreReport.parse(report);
  assert.equal(report.repo.openPullRequests.state, "ok");
  const first = report.repo.openPullRequests.items[0];
  assert.equal(first.checks.state, "unknown");
  assert.match(first.checks.reason, /404/);
  assert.equal(
    first.review.value,
    "changes_requested",
    "a review read still stands on its own",
  );
  assert.equal(report.repo.openPullRequests.items[1].checks.value, "success");
});

test("the route rejects non-creators, writes and target overrides", async () => {
  clearCommandCentreCache();
  const fixture = fixtureFetch(baseResponses());
  const request = (method = "GET") =>
    new Request(
      origin + "/_emdash/api/plugins/composer-stacks/commandCentreRead",
      {
        method,
        headers: { Origin: origin },
      },
    );
  const context = (user, input, method = "GET") => ({
    user,
    input,
    request: request(method),
  });

  await assert.rejects(
    manageCommandCentre(context(undefined, {}), {}, fixture.fetch),
    (error) => error.status === 403,
  );
  await assert.rejects(
    manageCommandCentre(
      context({ id: "fictional-reader", role: 10 }, {}),
      {},
      fixture.fetch,
    ),
    (error) => error.status === 403,
  );
  await assert.rejects(
    manageCommandCentre(
      context({ id: "fictional-owner", role: 50 }, {}, "POST"),
      {},
      fixture.fetch,
    ),
    (error) => error.status === 405,
  );
  await assert.rejects(
    manageCommandCentre(
      context({ id: "fictional-owner", role: 50 }, { repo: "other/repo" }),
      {},
      fixture.fetch,
    ),
    (error) => error.status === 400,
  );
  await assert.rejects(
    manageCommandCentre(
      context(
        { id: "fictional-owner", role: 50 },
        { repo: repository, all: "1" },
      ),
      {},
      fixture.fetch,
    ),
    (error) => error.status === 400,
  );
  await assert.rejects(
    manageCommandCentre(
      {
        user: { id: "fictional-owner", role: 50 },
        input: { repo: repository },
        request: new Request(
          origin + "/_emdash/api/plugins/composer-stacks/commandCentreRead",
          { headers: { Origin: "https://example.invalid" } },
        ),
      },
      {},
      fixture.fetch,
    ),
    (error) => error.status === 403,
  );
});

test("the route reads a real allowlisted selection and never returns the token", async (t) => {
  t.mock.method(Date, "now", () => checkedNow);
  clearCommandCentreCache();
  const body = await manageCommandCentre(
    {
      user: { id: "fictional-owner", role: 50 },
      input: { repo: "loftwah/liferaft" },
      request: new Request(
        origin +
          "/_emdash/api/plugins/composer-stacks/commandCentreRead?repo=loftwah%2Fliferaft",
        { headers: { Origin: origin } },
      ),
    },
    { WOODHOUSE_GITHUB_TOKEN: "fixture-token-1234" },
    async (url, init) => {
      const parsed = new URL(url);
      assert.equal(init.headers.Authorization, "Bearer fixture-token-1234");
      const responses = baseResponses();
      if (parsed.pathname === "/repos/loftwah/liferaft") {
        const response = await responses[`/repos/${repository}`]();
        return json({ ...await response.json(), full_name: "loftwah/liferaft", html_url: "https://github.com/loftwah/liferaft" });
      }
      const replacement = parsed.pathname.replace(
        "loftwah/liferaft",
        repository,
      );
      const handler = responses[replacement];
      assert.ok(handler, "unexpected GitHub request");
      return handler(parsed, init);
    },
  );
  assert.equal(
    body instanceof Response,
    false,
    "the route must return a plain report for EmDash to wrap as data",
  );
  commandCentreReport.parse(body);
  assert.equal(body.canFileProjectFeedback, true);
  assert.equal(body.selected, "loftwah/liferaft");
  assert.equal(body.repo.issues.count.value, 6);
  assert.equal(body.repo.forecast.state, "ok");
  assert.equal(body.repo.liveIdentity.state, "not-configured");
  assert.doesNotMatch(JSON.stringify(body), /fixture-token-1234/);
});

test("the command centre refuses credentialed issue and pull reads when the repository is private", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  const seen = [];
  const { repo } = await readCommandCentre({
    repository,
    token: "fixture-token-1234",
    fetch: async (url, init) => {
      const parsed = new URL(url);
      seen.push(parsed.pathname);
      if (parsed.pathname === "/build.json") {
        assert.equal(init.redirect, "manual");
        assert.equal(init.headers.Authorization, undefined);
        return json({ commit: headSha("a"), app: "app-composer" });
      }
      assert.equal(parsed.pathname, `/repos/${repository}`);
      const response = await baseResponses()[`/repos/${repository}`]();
      return json({ ...await response.json(), private: true });
    },
  });
  assert.deepEqual(seen, [`/repos/${repository}`, "/build.json"]);
  assert.equal(repo.issues.count.state, "unknown");
  assert.equal(repo.openPullRequests.state, "unknown");
  assert.equal(repo.defaultBranch, null);
  assert.equal(repo.liveIdentity.state, "ok");
});

test("direct Project Understanding reads only the selected public project and keeps owner actions scoped", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  const responses = baseResponses();
  responses["/build.json"] = () => json({ commit:headSha("a"), sourceCommittedAt:"2026-11-16T01:15:00Z" });
  const fixture = fixtureFetch(responses);
  const url = origin + "/_emdash/api/plugins/composer-stacks/commandCentreRead";
  const read = (input, headers = {}) => manageCommandCentre({
    request:new Request(url,{headers}), user:{id:"fixture-owner",role:50}, input,
  }, {GITHUB_TOKEN:"fixture-private-token"}, fixture.fetch);
  await assert.rejects(read({repo:"loftwah/liferaft",view:"understanding"}), {code:"INVALID"});
  await assert.rejects(read({repo:repository,view:"everything"}), {code:"INVALID"});
  assert.equal(fixture.calls.length,0);

  const narrow = await read({view:"understanding"});
  assert.equal(narrow.selected,repository);
  assert.equal(narrow.mode,"understanding");
  assert.equal(narrow.canFileProjectFeedback,true);
  assert.equal(narrow.repo.liveIdentity.revision,headSha("a"));
  assert.equal(narrow.repo.liveIdentity.mergedPullRequest.number,1653);
  assert.equal("issues" in narrow.repo,false);
  const narrowCalls = fixture.calls.length;
  assert.equal(narrowCalls,6);
  assert.ok(fixture.requests.every(({url,authorisation})=>
    !authorisation&&!url.includes("/composer-media-studio")&&!url.includes("/liferaft")));
  const existing = await read({repo:repository,view:"understanding"},{Authorization:"Bearer fixture-observer"});
  assert.equal(existing.canFileProjectFeedback,false);
  assert.equal(fixture.calls.length,narrowCalls);
  const full = await read({repo:repository});
  assert.equal(full.repo.issues.count.value,6);
  assert.equal(fixture.calls.length - narrowCalls,18);

  const {CommandCentreBoard:board} = await loadCommandCentrePage(t);
  const understood = renderBoard(board,narrow,"understanding");
  assert.match(understood,/Project understanding|Recent evidence requests/);
  assert.match(understood,/Portfolio source/);
  assert.doesNotMatch(understood,/Partial read|Open pull requests/);
  assert.doesNotMatch(renderBoard(board,narrow,"plan"),/id="cc-understanding-title"|Open pull requests/);

  const portfolio = await readProjectEvidence(fixture.fetch);
  assert.equal(portfolio[0].liveIdentity.revision,narrow.repo.liveIdentity.revision);
  assert.ok(!fixture.calls.slice(narrowCalls + 18).some(path=>path.startsWith("/repos/"+repository)));
});

test("public build freshness is independent of cached GitHub evidence", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  let now = checkedNow;
  t.mock.method(Date,"now",()=>now);
  const responses = baseResponses();
  let version = "a";
  let offline = false;
  let privateRepo = false;
  const metadata = responses[`/repos/${repository}`];
  responses[`/repos/${repository}`] = async () =>
    json({ ...await metadata().json(), private:privateRepo });
  responses["/build.json"] = () => offline
    ? json(null,{status:503})
    : json({ app:"app-composer", commit:headSha(version), sourceCommittedAt:"2026-11-16T01:15:00Z" });
  responses[`/repos/${repository}/commits`] = () => json([{
    sha:headSha(version),html_url:`https://github.com/${repository}/commit/${headSha(version)}`,
    commit:{committer:{date:"2026-11-16T01:15:00Z"}},
  }]);
  responses[`/repos/${repository}/commits/${headSha("b")}/pulls`] = () => json([]);
  const fixture=fixtureFetch(responses);
  const url=origin+"/_emdash/api/plugins/composer-stacks/commandCentreRead";
  const read=()=>manageCommandCentre({
    request:new Request(url),user:{id:"fixture-owner",role:50},input:{repo:repository,view:"understanding"},
  },{},fixture.fetch);
  const first=await read();
  const firstCount=fixture.calls.length;
  assert.equal(firstCount,6);
  now+=54_000;
  assert.deepEqual(await read(),first);
  assert.equal(fixture.calls.length,firstCount);

  now+=1_000;
  const [same,alsoSame]=await Promise.all([read(),read()]);
  assert.deepEqual(same,alsoSame);
  assert.deepEqual(fixture.calls.slice(firstCount),["/build.json"]);
  assert.equal(same.fetchedAt,first.fetchedAt);
  assert.equal(same.repo.liveIdentity.fetchedAt,new Date(now).toISOString());
  assert.equal(same.repo.liveIdentity.mergedPullRequest.number,1653);

  version="b";
  now+=55_000;
  const limit=fixture.calls.length;
  const changed=await read();
  assert.equal(changed.repo.liveIdentity.revision,headSha("b"));
  assert.equal(changed.repo.liveIdentity.matchesDefaultBranch,true);
  assert.equal(changed.repo.liveIdentity.mergedPullRequest,null);
  assert.equal(changed.fetchedAt,new Date(now).toISOString());
  assert.equal(fixture.calls.slice(limit).filter(path=>path==="/build.json").length,1);
  const [scoped]=await readProjectEvidence(fixture.fetch);
  assert.equal(scoped.liveIdentity.revision,headSha("b"));

  now+=55_000;
  offline=true;
  const unavailable=await read();
  assert.equal(unavailable.repo.liveIdentity.state,"unknown");
  assert.match(unavailable.repo.liveIdentity.reason,/HTTP 503/);
  now+=55_000;
  offline=false;
  privateRepo=true;
  version="c";
  const before=fixture.calls.length;
  const hidden=await read();
  assert.equal(hidden.repo.liveIdentity.state,"unknown");
  assert.match(hidden.repo.liveIdentity.reason,/no longer confirms/);
  assert.deepEqual(fixture.calls.slice(before),["/build.json",`/repos/${repository}`]);
});

test("a fresh public build picks up its release receipt after deployment", async (t) => {
  clearCommandCentreCache();
  t.after(clearCommandCentreCache);
  let now = checkedNow;
  t.mock.method(Date, "now", () => now);
  const responses = baseResponses();
  const revision = headSha("a");
  const publishedAt = new Date(now - 30_000).toISOString();
  let filed = false;
  responses["/build.json"] = () => json({ commit: revision, sourceCommittedAt: publishedAt });
  const commentsPath = `/repos/${repository}/issues/11/comments`;
  responses[commentsPath] = () => json(filed ? [{
    id: 7353040893, author_association: "OWNER", created_at: new Date(now).toISOString(),
    body: `### PRODUCTION_VERIFIED · Current change\n\n- Production serves [source](https://github.com/${repository}/commit/${revision}). [Project Understanding](https://github.com/${repository}/issues/1596) remains open.\n- Verification scope · Checked the affected behaviour.`,
  }] : []);
  const fixture = fixtureFetch(responses);
  const url = origin + "/_emdash/api/plugins/composer-stacks/commandCentreRead";
  const read = () => manageCommandCentre({
    request: new Request(url), user: { id: "fixture-owner", role: 50 },
    input: { repo: repository, view: "understanding" },
  }, {}, fixture.fetch);

  const first = await read();
  assert.equal(first.repo.liveIdentity.receipt, undefined);
  const before = fixture.calls.length;
  filed = true;
  now += 55_000;
  const [updated, duplicate] = await Promise.all([read(), read()]);
  assert.deepEqual(updated, duplicate);
  assert.equal(updated.fetchedAt, first.fetchedAt);
  assert.deepEqual(updated.repo.liveIdentity.receipt, {
    url: `https://github.com/${repository}/issues/11#issuecomment-7353040893`,
    stage: "verified", issues: [1596], verificationScope: "Checked the affected behaviour.",
  });
  assert.equal(updated.repo.receiptHistory.items[0].revision, revision);
  assert.deepEqual(fixture.calls.slice(before).map((path) => path.split("?")[0]),
    ["/build.json", `/repos/${repository}`, commentsPath]);

  const [scoped] = await readProjectEvidence(fixture.fetch);
  assert.deepEqual(scoped.liveIdentity.receipt, updated.repo.liveIdentity.receipt);
  const after = fixture.calls.length;
  now += 55_000;
  assert.deepEqual((await read()).repo.liveIdentity.receipt, updated.repo.liveIdentity.receipt);
  assert.deepEqual(fixture.calls.slice(after), ["/build.json"]);

  const { CommandCentreBoard: board } = await loadCommandCentrePage(t);
  assert.match(renderBoard(board, updated, "understanding"), /7353040893">Read this release receipt/);
  assert.match(renderBoard(board, updated, "understanding"), /Checked the affected behaviour/);

  clearCommandCentreCache();
  const metadata = responses[`/repos/${repository}`];
  filed = false;
  assert.equal((await read()).repo.liveIdentity.receipt, undefined);
  responses[`/repos/${repository}`] = async () => json({ ...await metadata().json(), private: true });
  const beforePrivate = fixture.calls.length;
  now += 55_000;
  const hidden = await read();
  assert.equal(hidden.repo.liveIdentity.state, "unknown");
  assert.deepEqual(fixture.calls.slice(beforePrivate), ["/build.json", `/repos/${repository}`]);

  clearCommandCentreCache();
  responses[`/repos/${repository}`] = metadata;
  responses["/build.json"] = () => json({ commit: headSha("b"), sourceCommittedAt: ago(1) });
  responses[`/repos/${repository}/commits/${headSha("b")}/pulls`] = () => json([]);
  await read();
  responses["/build.json"] = () => json({ commit: revision, sourceCommittedAt: ago(1) });
  now += 55_000;
  assert.equal((await read()).repo.liveIdentity.receipt, undefined);
  filed = true;
  now += 55_000;
  const restored = await read();
  assert.equal(restored.repo.liveIdentity.receipt.url, updated.repo.liveIdentity.receipt.url);
});

test("page registration uses the creator permission and the page map", () => {
  const definition = creatorPlugin("fictional-admin-entry", {});
  const page = definition.admin.pages.find(
    (entry) => entry.path === "/command-centre",
  );
  assert.deepEqual(page, {
    path: "/command-centre",
    label: "Command centre",
    icon: "chart",
    group: "Projects",
  });
  assert.deepEqual(definition.admin.widgets, [{
    id: "activity-journal",
    title: "Composer activity",
    size: "full",
  }]);
  const route = definition.routes.commandCentreRead;
  assert.deepEqual(route.methods, ["GET"]);
  assert.equal(route.permission, "content:read_drafts");
  assert.equal(definition.routes.commandCentreWrite, undefined);
});

test("the page request sends X-EmDash-Request and unwraps the data envelope", async (t) => {
  const { report } = await readNormal();
  const { loadCommandCentre } = await loadCommandCentrePage(t);
  const realFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push({ url: String(url), headers: new Headers(init?.headers) });
    return Response.json({ success: true, data: report });
  };
  try {
    const loaded = await loadCommandCentre(
      repository,
      new AbortController().signal,
    );
    assert.equal(seen.length, 1);
    assert.equal(
      seen[0].url,
      "/_emdash/api/plugins/composer-stacks/commandCentreRead?repo=loftwah%2Fapp-composer",
    );
    assert.equal(seen[0].headers.get("X-EmDash-Request"), "1");
    assert.equal(loaded.selected, repository);
    assert.equal(loaded.repo.issues.count.value, 6);
    assert.equal(loaded.source.id, "github");

    // The production defect returned `{ success: true, data: {} }`. The page
    // must reject that empty payload instead of rendering an empty report.
    globalThis.fetch = async () => Response.json({ success: true, data: {} });
    await assert.rejects(
      loadCommandCentre(repository, new AbortController().signal),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the portfolio context API uses the same public-safe inventory and no provider reads", async () => {
  const url = origin + "/_emdash/api/plugins/composer-stacks/commandCentreRead";
  const unusedFetch = () => { throw new Error("Inventory must not request GitHub"); };
  const read = (input, role = 20) => manageCommandCentre({
    request: new Request(url), user: { id: "fictional-creator", role }, input,
  }, {}, unusedFetch);
  const all = await read({ view: "portfolio" });
  assert.equal(all.version, "composer.project-context/1");
  assert.deepEqual(all.projects, projectMapInventory);
  assert.match(all.maestro.focusDecision, /composer-priority-focus$/);
  const miniApps = all.projects.filter(project => project.role === "mini-app");
  assert.deepEqual(miniApps.map(project => project.id).sort(), [
    "carry-forward", "dock-drop", "guestbook", "hello", "launch-kit", "ldraw",
    "link-check", "paperwork", "showcase", "spin", "top-nine",
  ]);
  const spin = (await read({ view: "portfolio", project: "spin" })).projects[0];
  assert.equal(spin.sourceRepository, "loftwah/app-composer");
  assert.equal(spin.delivery, "composer");
  assert.equal(spin.repository, undefined, "avoid a second GitHub picker for the same source");
  assert.deepEqual(miniApps.filter(project => project.mount).map(project => project.id).sort(), ["guestbook", "showcase"]);
  assert.ok(miniApps.every(project => project.sourceRepository && project.delivery));
  for (const id of ["fighter", "loftwahfm"]) {
    const project = all.projects.find(project => project.id === id);
    assert.equal(project.role, "portfolio");
    assert.equal(project.lifecycle, "active");
    assert.equal(project.sourceRepository, undefined);
  }
  const bubbles = await read({ view: "portfolio", project: "bubbles" });
  assert.equal(bubbles.projects[0].repository, undefined);
  assert.equal(bubbles.projects[0].id, "bubbles");
  assert.ok(bubbles.projects[0].snapshot.source);
  await assert.rejects(read({ view: "portfolio", project: "foreign-project" }), { code: "INVALID" });
  await assert.rejects(read({ view: "portfolio", repo: "someone/private" }), { code: "INVALID" });
  await assert.rejects(read({ view: "portfolio" }, 10), { code: "FORBIDDEN" });
});

test("the Pulse board keeps the existing counts, tabs and empty state", async (t) => {
  const { report } = await readNormal();
  const board = (await loadCommandCentrePage(t)).CommandCentreBoard;

  const html = renderBoard(board, report);
  assert.match(html, /Command centre|Open issues/);
  assert.match(html, /Open issues/);
  assert.match(html, /Open pull requests/);
  assert.match(html, /<summary>Project understanding<\/summary>/);
  assert.match(html, /<summary>Source details<\/summary>/);
  const { projectHref, ProjectPicker } = await loadCommandCentrePage(t);
  const studio = projectMapInventory.find(({ id }) => id === "media-studio");
  assert.match(projectHref(studio, "plan"), /repo=loftwah%2Fcomposer-media-studio&view=plan/);
  const bubbles = projectMapInventory.find(({ id }) => id === "bubbles");
  assert.match(projectHref(bubbles, "map"), /view=map&project=bubbles/);
  const map = renderBoard(board, report, "map");
  assert.match(map, /id="cc-panel-map"[^]*aria-label="Project work"[^]*Open Inbox/);
  assert.match(html, /aria-label="Project work"[^]*id="cc-panel-pulse"/);
  const understanding = renderBoard(board, report, "understanding");
  assert.match(understanding, /Current focus decision/);
  assert.doesNotMatch(understanding, /Compare deployed source with the default branch/);
  assert.match(understanding, /href="https:\/\/github\.com\/loftwah\/app-composer\/pull\/1653">Keep the saved project focus on hold/);
  assert.match(understanding, /[?]id=composer-priority-focus">Open the focus decision/);
  assert.doesNotMatch(understanding, /Review focus decision/);
  const picker = renderPicker(ProjectPicker, bubbles);
  assert.match(picker, /<option value="bubbles" selected="">Bubbles<\/option>/);
  assert.match(picker, /<optgroup label="Maestro mini apps">(?:<option[^>]*>[^<]+<\/option>)*<option value="spin">Spin by Maestro<\/option>/);
  assert.match(picker, /<optgroup label="Paused and retired">/);
  assert.match(html, /v1\.2\.0/);
  assert.match(html, /aaaaaaaaaaaa/);
  assert.match(html, /blocked/);
  assert.match(html, /Recently updated open issues/);
  assert.match(html, /#10/);
  assert.match(html, /Completion outlook/);
  assert.match(html, /Source: GitHub/);
  assert.match(html, /Open pull requests and review state/);
  assert.match(html, /#701/);
  assert.match(html, /Changes requested/);
  assert.match(html, /Checks failing/);
  assert.match(html, /Approved by reviewers/);
  assert.match(html, /Checks passed/);
  assert.match(html, /Draft/);
  assert.match(html, /Three different facts/);
  assert.match(html, /Issue state<\/strong> — what the tracker still has open/);
  assert.match(html, /Pull-request and review state/);
  assert.match(html, /Live release identity/);
  assert.match(html, /https:\/\/composer\.loftwah\.com\/build\.json/);
  assert.match(html, /Matches the latest default-branch commit\./);
  assert.match(html, /Projects V2 availability/);
  assert.match(html, /Unavailable/);
  assert.match(html, /No project board/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /role="tab"/);
  assert.match(html, /aria-selected="true"/);
  assert.match(html, /aria-controls="cc-panel-pulse"/);
  assert.match(html, /role="tabpanel"/);
  assert.match(html, /cc-panel-pulse/);
  assert.match(html, /Fresh|Live read|not cached/);
  assert.match(html, /Fetched/);
  assert.match(html, /Effective cache: 900-second window/);
  assert.match(html, /fresh in this request/);
  assert.match(html, /No GitHub credential is configured/);
  assert.doesNotMatch(html, /Unknown — checked at/);

  // The credentialed path keeps the short TTL and says so in the footer.
  clearCommandCentreCache();
  const token = "fixture-token-1234";
  const tokenFixture = fixtureFetch(baseResponses());
  await readCommandCentre({
    repository,
    token,
    now: checkedNow,
    fetch: tokenFixture.fetch,
  });
  const cachedToken = await readCommandCentre({
    repository,
    token,
    now: checkedNow + 3_000,
    fetch: tokenFixture.fetch,
  });
  const tokenHtml = renderBoard(board, cachedToken);
  assert.match(tokenHtml, /Effective cache: 55-second window/);
  assert.match(tokenHtml, /this response is 3 seconds old/);
  assert.doesNotMatch(tokenHtml, /No GitHub credential is configured/);

  // A repository with no open issues gets a useful empty state, not a blank.
  clearCommandCentreCache();
  const responses = baseResponses();
  responses[`/repos/${repository}`] = () =>
    json({
      full_name: repository,
      html_url: `https://github.com/${repository}`,
      default_branch: "main",
      archived: false,
      open_issues_count: 0,
      private: false,
    });
  responses[`/repos/${repository}/pulls`] = () => json([]);
  responses[`/repos/${repository}/issues`] = (url) =>
    json(url.searchParams.get("state") === "closed" ? [] : []);
  responses[`/repos/${repository}/labels`] = () => json([{ name: "bug" }]);
  responses[`/repos/${repository}/releases`] = () => json([]);
  responses[`/repos/${repository}/commits`] = () => json([]);
  const empty = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(responses).fetch,
  });
  commandCentreReport.parse(empty);
  assert.equal(empty.repo.forecast.state, "ok");
  assert.equal(empty.repo.forecast.interval, null);
  assert.equal(empty.repo.forecast.observations.backlog, 0);
  assert.equal(empty.repo.forecast.observations.scope.state, "stable");
  assert.match(empty.repo.forecast.notes[0], /nothing to forecast/i);
  assert.equal(empty.repo.openPullRequests.state, "ok");
  assert.deepEqual(empty.repo.openPullRequests.items, []);
  const emptyHtml = renderBoard(board, empty);
  assert.match(emptyHtml, /No open issues\./);
  assert.match(emptyHtml, /No open pull request\./);
  assert.match(emptyHtml, /No open pull request either\./);
  assert.match(
    emptyHtml,
    /None — this repository defines no blocked or needs-attention label/,
  );
  assert.match(emptyHtml, /No release recorded/);
  assert.match(emptyHtml, /No commit reported/);
  assert.match(emptyHtml, /The default-branch commit is unknown/);
  assert.doesNotMatch(emptyHtml, /No open work/);
  assert.doesNotMatch(emptyHtml, /0 open issues/);
  assert.match(emptyHtml, /issue chooser/);
  assert.doesNotMatch(emptyHtml, /cc-issues/);

  const emptyPlan = renderBoard(board, empty, "plan");
  assert.match(emptyPlan, /No open issues\./);
  assert.match(emptyPlan, /There is no plan to outline/);
  assert.match(emptyPlan, /issue chooser/);
  assert.doesNotMatch(emptyPlan, /cc-table-scroll/);

  const emptyDelivery = renderBoard(board, empty, "delivery");
  assert.match(
    emptyDelivery,
    /No open issues in the confirmed backlog, so there is no completion window to project\./,
  );
  assert.match(emptyDelivery, /No closed issues in this read\./);
  assert.match(emptyDelivery, /No release was returned/);
  assert.doesNotMatch(emptyDelivery, /cc-forecast-band/);
});

test("the Plan lens keeps UTC update times separate from milestone dates across renders", async (t) => {
  const { report } = await readNormal();
  const board = (await loadCommandCentrePage(t)).CommandCentreBoard;
  const item = report.repo.plan.items.find(issue => issue.milestone);
  for (const instant of ["2024-02-29T23:55:00Z", "2025-01-01T00:05:00Z"]) {
    item.updatedAt = instant;
    item.milestone.dueOn = instant;
    const html = renderBoard(board, report, "plan");
    const date = new Date(instant);
    const fields = { year: "numeric", month: "short", day: "2-digit", timeZone: "UTC" };
    assert.ok(html.includes("Due " + new Intl.DateTimeFormat("en-AU", fields).format(date)));
    assert.ok(html.includes("Updated " + new Intl.DateTimeFormat("en-AU", {
      ...fields, hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short",
    }).format(date)));
  }
});

test("the Plan lens shows explicit relationships and an accessible table", async (t) => {
  const { report } = await readNormal();
  const board = (await loadCommandCentrePage(t)).CommandCentreBoard;
  const html = renderBoard(board, report, "plan");

  assert.match(html, /Plan and dependencies/);
  assert.match(html, /cc-panel-plan/);
  assert.match(html, /Grouped by milestone/);
  assert.match(html, /Pilot/);
  assert.match(html, /<table/);
  assert.match(html, /<caption>/);
  assert.match(html, /<th scope="col">Issue<\/th>/);
  assert.match(html, /Parent/);
  assert.match(html, /Blocked by/);
  assert.match(html, /Sub-issue/);
  assert.match(html, /Pull request/);
  assert.match(html, /state not read/);
  assert.match(html, /Review PR/);
  assert.match(html, /Open issue/);
  assert.match(html, /Copy link/);
  assert.match(html, /Reopened work/);
  assert.match(html, /cc-table-scroll/);
  assert.match(html, /No explicit parent, sub-issue, blocker/);
  assert.match(html, /The issue body was unavailable or incomplete/);
  assert.doesNotMatch(html, /No open issues\./);
  assert.doesNotMatch(html, /Unknown — checked at/);
});

test("a PR-full page never claims there are no open issues or no open work", async (t) => {
  const board = (await loadCommandCentrePage(t)).CommandCentreBoard;

  // Zero open issues and two open pull requests is not an empty repository.
  clearCommandCentreCache();
  const responses = baseResponses();
  responses[`/repos/${repository}`] = () =>
    json({
      full_name: repository,
      html_url: `https://github.com/${repository}`,
      default_branch: "main",
      archived: false,
      open_issues_count: 2,
      private: false,
    });
  responses[`/repos/${repository}/issues`] = (url) =>
    json(url.searchParams.get("state") === "closed" ? [] : []);
  responses[`/repos/${repository}/releases`] = () => json([]);
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(responses).fetch,
  });
  commandCentreReport.parse(report);
  assert.equal(report.repo.issues.count.value, 0);
  assert.equal(report.repo.pullRequests.value, 2);
  assert.equal(report.repo.openPullRequests.items.length, 2);
  assert.equal(report.repo.forecast.state, "ok");
  assert.equal(report.repo.forecast.interval, null);

  const pulse = renderBoard(board, report);
  assert.match(pulse, /No open issues\./);
  assert.match(
    pulse,
    /2 open pull requests are counted separately, not as issues\./,
  );
  assert.match(pulse, /#701/);
  assert.match(pulse, /#700/);
  assert.match(pulse, /Open pull requests and review state/);
  assert.doesNotMatch(pulse, /No open pull request\./);
  assert.doesNotMatch(
    pulse,
    /No open work/,
    "open pull requests are never described as no open work",
  );

  // A bounded window full of pull requests is still not a claim that no issue
  // is open, and the plan view says the sample was bounded.
  clearCommandCentreCache();
  const prWindow = baseResponses();
  prWindow[`/repos/${repository}`] = () =>
    json({
      full_name: repository,
      html_url: `https://github.com/${repository}`,
      default_branch: "main",
      archived: false,
      open_issues_count: 12,
      private: false,
    });
  prWindow[`/repos/${repository}/pulls`] = () => json([]);
  prWindow[`/repos/${repository}/issues`] = (url) =>
    url.searchParams.get("state") === "closed"
      ? json([])
      : json(
          Array.from({ length: 100 }, (_, index) =>
            issue(700 + index, { pull: true }),
          ),
        );
  prWindow[`/repos/${repository}/releases`] = () => json([]);
  const bounded = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch: fixtureFetch(prWindow).fetch,
  });
  commandCentreReport.parse(bounded);
  assert.equal(bounded.repo.issues.count.value, 12);
  assert.equal(bounded.repo.issues.recent.items.length, 0);
  assert.equal(bounded.repo.issues.recent.complete, false);
  assert.equal(bounded.repo.plan.items.length, 0);
  assert.equal(bounded.repo.plan.complete, false);

  const planHtml = renderBoard(board, bounded, "plan");
  assert.match(planHtml, /No open issue appeared in the sampled page/);
  assert.doesNotMatch(planHtml, /<strong>No open issues\.<\/strong>/);
});

test("the Delivery lens shows throughput, the band, closures and releases", async (t) => {
  const { report } = await readNormal();
  const board = (await loadCommandCentrePage(t)).CommandCentreBoard;
  const html = renderBoard(board, report, "delivery");

  assert.match(html, /Delivery and outlook/);
  assert.match(html, /cc-panel-delivery/);
  assert.match(html, /Cautious completion window/);
  assert.match(html, /cc-forecast-band/);
  assert.match(html, /medium confidence/);
  assert.match(html, /Median cycle time/);
  assert.match(html, /24 days \(n=16\)/);
  assert.match(html, /3\.5 completed per week/);
  assert.match(html, /Observation window/);
  assert.match(html, /28 days from/);
  assert.match(html, /Recent completions/);
  assert.match(html, /v1\.2\.0/);
  assert.match(html, /Release notes reference/);
  assert.match(html, /not a live check/);
  assert.match(html, /Closed means the source recorded a closure/);
  assert.match(html, /Review 2 open pull requests/);
  assert.match(html, /Open the issue list/);
  assert.match(html, /1 sampled completed closure links to a release/);
  assert.match(html, /Live release identity/);
  assert.match(html, /A second, independent release source/);
  assert.match(html, /Deployment evidence from the published build identity/);
  assert.match(html, /Matches the latest commit on main/);
  assert.doesNotMatch(html, /Unknown — checked at/);
});

test("unknown states are never rendered as zero, a date or an empty list", async (t) => {
  clearCommandCentreCache();
  const limited = () =>
    json(
      { message: "API rate limit exceeded" },
      {
        status: 403,
        headers: {
          "x-ratelimit-limit": "60",
          "x-ratelimit-remaining": "0",
          "x-ratelimit-reset": "1764000000",
        },
      },
    );
  const fetch = fixtureFetch({
    [`/repos/${repository}`]: limited,
    [`/repos/${repository}/pulls`]: limited,
    [`/repos/${repository}/labels`]: limited,
    [`/repos/${repository}/releases`]: limited,
    [`/repos/${repository}/issues`]: limited,
    "/build.json": () => json({ message: "Not Found" }, { status: 404 }),
  }).fetch;
  const report = await readCommandCentre({
    repository,
    now: checkedNow,
    fetch,
  });
  const board = (await loadCommandCentrePage(t)).CommandCentreBoard;
  const html = renderBoard(board, report);

  assert.match(html, /Unknown<\/strong> — checked at \d{2}:\d{2} UTC/);
  assert.match(html, /rate limit is exhausted/i);
  assert.match(html, /partial read/i);
  assert.match(html, /Open pull requests and review state/);
  assert.match(html, /Unavailable/);
  assert.doesNotMatch(
    html,
    /cc-stat-value/,
    "no stat value is rendered when unknown",
  );
  assert.doesNotMatch(html, /<strong>0<\/strong>/);
  assert.doesNotMatch(html, /No open issues\./);
  assert.doesNotMatch(html, /No open pull request\./);
  assert.doesNotMatch(html, /No open work/);
  assert.doesNotMatch(html, /Checks passed/);
  assert.doesNotMatch(html, /Approved by reviewers/);
  assert.doesNotMatch(html, /No release recorded/);
  assert.doesNotMatch(html, /No commit reported/);
  assert.doesNotMatch(html, /cc-forecast-band/);

  const delivery = renderBoard(board, report, "delivery");
  assert.match(delivery, /No date is shown/);
  assert.match(
    delivery,
    /Sampled closed issues<\/dt><dd>Unknown<\/dd>/,
  );
  assert.match(delivery, /Open backlog<\/dt><dd>Unknown<\/dd>/);
  assert.doesNotMatch(delivery, /0 completed/);
  assert.doesNotMatch(delivery, /cc-forecast-band/);
  assert.doesNotMatch(delivery, /No open issues in the confirmed backlog/);
});

test("the tabs are labelled, roving and keyboard operable in source", () => {
  const source = readFileSync(
    join(root, "src/plugins/command-centre-page.tsx"),
    "utf8",
  );
  assert.match(source, /role="tablist"/);
  assert.match(source, /role="tab"/);
  assert.match(source, /aria-selected=/);
  assert.match(source, /aria-controls=/);
  assert.match(source, /tabIndex=/);
  assert.match(source, /ArrowRight/);
  assert.match(source, /ArrowLeft/);
  assert.match(source, /"Home"/);
  assert.match(source, /"End"/);
  assert.match(source, /id=\{`cc-tab-\$\{entry\.id\}`\}/);
  assert.match(source, /role="tabpanel"/);
});

test("the prompt shortcut leaves the admin router for the public prompt library", () => {
  const source = readFileSync(join(root, "src/plugins/command-centre-page.tsx"), "utf8");
  assert.match(source, /<a\b[^>]*\bhref="\/prompts">/);
});

test("declared relationships resolve canonical URLs before bare local references", () => {
  const project = "loftwah/app-composer";
  const woodhouse = "https://github.com/loftwah/woodhouse-new/issues/171";
  const studio =
    "https://github.com/loftwah/composer-media-studio/issues/157";
  const shape = (entry) =>
    entry && {
      repository: entry.repository,
      number: entry.number,
      kind: entry.kind,
      evidence: entry.evidence,
      url: entry.url,
    };

  assert.deepEqual(
    shape(parseIssueRelationships("Parent: #425", project).parent),
    {
      repository: project,
      number: 425,
      kind: "issue",
      evidence: "reference",
      url: null,
    },
  );
  assert.deepEqual(
    shape(parseIssueRelationships("Parent issue: #425", project).parent),
    {
      repository: project,
      number: 425,
      kind: "issue",
      evidence: "reference",
      url: null,
    },
  );

  for (const declaration of [
    `Parent: ${woodhouse}`,
    `Parent: [#171](${woodhouse})`,
    `Parent cross-project experience: ${woodhouse}`,
  ]) {
    const parsed = parseIssueRelationships(declaration, project);
    assert.deepEqual(shape(parsed.parent), {
      repository: "loftwah/woodhouse-new",
      number: 171,
      kind: "issue",
      evidence: "url",
      url: woodhouse,
    });
    assert.equal(parsed.children.length, 0);
    assert.equal(parsed.blockers.length, 0);
  }

  const blocked = parseIssueRelationships(
    `Blocked by: [Studio #157](${studio})`,
    project,
  );
  assert.equal(blocked.blockers.length, 1);
  assert.deepEqual(shape(blocked.blockers[0]), {
    repository: "loftwah/composer-media-studio",
    number: 157,
    kind: "issue",
    evidence: "url",
    url: studio,
  });

  const incidental = parseIssueRelationships(
    [`See ${woodhouse} for context.`, "Blocked by: #12"].join("\n"),
    project,
  );
  assert.equal(incidental.parent, null);
  assert.equal(incidental.blockers.length, 1);
  assert.equal(incidental.blockers[0].repository, project);
  assert.equal(incidental.blockers[0].number, 12);

  const preserved = parseIssueRelationships(
    [
      "Parent: #11",
      "Part of #11",
      "Sub-issues: #13, #14",
      "Blocked by: #12",
      `PR: https://github.com/${project}/pull/701`,
    ].join("\n"),
    project,
  );
  assert.deepEqual(shape(preserved.parent), {
    repository: project,
    number: 11,
    kind: "issue",
    evidence: "reference",
    url: null,
  });
  assert.deepEqual(
    preserved.children.map((entry) => entry.number),
    [13, 14],
  );
  assert.deepEqual(
    preserved.blockers.map((entry) => entry.number),
    [12],
  );
  assert.deepEqual(
    preserved.pullRequests.map((entry) => entry.number),
    [701],
  );

  const linkedLocal = parseIssueRelationships(
    `Parent: [#11](https://github.com/${project}/issues/11)`,
    project,
  );
  assert.deepEqual(shape(linkedLocal.parent), {
    repository: project,
    number: 11,
    kind: "issue",
    evidence: "url",
    url: `https://github.com/${project}/issues/11`,
  });
});

test("a decision can return only to its native Command Centre context", () => {
  const source = commandCentreUrl("loftwah/app-composer", "map") + "&station=handoff&issue=1789";
  const target = withCommandCentreReturn("/_emdash/admin/plugins/composer-decisions/review?view=priorities#priorities-project-issues", source);
  const link = new URL(target, "https://composer.loftwah.com");
  assert.equal(link.hash, "#priorities-project-issues");
  assert.equal(commandCentreReturn(link.searchParams.get("fromProject")), source);
  assert.equal(commandCentreReturn(source + "&extra=ignored"), source);
  assert.equal(commandCentreReturn("https://example.com" + source), null);
  assert.equal(commandCentreReturn("//example.com"), null);
  assert.equal(commandCentreReturn("/_emdash/admin/settings"), null);
});

test("Command Centre can return to the same filtered issue results", () => {
  const source = new URLSearchParams({ issueStatus: "closed", issuePage: "2", issueQuery: "release receipt" });
  const project = new URL(commandCentreUrl(repository, "understanding", source), origin);
  const saved = new URLSearchParams(project.searchParams.get("fromPriorities"));
  const map = new URL(commandCentreUrl(repository, "map", saved), origin);
  assert.deepEqual(new URLSearchParams(map.searchParams.get("fromPriorities")), source);
  const result = new URL(prioritySourceReturnUrl(repository, saved), origin);
  assert.equal(result.pathname, "/_emdash/admin/plugins/composer-decisions/review");
  assert.equal(result.hash, "#priorities-project-issues");
  assert.deepEqual(Object.fromEntries(result.searchParams), {
    view: "priorities", repo: repository, issueStatus: "closed", issuePage: "2", issueQuery: "release receipt",
  });

  const invalid = new URLSearchParams({ issueStatus: "waiting", issuePage: "1001", redirect: "https://example.com", repo: "other/repo" });
  const normalized = new URL(prioritySourceReturnUrl(repository, invalid), origin);
  assert.deepEqual(Object.fromEntries(normalized.searchParams), {
    view: "priorities", repo: repository, issueStatus: "all", issuePage: "1",
  });
});

test("a signed-in map can recover a public owner receipt during shared GitHub exhaustion", async () => {
  const url = "https://github.com/loftwah/app-composer/issues/11";
  const valid = {
    url: url + "#issuecomment-8080066508", authorAssociation: "OWNER", isMinimized: false,
    createdAt: ago(1),
    body: `### PRODUCTION_VERIFIED · Returned brief\n\n- Production serves [source](https://github.com/${repository}/commit/${headSha("a")}) for [#1789](https://github.com/${repository}/issues/1789).`,
  };
  const ledger = {
    nameWithOwner: repository, visibility: "PUBLIC", isArchived: false,
    issue: { url, comments: { nodes: [
      valid,
      { ...valid, url: url + "#issuecomment-8080066509", isMinimized: true },
      { ...valid, url: url + "#issuecomment-8080066510", authorAssociation: "MEMBER" },
      { ...valid, url: url + "#issuecomment-8080066511", createdAt: ago(8) },
      { ...valid, url: url.replace("11", "12") + "#issuecomment-8080066512" },
    ] } },
  };
  async function run(data, token = "fictional-reader", status = 403) {
    const responses = baseResponses();
    responses[`/repos/${repository}/issues/11/comments`] = () =>
      json({}, { status, headers: { "x-ratelimit-remaining": status === 403 ? "0" : "4" } });
    const calls = [];
    responses["/graphql"] = (target, init) => { calls.push([target.href, init]); return json(data); };
    const fixture = fixtureFetch(responses);
    const report = await readCommandCentre({ repository, token, now: checkedNow, fetch: fixture.fetch });
    assert.ok(fixture.requests.filter(({url}) => url.includes("/comments?")).every(({authorisation}) => !authorisation));
    return { history: report.repo.receiptHistory, calls };
  }
  const { history, calls } = await run({ data: { repository: ledger } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "https://api.github.com/graphql");
  assert.equal(calls[0][1].redirect, "manual");
  assert.equal(calls[0][1].headers.Authorization, "Bearer fictional-reader");
  assert.match(JSON.parse(calls[0][1].body).query, /comments\(last:20\)/);
  assert.equal(history.state, "ok");
  assert.deepEqual(history.items.map(({url, issues}) => [url,issues]), [[valid.url,[1789]]]);
  for (const invalid of [
    {data:{repository:{...ledger, visibility:"PRIVATE"}}},
    {data:{repository:{...ledger, nameWithOwner:"example/other"}}},
    {data:{repository:{...ledger, issue:{...ledger.issue,url:url+"2"}}}},
    {data:{repository:ledger},errors:[{message:"untrusted"}]},
  ]) assert.equal((await run(invalid)).history.state, "unknown");
  assert.equal((await run({},null)).calls.length,0);
  assert.equal((await run({},"fictional-reader",404)).calls.length,0);
});
