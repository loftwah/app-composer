import {
  mkdtemp,
  open,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { blueskyObservationEvidence, compareBlueskyObservationEvidence } from "../src/lib/bluesky-observation-contract.ts";
import { priorityEvaluationAge } from "../src/lib/composer-priority-rubric-version.mjs";
import { comparePriorityOrders } from "../src/lib/composer-priority-agreement.mjs";
import { readJsonRpcReply } from "../src/lib/media-capability.mjs";
import {
  contextLimit,
  digest,
  experimentId,
  issueNumbers,
  makePayload,
  makePublicIssueReceipt,
  makeReceipt,
  model,
  neuronsPerMillion,
  rubricVersion,
  scoreRun,
  verifyRankingReceipt,
  verifyRecordedUsage,
} from "./composer-priority-rubric.mjs";

const receiptFile = fileURLToPath(
  new URL("../src/data/composer-priority-evaluation.json", import.meta.url),
);
const githubRepository = "loftwah/app-composer";
const mcpUrl = "https://composer.loftwah.com/_emdash/api/mcp";
const cloudflare = "https://api.cloudflare.com/client/v4";
const freeAllocation = 10_000;
const reserveNeurons = 1_000;
const maximumTwoRequestsNeurons = Math.ceil(
  (2 * contextLimit * neuronsPerMillion) / 1_000_000,
);
const protocolVersion = "2025-11-25";
const mcpPriorityTool = "composer-decisions__priorities";
const observationWindows = [0, 24, 72, 168];
const emptyOptions = { describe: false, verifyReceipt: false, publication: false, experiment: false, run: false };
const help = `Composer priorities evaluation

  pnpm priorities:refresh --describe
  pnpm priorities:refresh --verify-receipt
  pnpm priorities:refresh --dry-run
  pnpm priorities:refresh --dry-run --check-publication
  pnpm priorities:refresh --dry-run --check-experiment
  pnpm priorities:refresh --run-free
  pnpm priorities:refresh --run-public-free

--describe                        Print the evaluation boundaries without network or credentials.
--verify-receipt                  Verify stored rankings, usage and timing offline.
--dry-run                         Read eight public GitHub issues and compare source and rubric versions.
--dry-run --check-publication     Check the pinned public Bluesky post without owner credentials.
--dry-run --check-experiment      Also check the exact existing Bluesky experiment via owner MCP.
--run-free                        Refresh stale evidence with two bounded Clef-flash calls only
                                  after checking free entitlement. Replace the receipt atomically.
--run-public-free                 Run two bounded Clef-flash calls on the eight public issues.
                                  Print a separate receipt without opening scoped observations.

Scoped experiment reads use COMPOSER_DECISIONS_MCP_TOKEN and an existing supported
Cloudflare Access client credential. See docs/agent-connect.md for the setup.
`;

function parseArgs(args) {
  switch (args.join(" ")) {
    case "":
    case "--dry-run":
      return emptyOptions;
    case "--help":
    case "--describe":
      return { ...emptyOptions, describe: true };
    case "--verify-receipt":
      return { ...emptyOptions, verifyReceipt: true };
    case "--dry-run --check-publication":
      return { ...emptyOptions, publication: true };
    case "--dry-run --check-experiment":
      return { ...emptyOptions, experiment: true };
    case "--run-free":
      return { ...emptyOptions, experiment: true, run: true };
    case "--run-public-free":
      return { ...emptyOptions, publicRun: true };
    default:
      throw Error("Unknown flags. Run pnpm priorities:refresh --describe.");
  }
}

async function boundedText(response, label) {
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw Error(
      `${label} refused or could not provide the read (HTTP ${response.status}).`,
    );
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > 512_000)
        throw Error(`${label} exceeded the response size limit.`);
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function request(fetcher, url, label, options = {}, timeout = 10_000) {
  try {
    return await fetcher(url, {
      ...options,
      redirect: "manual",
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw Error(`${label} could not be reached.`);
  }
}

async function json(response, label) {
  const text = await boundedText(response, label);
  try {
    return JSON.parse(text);
  } catch {
    throw Error(`${label} returned invalid JSON.`);
  }
}

const isInstant = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) &&
  Number.isFinite(Date.parse(value));
const isDigest = (value) =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value);

async function readIssue(fetcher, number) {
  const label = "GitHub issue #" + number;
  const sourceUrl = `https://github.com/${githubRepository}/issues/${number}`;
  const issue = await json(
    await request(
      fetcher,
      `https://api.github.com/repos/${githubRepository}/issues/${number}`,
      label,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "AppComposer-Priorities/1",
        },
      },
    ),
    label,
  );
  const labels =
    Array.isArray(issue?.labels) &&
    issue.labels.map((entry) => entry?.name).sort();
  if (
    issue?.number !== number ||
    issue.html_url !== sourceUrl ||
    issue.pull_request ||
    typeof issue.title !== "string" ||
    issue.title.length < 1 ||
    issue.title.length > 300 ||
    (issue.body != null && typeof issue.body !== "string") ||
    !["open", "closed"].includes(issue.state) ||
    !isInstant(issue.updated_at) ||
    !Array.isArray(labels) ||
    labels.length > 50 ||
    labels.some(
      (label) =>
        typeof label !== "string" || label.length < 1 || label.length > 100,
    )
  )
    throw Error(`${label} returned an unexpected source revision.`);
  const body = issue.body ?? "";
  return {
    id: "issue-" + number,
    number,
    title: issue.title,
    body,
    state: issue.state,
    labels,
    sourceUrl,
    sourceUpdatedAt: issue.updated_at,
    sourceHash: digest([issue.title, body, issue.state, labels]),
    tier: Number(issue.title.match(/^\[P([0-9])\b/i)?.[1] ?? 2),
    limitation:
      "GitHub describes the reported work and its status. Check the linked evidence before acting on the model assessment.",
  };
}

function mcpHeaders(env) {
  const token = env.COMPOSER_DECISIONS_MCP_TOKEN;
  if (!token)
    throw Error(
      "Supply the existing owner-scoped COMPOSER_DECISIONS_MCP_TOKEN.",
    );
  const headers = {
    Authorization: "Bearer " + token,
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
    "MCP-Protocol-Version": protocolVersion,
  };
  const session = env.COMPOSER_PRIORITY_ACCESS_SESSION;
  if (session) {
    if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(session))
      throw Error(
        "The supplied Cloudflare Access session is not a signed token.",
      );
    return { ...headers, Cookie: "CF_Authorization=" + session };
  }
  const accessClient = env.COMPOSER_PRIORITY_ACCESS_CLIENT_ID;
  const accessSecret = env.COMPOSER_PRIORITY_ACCESS_CLIENT_SECRET;
  if (!accessClient || !accessSecret)
    throw Error(
      "Supply an existing Composer Cloudflare Access session or supported service credential.",
    );
  return {
    ...headers,
    "CF-Access-Client-Id": accessClient,
    "CF-Access-Client-Secret": accessSecret,
  };
}

async function readMcpExperiment(fetcher, env) {
  const label = "Composer’s scoped MCP";
  const headers = mcpHeaders(env);
  const send = (message) =>
    request(fetcher, mcpUrl, label, {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", ...message }),
    });
  const init = await send({
    id: 1,
    method: "initialize",
    params: {
      protocolVersion,
      capabilities: {},
      clientInfo: { name: "composer-priority-refresh", version: "1.0.0" },
    },
  });
  const session = init.headers.get("mcp-session-id");
  const initText = await boundedText(init, label);
  let protocol;
  try {
    protocol = readJsonRpcReply(initText, 1)?.protocolVersion;
  } catch {
    throw Error("Composer MCP did not initialise.");
  }
  if (!/^20\d\d-\d\d-\d\d$/.test(protocol ?? ""))
    throw Error("Composer MCP returned an unsupported protocol version.");
  headers["MCP-Protocol-Version"] = protocol;
  if (session) headers["MCP-Session-Id"] = session;

  const notify = await send({ method: "notifications/initialized" });
  await notify.body?.cancel().catch(() => {});
  if (!notify.ok)
    throw Error(
      `Composer MCP did not accept initialisation (HTTP ${notify.status}).`,
    );
  const listed = readJsonRpcReply(
    await boundedText(
      await send({ id: 2, method: "tools/list", params: {} }),
      label,
    ),
    2,
  );
  if (!listed?.tools?.some(({ name }) => name === mcpPriorityTool))
    throw Error(
      "Composer MCP did not advertise the Priorities tool. Review Decisions Agent access in EmDash Plugins.",
    );
  const text = await boundedText(
    await send({
      id: 3,
      method: "tools/call",
      params: { name: mcpPriorityTool, arguments: {} },
    }),
    label,
  );
  try {
    const result = readJsonRpcReply(text, 3);
    if (!result || result.isError) throw Error("Rejected");
    const content =
      result.structuredContent ??
      JSON.parse(
        result.content?.find(({ type }) => type === "text")?.text ?? "",
      );
    if (content.project !== "App Composer" || !content.experiment)
      throw Error("Unavailable");
    return content.experiment;
  } catch {
    throw Error(
      "Composer MCP did not provide an owner-authorised experiment receipt.",
    );
  }
}

async function readPublication(fetcher, expected) {
  const publicPostUrl = new URL(
    "https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts",
  );
  publicPostUrl.searchParams.set("uris", expected.atUri);
  const label = "Public Bluesky record";
  const payload = await json(
    await request(fetcher, publicPostUrl, label),
    label,
  );
  const posts = Array.isArray(payload?.posts) ? payload.posts : [];
  const matches = posts.filter((post) => post?.uri === expected.atUri);
  const [post] = matches;
  if (matches.length !== 1 || post.cid !== expected.cid || !isInstant(post.indexedAt))
    throw Error("Bluesky did not confirm the saved publication revision.");

  return { sourceUrl: expected.sourceUrl, cid: post.cid, indexedAt: post.indexedAt };
}

async function readExperiment(fetcher, env, expected) {
  const experiment = await readMcpExperiment(fetcher, env);
  if (
    experiment.cid !== expected.cid ||
    experiment.url !== expected.sourceUrl ||
    experiment.approvalRevision !== expected.approvalRevision ||
    !isInstant(experiment.publishedAt) ||
    !Array.isArray(experiment.windows) ||
    experiment.windows.length < 3 ||
    experiment.windows.length > 4
  )
    throw Error("Composer MCP returned an unexpected publication revision.");
  const windows = experiment.windows
    .map((row) => {
      if (
        !observationWindows.includes(row.hours) ||
        (row.observedAt !== null &&
          (!isInstant(row.observedAt) ||
            [row.likes, row.replies, row.reposts, row.quotes].some(
              (count) => !Number.isSafeInteger(count) || count < 0,
            )))
      )
        throw Error("Composer MCP returned an invalid observation window.");
      return row;
    })
    .sort((a, b) => a.hours - b.hours);
  const collected = windows.filter((row) => row.observedAt);
  if (
    !collected.length ||
    ![24, 72, 168].every((hours) =>
      windows.some((row) => row.hours === hours),
    ) ||
    new Set(windows.map((row) => row.hours)).size !== windows.length
  )
    throw Error(
      "Composer MCP did not provide a complete set of observation windows.",
    );

  const publication = await readPublication(fetcher, expected);

  const { observationHash, upcomingWindowHours } = await blueskyObservationEvidence(windows);
  return {
    id: experimentId,
    number: Number.MAX_SAFE_INTEGER,
    title: expected.title,
    body:
      "A scheduled public film placement has an exact Bluesky publication receipt. " +
      "Observation windows with collected results (hours after publication): " +
      collected
        .map(({ hours }) => (hours === 0 ? "baseline" : hours))
        .join(", ") +
      ". " +
      (upcomingWindowHours
        ? "An observation window is still pending. "
        : "No uncollected measurement window remains pending. ") +
      "The campaign had paper and developer draft alternatives. The available evidence does not establish attributable arrivals, listens, retained creator use, or a controlled comparison. " +
      "Review the available evidence and identify a measurable destination before judging further testing.",
    labels: [],
    state: collected.some(({ hours }) => hours === 168)
      ? "available for evidence review"
      : "final observation unavailable",
    sourceUrl: expected.sourceUrl,
    sourceUpdatedAt: publication.indexedAt,
    sourceHash: digest([expected.cid, observationHash, upcomingWindowHours]),
    observationHash,
    upcomingWindowHours,
    tier: Number.MAX_SAFE_INTEGER,
    limitation:
      "Counts measure reactions to one placement. Attributable arrivals, listens, returning creators and the comparative effect of alternatives remain unknown.",
  };
}

function pinMatches(previous) {
  if (typeof previous?.rubricVersion !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(previous.rubricVersion))
    throw Error("The existing receipt has an invalid rubric version.");
  const ids = [
    ...issueNumbers.map((number) => "issue-" + number),
    experimentId,
  ].sort();
  if (
    previous?.schema !== "composer-priority-evaluation-v1" ||
    previous.model !== model ||
    !isInstant(previous.evaluatedAt) ||
    !Array.isArray(previous.assessments) ||
    JSON.stringify(previous.assessments.map(({ id }) => id).sort()) !==
      JSON.stringify(ids) ||
    !previous.assessments.every(({ sourceHash }) => isDigest(sourceHash)) ||
    !previous.experiment?.atUri?.startsWith("at://did:") ||
    !previous.experiment.sourceUrl?.startsWith("https://bsky.app/profile/") ||
    !isDigest(previous.experiment.observationHash)
  )
    throw Error(
      "The existing receipt no longer matches the configured evaluation cohort.",
    );
}

export async function readWorkersAccount(env) {
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  const email = env.CLOUDFLARE_API_EMAIL;
  const key = env.CLOUDFLARE_API_KEY;
  if (!account || !email || !key)
    throw Error("Use the existing Composer Workers AI credential.");
  const wrangler = await readFile(
    new URL("../wrangler.jsonc", import.meta.url),
    "utf8",
  );
  if (
    !/^[0-9a-f]{32}$/.test(account) ||
    account !== wrangler.match(/"account_id":\s*"([0-9a-f]{32})"/)?.[1]
  )
    throw Error(
      "The Workers AI credential does not match the Composer account.",
    );
  return {
    account,
    headers: {
      "Content-Type": "application/json",
      "X-Auth-Email": email,
      "X-Auth-Key": key,
    },
  };
}

export async function checkFreeAllowance(
  fetcher,
  { account, headers },
  date,
  usedThisRun,
  maxNextNeurons = maximumTwoRequestsNeurons,
) {
  const label = "Workers AI allocation";
  const day = date.slice(0, 10);
  const query =
    "query($account: String!, $day: Date!) { viewer { accounts(filter:{ accountTag:$account }) { aiInferenceAdaptiveGroups(limit:1,filter:{date:$day}) { count sum { totalNeurons } } } } }";
  const result = await json(
    await request(fetcher, cloudflare + "/graphql", label, {
      method: "POST",
      headers,
      body: JSON.stringify({ query, variables: { account, day } }),
    }),
    label,
  );
  const accounts = result.data?.viewer?.accounts;
  const groups = accounts?.[0]?.aiInferenceAdaptiveGroups;
  // An account with no recorded inference for the UTC day has no group.
  const reported = groups?.length === 0 ? 0 : groups?.[0]?.sum?.totalNeurons;
  if (
    result.errors?.length ||
    !Array.isArray(accounts) || accounts.length !== 1 ||
    !Array.isArray(groups) || groups.length > 1 ||
    !Number.isFinite(reported) ||
    reported < 0 ||
    reported + usedThisRun + maxNextNeurons >
      freeAllocation - reserveNeurons
  )
    throw Error(
      "Workers AI did not confirm enough remaining free allocation for this replay.",
    );
}

export async function runFreeClefPair({
  fetcher = fetch,
  env = process.env,
  clock = () => new Date().toISOString(),
  modelId = model,
  makeRequest,
  readResult,
}) {
  if (modelId !== model && modelId !== "@cf/cloudflare/clef")
    throw Error("Unsupported decision model.");
  const flash = modelId === model;
  const limit = flash ? contextLimit : 65_536;
  const rate = flash ? neuronsPerMillion : 21_818;
  const credentials = await readWorkersAccount(env);
  const runs = [];
  let reserved = 0;
  for (const order of ["original", "reverse"]) {
    const payload = makeRequest(order);
    const label = flash ? "Workers AI Clef-flash" : "Workers AI Clef";
    const startedAt = clock();
    await checkFreeAllowance(fetcher, credentials, startedAt, reserved, Math.ceil(2 * limit * rate / 1_000_000));
    const started = performance.now();
    const reply = await json(
      await request(
        fetcher,
        cloudflare + `/accounts/${credentials.account}/ai/run/${modelId}`,
        label,
        {
          method: "POST",
          headers: credentials.headers,
          body: JSON.stringify(payload),
        },
        35_000,
      ),
      label,
    );
    if (!reply.success)
      throw Error("Workers AI did not return a successful Clef result.");
    const inputTokens = reply.result?.usage?.input_tokens;
    if (!Number.isSafeInteger(inputTokens) || inputTokens < 1 || inputTokens > limit)
      throw Error("Workers AI returned invalid Clef input usage.");
    const elapsedMs = Math.round(performance.now() - started);
    const run = readResult({ order, payload, result: reply.result, startedAt, elapsedMs });
    reserved += Math.ceil((inputTokens * rate) / 1_000_000);
    runs.push(run);
  }
  return runs;
}

function evaluate(fetcher, env, candidates, clock) {
  return runFreeClefPair({
    fetcher,
    env,
    clock,
    makeRequest: (order) => makePayload(candidates, order),
    readResult: ({ order, payload, result, startedAt, elapsedMs }) =>
      scoreRun(candidates, order, payload, result, startedAt, elapsedMs),
  });
}

async function withReceiptLock(path, work) {
  const lockPath = path + ".refresh-lock";
  const lock = await open(lockPath, "wx").catch((error) => {
    if (error.code === "EEXIST")
      throw Error(
        "Another priority replay is running. The current file was preserved.",
      );
    throw error;
  });
  try {
    return await work();
  } finally {
    await lock.close();
    await rm(lockPath);
  }
}

async function assertUnchangedReceipt(path, original) {
  if ((await readFile(path, "utf8")) !== original)
    throw Error(
      "The receipt changed during the replay. Preserved the newer file.",
    );
}

async function writeReceipt(path, original, receipt) {
  await assertUnchangedReceipt(path, original);
  const temporary = await mkdtemp(join(dirname(path), ".composer-priorities-"));
  try {
    const stage = join(temporary, "receipt.json");
    await writeFile(stage, JSON.stringify(receipt, null, 2) + "\n", {
      flag: "wx",
    });
    await rename(stage, path);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

export async function refresh(
  args,
  {
    fetcher = fetch,
    env = process.env,
    path = receiptFile,
    clock = () => new Date().toISOString(),
  } = {},
) {
  const options = parseArgs(args);
  if (options.describe) return help;
  if (options.publicRun) {
    const issues = await Promise.all(issueNumbers.map(number => readIssue(fetcher, number)));
    if (issues.some(issue => issue.state !== "open"))
      throw Error("The fixed public cohort includes a closed issue. No inference ran.");
    const runs = await withReceiptLock(path, () => evaluate(fetcher, env, issues, clock));
    return makePublicIssueReceipt(issues, runs, clock());
  }
  const original = await readFile(path, "utf8");
  const previous = JSON.parse(original);
  pinMatches(previous);
  const comparison = verifyRankingReceipt(previous);
  const usage = verifyRecordedUsage(previous);
  if (options.verifyReceipt)
    return {
      status: "verified",
      evaluatedAt: previous.evaluatedAt,
      rubricVersion: previous.rubricVersion,
      candidates: previous.assessments.length,
      comparison,
      usage,
      reversedAgainstBaseline: comparePriorityOrders(
        previous.comparison.baseline,
        previous.comparison.reorderedClef,
      ),
    };
  const ageStatus = priorityEvaluationAge(previous.evaluatedAt, clock());
  if (options.run && ageStatus === "invalid-date")
    throw Error("The evaluation date cannot be reconciled with the current clock. The receipt was preserved.");
  const tasks = issueNumbers.map((number) => readIssue(fetcher, number));
  const [issues, [experimentRead, publicationRead]] = await Promise.all([
    Promise.allSettled(tasks),
    Promise.allSettled([
      options.experiment
        ? readExperiment(fetcher, env, previous.experiment)
        : null,
      options.publication ? readPublication(fetcher, previous.experiment) : null,
    ]),
  ]);
  const experiment = experimentRead.value;
  const sourceDrift = issues.map((read, index) => {
    const id = "issue-" + issueNumbers[index];
    const old = previous.assessments.find((entry) => entry.id === id);
    return read.status === "fulfilled"
      ? {
          id,
          status:
            read.value.sourceHash === old.sourceHash ? "unchanged" : "changed",
          state: read.value.state,
          sourceRevision: read.value.sourceHash,
        }
      : { id, status: "unavailable", reason: read.reason.message };
  });
  const assessmentEvidence = experiment && compareBlueskyObservationEvidence(previous.experiment, experiment);
  sourceDrift.push(
    experiment
      ? {
          id: experimentId,
          status: assessmentEvidence.observationsChanged || assessmentEvidence.windowChanged ? "changed" : "unchanged",
          sourceRevision: experiment.sourceHash,
          assessmentEvidence,
        }
      : {
          id: experimentId,
          status: "unknown",
          reason:
            experimentRead.reason?.message ??
            "Add --check-experiment to read scoped observations.",
        },
  );
  const complete = sourceDrift.every(
    ({ status, state }) =>
      (status === "unchanged" || status === "changed") && state !== "closed",
  );
  const expired = ageStatus === "expired";
  const changed = sourceDrift.some(({ status }) => status === "changed");
  const rubricChanged = previous.rubricVersion !== rubricVersion;
  const evaluation = {
    existing: previous.evaluatedAt,
    existingRubricVersion: previous.rubricVersion,
    ageStatus,
    model,
    rubricVersion,
  };
  const publication = options.publication
    ? publicationRead.status === "fulfilled"
      ? { status: "confirmed", ...publicationRead.value }
      : { status: "unconfirmed", reason: publicationRead.reason.message }
    : undefined;
  const summary = {
    status: complete && ageStatus !== "invalid-date"
      ? changed || expired || rubricChanged
        ? "refresh-available"
        : "unchanged"
      : "incomplete",
    sources: sourceDrift,
    ...(publication && { publication }),
    expired,
    rubricChanged,
    evaluation,
  };
  if (!options.run || summary.status === "unchanged") return summary;
  if (!complete)
    throw Error(
      "The pinned cohort is incomplete or no longer open. Run the scoped dry-run for details. The receipt was preserved.",
    );

  const candidates = [...issues.map(({ value }) => value), experiment];
  const receipt = await withReceiptLock(path, async () => {
    await assertUnchangedReceipt(path, original);
    const runs = await evaluate(fetcher, env, candidates, clock);
    const next = makeReceipt(previous, candidates, experiment, runs, clock());
    await writeReceipt(path, original, next);
    return next;
  });
  return {
    ...summary,
    status: "refreshed",
    evaluation: {
      ...evaluation,
      evaluatedAt: receipt.evaluatedAt,
      usage: receipt.usage,
      comparison: receipt.comparison,
    },
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const result = await refresh(process.argv.slice(2));
    console.log(
      typeof result === "string" ? result : JSON.stringify(result, null, 2),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
