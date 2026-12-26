// Read-only command centre source adapter (#658).
//
// This module performs one bounded read per allowlisted public repository and
// caches it in the current Worker instance. A credentialed read uses a 55-second
// window; an unauthenticated read uses 15 minutes so the public 60-request
// hourly quota survives ordinary page loads. It never writes to GitHub, never
// creates an issue, never starts a deployment and never turns an unconfirmed
// section into a zero. A partial failure is returned per section so the page can
// say "unknown" with a reason instead of implying an empty queue.
//
// Reads per repository: metadata, one page of open pull requests, labels,
// releases, open issues and closed issues run in parallel (six), then one commit
// read when the repository metadata is confirmed, plus at most four blocked-label
// counts. Review and check state costs three reads per pull request, so it is
// read for the two most recently updated pull requests only. An opt-in live
// identity read hits the repository's own public build.json, which is not
// GitHub and does not spend the GitHub quota. A confirmed live identity adds
// one page for its exact merged pull request. A direct pull read can confirm a
// fresh default-branch merge before associations appear. Composer also reads
// one page from the live commit time and at most three reads for recent release receipts.
// A differing live and default revision adds one comparison read.
import { PluginRouteError } from "emdash";
import { z } from "zod";
import { isCreatorRole } from "./creator-access.ts";
import { projectMapInventory, projectMapInventoryRead } from "./project-map-inventory.ts";
import {
  blockedLabelNames,
  commandCentreCacheSeconds,
  commandCentreComparisonCommitLimit,
  commandCentreLabelLimit,
  commandCentreProbedPullRequestLimit,
  commandCentrePublicCacheSeconds,
  commandCentrePullRequestLimit,
  commandCentreReleaseLimit,
  commandCentreReport,
  commandCentreSchema,
  commandCentreUnderstandingReport,
  composerReceiptScope,
  combineCheckState,
  compareReleaseToProduction,
  githubCheckRunList,
  githubCombinedStatus,
  githubCommitComparison,
  githubCommitList,
  githubCommitPull,
  githubCommitPullLimit,
  githubCommitPullList,
  githubIssue,
  githubIssueList,
  githubLabelList,
  githubPullDetailList,
  githubPullList,
  githubReleaseList,
  githubRepository,
  githubReviewList,
  lastPageFromLink,
  liveIdentityPayload,
  mapCommit,
  mapForecastIssue,
  mapHistorySection,
  mapPlanSection,
  mapPullRequestBase,
  mapRecentIssues,
  mapRecentReleases,
  mapRelease,
  mapReviewDecision,
  openIssueCount,
  pullRequestCountFromList,
  utcClock,
  type CommandCentrePullRequestItem,
  type CommandCentreRepo,
  type CommandCentreReport,
  type CommandCentreUnknownSection,
  type GithubPull,
  type GithubRepository,
} from "./command-centre-contract.ts";
import { composerFocusDecisionUrl, composerProjectRepository, mediaStudioProjectRepository, priorityCandidates, projectUnderstandingAvailable } from "./composer-priority-decision.ts";
import { deriveForecast } from "./command-centre-forecast.ts";
import { normalizePrioritySourceQuery, prioritySourceIssueNumber, prioritySourceMaxPage } from "./priority-source-query.ts";

const api = "https://api.github.com";
const userAgent =
  "AppComposer-CommandCentre/2.0 (+https://composer.loftwah.com)";
const requestTimeoutMs = 8_000;
const maximumRepositories = 10;

// Public, active first-party repositories. `loftwah/club` is archived and
// `loftwah/card-collector-bot` is outside the default three so the unauthenticated
// public quota is not spent on every project. Composer Media Studio is the
// sibling app; Liferaft is the maintained portfolio app in the 16 November 2026
// inventory.
//
// `live` is an explicit opt-in: only repositories that publish a public
// build.json are listed, and the exact URL is recorded with every reading. Its
// absence is a named state, never an implication that nothing is deployed.
const primaryCommandCentreRepositories = [
  {
    repository: "loftwah/app-composer",
    label: "App Composer",
    live: {
      url: "https://composer.loftwah.com/build.json",
      // A Worker cannot reliably fetch its own custom hostname: the subrequest
      // can loop back into the same deployment. The workers.dev hostname is the
      // same Worker version over a public hostname, so it is read there and the
      // canonical custom-domain URL stays the displayed identity.
      readUrl: "https://app-composer.loftwah.workers.dev/build.json",
    },
  },
  {
    repository: mediaStudioProjectRepository,
    label: "Composer Media Studio",
    live: {
      url: "https://media.loftwah.com/build.json",
      readUrl: "https://composer-media-studio.loftwah.workers.dev/build.json",
    },
  },
  { repository: "loftwah/liferaft", label: "Liferaft" },
] as const;

export const commandCentreRepositories = [
  ...primaryCommandCentreRepositories,
  ...projectMapInventory.flatMap(({ name, repository }) =>
    repository && !primaryCommandCentreRepositories.some((entry) => entry.repository === repository)
      ? [{ repository, label: name }]
      : [],
  ),
];

const source = { id: "github", label: "GitHub" } as const;

const limits = [
  "GitHub and production evidence are read-only. Owners can save a private Inbox note separately.",
  "Issue state, pull-request and review state, and live release identity are three different facts. None is inferred from another.",
  "Counts come from the source's own open total and one bounded page of items; a section that could not be confirmed stays unknown and is never shown as zero.",
  "Review and check state is read for the two most recently updated open pull requests; the rest say so instead of looking clean.",
  "A live identity is read only where a repository publishes a public build.json. It is deployment evidence, not proof that a closure shipped.",
  "Projects V2 is served through GraphQL and a project-scoped credential. No board, field or item is inferred from issues or pull requests.",
  "Closed issues come from one page of 100 and are never presented as a live deployment.",
  "A read is cached for 55 seconds with a credential, or 15 minutes without one, and an exhausted quota is reported as unknown with its reset time.",
];

interface Runtime {
  // Present on the shared plugin environment; not read by this route.
  DB?: unknown;
  GITHUB_TOKEN?: unknown;
  WOODHOUSE_GITHUB_TOKEN?: unknown;
}

interface Context {
  user?: { id: string; name?: string | null; role: number };
  request: Request;
  input: unknown;
}

interface RateLimit {
  limit: number | null;
  remaining: number | null;
  resetAt: string | null;
}

interface RepositoryReading {
  repo: CommandCentreRepo;
  rateLimit: RateLimit;
}

interface CachedRepository {
  startedAt: number;
  pending: Promise<RepositoryReading>;
  result?: RepositoryReading;
}

type GetResult =
  | {
      ok: true;
      data: unknown;
      status: number;
      link: string | null;
      etag?: string | null;
      // Classic personal access tokens report granted scopes on every
      // response. Fine-grained tokens do not, which is itself a readable state.
      scopes: string | null;
    }
  | { ok: false; status: number | null; reason: string; temporary?: true };

type Parsed<T> = { ok: true; data: T } | { ok: false; reason: string };

// Each source adapter has a bounded repository/credential cache. Keys use a
// credential fingerprint so a removed or rotated token cannot reuse the old read.
let repositoryCache = new WeakMap<typeof fetch, Map<string, CachedRepository>>();

export function clearCommandCentreCache() {
  repositoryCache = new WeakMap();
  prioritySourceCache.clear();
  priorityIssueCache.clear();
  composerReceiptHistoryCache = undefined;
  projectEvidenceCaches = new WeakMap();
}

function headerNumber(headers: Headers, name: string): number | null {
  const raw = headers.get(name);
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function noteRateLimit(rate: RateLimit, headers: Headers) {
  const limit = headerNumber(headers, "x-ratelimit-limit");
  const remaining = headerNumber(headers, "x-ratelimit-remaining");
  const reset = headerNumber(headers, "x-ratelimit-reset");
  if (limit !== null) rate.limit = limit;
  // Calls run concurrently, so keep the lowest remaining value observed.
  if (
    remaining !== null &&
    (rate.remaining === null || remaining < rate.remaining)
  )
    rate.remaining = remaining;
  if (reset !== null) {
    const date = new Date(reset * 1000);
    if (!Number.isNaN(date.getTime())) rate.resetAt = date.toISOString();
  }
}

function rateReason(rate: RateLimit): string {
  return rate.resetAt
    ? `GitHub's public rate limit is exhausted. It resets at ${utcClock(
        rate.resetAt,
      )} UTC.`
    : "GitHub's public rate limit is exhausted.";
}

async function githubGet(
  fetcher: typeof fetch,
  path: string,
  token: string | null,
  rate: RateLimit,
  etag?: string,
): Promise<GetResult> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": userAgent,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (etag) headers["If-None-Match"] = etag;
  let response: Response;
  try {
    response = await fetcher(api + path, {
      headers,
      redirect: "manual",
      signal:
        typeof AbortSignal.timeout === "function"
          ? AbortSignal.timeout(requestTimeoutMs)
          : undefined,
    });
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      ok: false,
      status: null,
      temporary: true,
      reason: timedOut
        ? `GitHub did not answer within ${requestTimeoutMs / 1000} seconds.`
        : "The request to GitHub failed before a response arrived.",
    };
  }
  noteRateLimit(rate, response.headers);
  const link = response.headers.get("link");
  const scopes = response.headers.get("x-oauth-scopes");
  if (etag && response.status === 304)
    return { ok: true, data: null, status: 304, link, scopes, etag };
  if (!response.ok) {
    if (response.status === 404)
      return {
        ok: false,
        status: 404,
        reason: "GitHub answered 404 for this resource.",
      };
    if (
      response.status === 429 ||
      (response.status === 403 && rate.remaining === 0)
    )
      return { ok: false, status: response.status, reason: rateReason(rate), temporary: true };
    if (response.status === 403 && response.headers.has("retry-after"))
      return {
        ok: false,
        status: response.status,
        temporary: true,
        reason:
          "GitHub asked this view to slow down; the retry wait has not elapsed.",
      };
    if (response.status === 401)
      return {
        ok: false,
        status: 401,
        reason: "GitHub refused the configured credential (401).",
      };
    if (response.status === 403)
      return {
        ok: false,
        status: 403,
        reason: "GitHub refused this read (403).",
      };
    return {
      ok: false,
      status: response.status,
      reason: `GitHub answered HTTP ${response.status}.`,
      ...(response.status >= 500 && { temporary: true as const }),
    };
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return {
      ok: false,
      status: response.status,
      reason: "GitHub returned a response that was not JSON.",
    };
  }
  return { ok: true, data, status: response.status, link, scopes, etag: response.headers.get("etag") };
}

function parseGithub<T>(
  schema: {
    safeParse(value: unknown): { success: true; data: T } | { success: false };
  },
  result: GetResult,
): Parsed<T> {
  if (!result.ok) return { ok: false, reason: result.reason };
  const parsed = schema.safeParse(result.data);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : {
        ok: false,
        reason: "GitHub returned an unexpected response shape.",
      };
}

const unknown = (reason: string): CommandCentreUnknownSection => ({
  state: "unknown",
  reason,
});

function readToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return token.length >= 8 && token.length <= 500 ? token : null;
}

function prioritySourceToken(runtime: Runtime) {
  return readToken(runtime.GITHUB_TOKEN) ?? readToken(runtime.WOODHOUSE_GITHUB_TOKEN);
}

async function priorityRepositoryUnavailable(
  fetcher: typeof fetch,
  repository: string,
  token: string | null,
  rate: RateLimit,
) {
  // The existing credential may also see private repositories.
  const metadata = parseGithub(githubRepository, await githubGet(fetcher, `/repos/${repository}`, token, rate));
  if (!metadata.ok) return metadata.reason;
  if (metadata.data.private !== false || metadata.data.archived || metadata.data.full_name.toLowerCase() !== repository)
    return "GitHub no longer confirms this as a maintained public repository.";
  return null;
}

const priorityIssueSchema = githubIssue.refine(
  (issue) => !issue.pull_request && (issue.state === "open" || issue.state === "closed"),
);

async function fetchComposerPriorityIssues(fetcher: typeof fetch, token: string | null) {
  const repository = commandCentreRepositories[0].repository;
  const rate: RateLimit = { limit: null, remaining: null, resetAt: null };
  const unavailable = await priorityRepositoryUnavailable(fetcher, repository, token, rate);
  const issues = await Promise.all(priorityCandidates.map(async ({ number }) => {
    if (unavailable) return { number, state: "unknown" as const };
    const path = `/repos/${repository}/issues/${number}`;
    const parsed = parseGithub(priorityIssueSchema, await githubGet(fetcher, path, token, rate));
    if (!parsed.ok || parsed.data.number !== number)
      return { number, state: "unknown" as const };
    const issue = parsed.data;
    const labels = priorityIssueLabels(issue);
    return {
      number,
      state: issue.state === "open" ? "open" as const : "closed" as const,
      title: issue.title,
      updatedAt: issue.updated_at,
      labels,
      revision: await priorityIssueRevision(issue, labels),
    };
  }));
  return { issues, fetchedAt: new Date().toISOString() };
}

type PriorityIssuesPromise = ReturnType<typeof fetchComposerPriorityIssues>;

// One shared scope of public data. Concurrent owner and agent views share the
// same pending/bounded read. Partial results retry sooner without a tight loop.
const priorityIssueCache = new Map<boolean, { until: number; result: PriorityIssuesPromise }>();
export function readComposerPriorityIssues(runtime: Runtime, fetcher = fetch) {
  const token = prioritySourceToken(runtime);
  const hasToken = Boolean(token);
  const now = Date.now();
  const cached = priorityIssueCache.get(hasToken);
  if (cached && now < cached.until) return cached.result;
  const seconds = token ? commandCentreCacheSeconds : commandCentrePublicCacheSeconds;
  const entry = { until: now + seconds * 1000, result: fetchComposerPriorityIssues(fetcher, token) };
  priorityIssueCache.set(hasToken, entry);
  void entry.result.then(({ issues }) => {
    if (issues.every(({ state }) => state === "unknown"))
      entry.until = Math.min(entry.until, Date.now() + 60_000);
  }, () => {
    if (priorityIssueCache.get(hasToken) === entry) priorityIssueCache.delete(hasToken);
  });
  return entry.result;
}

export const prioritySourceRepositories = primaryCommandCentreRepositories.map(
  ({ repository }) => repository,
);
export { prioritySourceMaxPage } from "./priority-source-query.ts";
const prioritySourcePageSize = 25;
// GitHub exposes at most 1,000 results for one search query.
const prioritySearchMaxPage = 1000 / prioritySourcePageSize;
const prioritySearchResult = z.object({
  items: githubIssueList.max(prioritySourcePageSize),
  total_count: z.number().int().nonnegative(),
  incomplete_results: z.boolean(),
});
type PrioritySourceRepository = (typeof primaryCommandCentreRepositories)[number]["repository"];
export type PrioritySourceSelection = {
  repository: PrioritySourceRepository;
  state: "all" | "open" | "closed";
  page: number;
  query?: string;
};

type GithubIssue = z.infer<typeof githubIssue>;

function priorityIssueLabels(issue: GithubIssue) {
  return issue.labels.map((label) => typeof label === "string" ? label : label.name).sort();
}

async function sourceDigest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function priorityIssueRevision(issue: GithubIssue, labels: string[]) {
  return sourceDigest(JSON.stringify([issue.title, issue.body ?? "", issue.state, labels]));
}

export function isBlockedPriorityIssue(labels: string[]) {
  return labels.some((label) => /^(?:status:\s*)?blocked$/i.test(label.trim()));
}

function readPortfolioIssueRows(repository: string, rows: GithubIssue[]) {
  const unique = new Map<number, GithubIssue>();
  for (const issue of rows) {
    if (priorityIssueSchema.safeParse(issue).success && !unique.has(issue.number))
      unique.set(issue.number, issue);
  }
  return Promise.all([...unique.values()].map(async (issue) => {
    const labels = priorityIssueLabels(issue);
    return {
      id: `${repository}#${issue.number}`,
      number: issue.number,
      title: issue.title,
      state: issue.state === "open" ? "open" as const : "closed" as const,
      reason: typeof issue.state_reason === "string" ? issue.state_reason : null,
      url: `https://github.com/${repository}/issues/${issue.number}`,
      updatedAt: issue.updated_at,
      labels,
      milestone: issue.milestone?.title ?? null,
      blocked: isBlockedPriorityIssue(labels),
      revision: await priorityIssueRevision(issue, labels),
    };
  }));
}

async function fetchPrioritySourcePage(
  fetcher: typeof fetch,
  selection: PrioritySourceSelection,
  token: string | null,
  prior?: PrioritySourcePage,
): Promise<PrioritySourcePage> {
  const { repository, state, page, query } = selection;
  const fetchedAt = new Date().toISOString();
  const rate: RateLimit = { limit: null, remaining: null, resetAt: null };
  const emptyPage = { ...selection, fetchedAt, reason: null, issues: [], hasNext: false, etag: null, incomplete: false };
  const unavailable = (reason: string) => ({ ...emptyPage, reason });
  const reason = await priorityRepositoryUnavailable(fetcher, repository, token, rate);
  if (reason) return unavailable(reason);
  const params = new URLSearchParams({ state, page: String(page), per_page: String(prioritySourcePageSize), sort: "updated", direction: "desc" });
  if (query) {
    const number = prioritySourceIssueNumber(query);
    if (number && page !== 1) return emptyPage;
    params.delete("state");
    params.delete("direction");
    params.set("order", "desc");
    const stateQualifier = state === "all" ? "" : " is:" + state;
    const literal = 'repo:' + repository + ' is:public is:issue in:title,body' + stateQualifier + ' "' + query + '"';
    params.set("q", literal);
    const path = number ? "/repos/" + repository + "/issues/" + number : "/search/issues?" + params;
    // Exact lookup lacks a visibility qualifier. An anonymous read can only
    // return public data, including if visibility changes after the metadata read.
    const response = await githubGet(fetcher, path, number ? null : token, rate, prior?.etag ?? undefined);
    if (response.ok && response.status === 304 && prior) return { ...prior, fetchedAt };
    if (number && !response.ok && response.status === 404) return emptyPage;

    if (number) {
      const parsed = parseGithub(githubIssue, response);
      if (!parsed.ok) return unavailable(parsed.reason);
      const issue = parsed.data;
      if (issue.number !== Number(number) || issue.repository_url !== api + "/repos/" + repository)
        return unavailable("GitHub did not confirm the requested issue in this repository.");
      if (issue.pull_request) return emptyPage;
      if (!isIssueInRepository(repository, issue))
        return unavailable("GitHub did not confirm the requested issue in this repository.");
      const issues = state === "all" || state === issue.state ? [issue] : [];
      return { ...emptyPage, issues: await readPortfolioIssueRows(repository, issues), etag: response.ok ? response.etag ?? null : null };
    }

    const parsed = parseGithub(prioritySearchResult, response);
    if (!parsed.ok) return unavailable(parsed.reason);
    const { items, total_count: total, incomplete_results: incomplete } = parsed.data;
    if (items.some((issue) => !isIssueInRepository(repository, issue) || (state !== "all" && state !== issue.state)))
      return unavailable("GitHub did not confirm the search results in this public repository.");
    return {
      ...emptyPage, issues: await readPortfolioIssueRows(repository, items),
      hasNext: page < prioritySearchMaxPage && response.ok && /;\s*rel="next"/i.test(response.link ?? ""),
      incomplete: incomplete || total > prioritySearchMaxPage * prioritySourcePageSize,
      etag: response.ok ? response.etag ?? null : null,
    };
  }

  const response = await githubGet(fetcher, `/repos/${repository}/issues?${params}`, token, rate, prior?.etag ?? undefined);
  if (response.ok && response.status === 304 && prior)
    return { ...prior, fetchedAt };
  const parsed = parseGithub(githubIssueList, response);
  if (!parsed.ok) return unavailable(parsed.reason);
  return {
    ...emptyPage, issues: await readPortfolioIssueRows(repository, parsed.data),
    hasNext: page < prioritySourceMaxPage && response.ok && /;\s*rel="next"/i.test(response.link ?? ""),
    etag: response.ok ? response.etag ?? null : null,
  };
}

function isIssueInRepository(repository: string, issue: GithubIssue) {
  return issue.repository_url === api + "/repos/" + repository &&
    issue.html_url === "https://github.com/" + repository + "/issues/" + issue.number &&
    priorityIssueSchema.safeParse(issue).success;
}

type PrioritySourcePage = {
  etag: string | null;
  fetchedAt: string;
  issues: Awaited<ReturnType<typeof readPortfolioIssueRows>>;
  reason: string | null;
  hasNext: boolean;
  incomplete: boolean;
} & PrioritySourceSelection;

const prioritySourceCache = new Map<string, {
  expires: number;
  page?: PrioritySourcePage;
  pending: Promise<PrioritySourcePage>;
}>();

export async function readPortfolioPriorityPage(
  runtime: Runtime,
  requested: PrioritySourceSelection,
  fetcher = fetch,
) {
  const selection = { ...requested, query: normalizePrioritySourceQuery(requested.query ?? "") || undefined };
  const project = primaryCommandCentreRepositories.find(({ repository }) => repository === selection.repository);
  const maxPage = selection.query ? prioritySearchMaxPage : prioritySourceMaxPage;
  if (!project || !["all", "open", "closed"].includes(selection.state) ||
      !Number.isInteger(selection.page) || selection.page < 1 || selection.page > maxPage)
    throw new Error("Invalid priority source selection.");
  const token = prioritySourceToken(runtime);
  const key = JSON.stringify([Boolean(token), selection.repository, selection.state, selection.page, selection.query]);
  const cached = prioritySourceCache.get(key);
  const now = Date.now();
  if (cached && now < cached.expires) {
    const { etag: _, ...content } = await cached.pending;
    return { ...content, label: project.label };
  }
  const entry = {
    expires: Infinity,
    page: undefined as PrioritySourcePage | undefined,
    pending: fetchPrioritySourcePage(fetcher, selection, token, cached?.page),
  };
  prioritySourceCache.delete(key);
  prioritySourceCache.set(key, entry);
  if (prioritySourceCache.size > 32) prioritySourceCache.delete(prioritySourceCache.keys().next().value!);
  try {
    const { etag: _, ...content } = entry.page = await entry.pending;
    const ttl = token ? commandCentreCacheSeconds : commandCentrePublicCacheSeconds;
    entry.expires = Date.now() + (content.reason || content.incomplete ? Math.min(ttl, 60) : ttl) * 1000;
    return { ...content, label: project.label };
  } catch (error) {
    if (prioritySourceCache.get(key) === entry) prioritySourceCache.delete(key);
    throw error;
  }
}

export function readPortfolioPrioritySources(runtime: Runtime) {
  return Promise.all(prioritySourceRepositories.map((repository) =>
    readPortfolioPriorityPage(runtime, { repository, state: "all", page: 1 }),
  ));
}

function githubLinks(repository: string) {
  const base = `https://github.com/${repository}`;
  return {
    issues: `${base}/issues`,
    pullRequests: `${base}/pulls`,
    newIssue: `${base}/issues/new/choose`,
  };
}

// ---------------------------------------------------------------------------
// Live build identity. An opt-in, per-repository public build.json read. This is
// a second release-evidence source, kept separate from issues and pull
// requests: it states what the deployment says it was built from.
// ---------------------------------------------------------------------------

const liveIdentityUserAgent =
  "AppComposer-CommandCentre/3.0 (+https://composer.loftwah.com)";
const liveIdentityMaximumBytes = 4_096;

type RepositoryEntry = (typeof commandCentreRepositories)[number];

function liveIdentityNotConfigured(): CommandCentreRepo["liveIdentity"] {
  return {
    state: "not-configured",
    reason:
      "No live identity source is registered for this repository in this view. That is not a claim that nothing is deployed.",
  };
}

function readLiveIdentity(
  fetcher: typeof fetch,
  entry: RepositoryEntry,
  now: number,
): Promise<CommandCentreRepo["liveIdentity"]> {
  if (!("live" in entry) || !entry.live)
    return Promise.resolve(liveIdentityNotConfigured());
  const url = entry.live.url;
  if (!url.startsWith("https://"))
    return Promise.resolve(
      unknown(`The registered live identity source is not HTTPS: ${url}.`),
    );
  const readUrl =
    "readUrl" in entry.live && entry.live.readUrl
      ? entry.live.readUrl
      : url;
  if (!readUrl.startsWith("https://"))
    return Promise.resolve(
      unknown(`The live identity read address is not HTTPS: ${readUrl}.`),
    );
  const fetchedAt = new Date(now).toISOString();
  return (async () => {
    let response: Response;
    try {
      response = await fetcher(readUrl, {
        // Return redirects as non-success responses without following them.
        redirect: "manual",
        headers: {
          Accept: "application/json",
          "User-Agent": liveIdentityUserAgent,
        },
        signal:
          typeof AbortSignal.timeout === "function"
            ? AbortSignal.timeout(requestTimeoutMs)
            : undefined,
      });
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      return unknown(
        timedOut
          ? `The live identity read at ${readUrl} did not answer within ${requestTimeoutMs / 1000} seconds.`
          : `The live identity read at ${readUrl} could not be reached; the canonical source is ${url}.`,
      );
    }
    if (!response.ok)
      return unknown(
        `The live identity source at ${url} answered HTTP ${response.status}; no revision is shown.`,
      );
    let text: string;
    try {
      text = await response.text();
    } catch {
      return unknown(
        `The live identity source at ${url} closed before its body was read.`,
      );
    }
    if (text.length > liveIdentityMaximumBytes)
      return unknown(
        `The live identity source at ${url} returned more than ${liveIdentityMaximumBytes} bytes; it was not trusted.`,
      );
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      return unknown(
        `The live identity source at ${url} did not return JSON.`,
      );
    }
    const parsed = liveIdentityPayload.safeParse(payload);
    if (!parsed.success)
      return unknown(
        `The live identity source at ${url} did not return a readable identity.`,
      );
    const revision = parsed.data.revision ?? parsed.data.commit;
    if (!revision)
      return unknown(
        `The live identity source at ${url} carried no 40-character revision.`,
      );
    const builtAt =
      parsed.data.builtAt && !Number.isNaN(Date.parse(parsed.data.builtAt))
        ? new Date(parsed.data.builtAt).toISOString()
        : null;
    const sourceDate = z.iso.datetime({ offset: true }).safeParse(parsed.data.sourceCommittedAt);
    const sourceCommittedAt = sourceDate.success && Date.parse(sourceDate.data) <= now
      ? new Date(sourceDate.data).toISOString()
      : undefined;
    return {
      state: "ok" as const,
      url,
      readVia: readUrl === url ? null : readUrl,
      sourceCommittedAt,
      fetchedAt,
      revision,
      app: parsed.data.app ?? null,
      builtAt,
      defaultBranchCommit: null,
      matchesDefaultBranch: null,
    };
  })();
}

export async function readProjectFeedbackIdentity(repository: string, fetcher: typeof fetch = fetch) {
  const entry = commandCentreRepositories.find((entry) => entry.repository === repository);
  if (!entry || !projectUnderstandingAvailable(entry.repository)) return null;
  return { label: entry.label, live: await readLiveIdentity(fetcher, entry, Date.now()) };
}

const releaseCommentLimit = 10;
const receiptPageSize = 20;
const receiptHistoryLimit = 5;
const releaseHistoryMs = 7 * 24 * 60 * 60 * 1000;
const newReleaseReceiptWindowMs = 5 * 60_000;
const releaseComment = z.looseObject({
  id: z.number().int().positive(),
  author_association: z.literal("OWNER"),
  body: z.string().max(16_000),
  minimized: z.null().optional(),
});
const composerReceiptIndex = `https://github.com/${composerProjectRepository}/issues/11`;
const studioReceiptIndex = `https://github.com/${mediaStudioProjectRepository}/issues/11`;
const verificationScopePrefix = "- Verification scope · ";

function receiptVerificationScope(line: string | undefined) {
  if (!line?.startsWith(verificationScopePrefix)) return;
  const scope = composerReceiptScope.safeParse(line.slice(verificationScopePrefix.length));
  return scope.success ? scope.data : undefined;
}

function releaseReceipts(rows: unknown, limit: number) {
  if (!Array.isArray(rows) || rows.length > limit) return null;
  return rows.flatMap((row) => {
    const parsed = releaseComment.safeParse(row);
    if (!parsed.success) return [];
    const { id, body, created_at } = parsed.data;
    const [heading, ...lines] = body.trim().split(/\r?\n/, 10);
    const stage = heading.trimEnd().match(/^### (PRODUCTION_VERIFIED(?=$| · )|MERGED_TO_MAIN · deployed(?=$|, | · ))/)?.[1];
    if (!stage) return [];
    const declarationIndex = lines.findIndex((line) => line.trim());
    const declaration = lines[declarationIndex];
    const claim = declaration?.match(/^- (?:App Composer \[#([1-9]\d*)\]\(https:\/\/github\.com\/loftwah\/app-composer\/pull\/([1-9]\d*)\) (?:is merged|is on main)\. )?Production serves \[[^\]\r\n]{1,100}\]\(https:\/\/github\.com\/loftwah\/app-composer\/commit\/([a-f0-9]{40})\)/);
    if (!claim || !declaration) return [];
    const [, pullLabel, pullPath, revision] = claim;
    const pullRequestNumber = pullLabel === pullPath ? Number(pullPath) : NaN;
    const scopeLine = lines.slice(declarationIndex + 1).find((line) => line.trim());
    const verificationScope = stage === "PRODUCTION_VERIFIED" ? receiptVerificationScope(scopeLine) : undefined;
    const references = declaration.slice(claim[0].length).replace(/`[^`]*`/g, "");
    const issues = [...new Set(
      Array.from(references.matchAll(/\[[^\]\r\n]{1,160}\]\(https:\/\/github\.com\/loftwah\/app-composer\/issues\/([1-9]\d{0,7})\)/g), (match) => Number(match[1])),
    )].filter((number) => number !== 11 && number <= 10_000_000).slice(0, 4);
    const title = heading.split(" · ").slice(stage === "PRODUCTION_VERIFIED" ? 1 : 2).join(" · ").trim();
    const date = z.iso.datetime().safeParse(created_at);
    return [{
      id, revision, issues,
      url: `${composerReceiptIndex}#issuecomment-${id}`,
      stage: stage === "PRODUCTION_VERIFIED" ? "verified" as const : "deployed" as const,
      title: title.slice(0, 160) || `Release ${revision.slice(0, 12)}`,
      createdAt: date.success ? date.data : null,
      ...(verificationScope && { verificationScope }),
      ...(pullRequestNumber <= 10_000_000 && { pullRequestNumber }),
    }];
  }).sort((a, b) => b.id - a.id);
}

function readStudioDeploymentReceipts(rows: unknown, revision: string, pull: number) {
  if (!Array.isArray(rows) || rows.length > releaseCommentLimit) return [];
  return rows.flatMap((row) => {
    const parsed = releaseComment.safeParse(row);
    if (!parsed.success) return [];
    const [heading, ...lines] = parsed.data.body.trim().split(/\r?\n/, 5);
    if (!/^## [^\r\n]{1,120} · deployed$/.test(heading)) return [];
    const declarationIndex = lines.findIndex((line) => line.trim());
    const declaration = lines[declarationIndex];
    const prefix = `[#${pull}](https://github.com/${mediaStudioProjectRepository}/pull/${pull}) is on main at \`${revision}\`. Worker `;
    if (!declaration?.startsWith(prefix) || !/^`[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}` serves the \[exact live source\]\(https:\/\/media\.loftwah\.com\/healthz\)\./.test(declaration.slice(prefix.length))) return [];
    const scope = lines.slice(declarationIndex + 1).find((line) => line.trim());
    return [{ id: parsed.data.id, verificationScope: receiptVerificationScope(scope) }];
  });
}

function newestItems(rows: NonNullable<ReturnType<typeof releaseReceipts>>) {
  const seen = new Set<string>();
  const items: Extract<NonNullable<CommandCentreRepo["receiptHistory"]>, { state: "ok" }>["items"] = [];
  // Page membership can shift between requests. The selected comment and its
  // scope stay together and the latest validated ID for each revision wins.
  for (const { revision, url, stage, issues, title, createdAt, verificationScope, pullRequestNumber } of rows.toSorted((a, b) => b.id - a.id)) {
    if (!createdAt || seen.has(revision)) continue;
    seen.add(revision);
    items.push({ revision, url, stage, issues, title, createdAt,
      ...(verificationScope && { verificationScope }), ...(pullRequestNumber && { pullRequestNumber }) });
    if (items.length === receiptHistoryLimit) break;
  }
  return items;
}

// REST comment reads stay anonymous. If the shared public pool runs out,
// only the signed-in report may use its existing GitHub connection. Check
// visibility and the exact ledger in the same response as the comments.
const ledgerQuery = `query ComposerReleaseHistory {
  repository(owner:"loftwah", name:"app-composer") {
    nameWithOwner visibility isArchived
    issue(number:11) {
      url
      comments(last:20) {
        nodes { url authorAssociation isMinimized createdAt body }
      }
    }
  }
}`;
const ledgerResponse = z.object({
  errors: z.never().optional(),
  data: z.object({
    repository: z.object({
      nameWithOwner: z.literal(composerProjectRepository),
      visibility: z.literal("PUBLIC"),
      isArchived: z.literal(false),
      issue: z.object({
        url: z.literal(composerReceiptIndex),
        comments: z.object({
          nodes: z.array(z.object({
            url: z.string(), authorAssociation: z.string(), isMinimized: z.boolean(),
            createdAt: z.iso.datetime(), body: z.string(),
          })).max(receiptPageSize),
        }),
      }),
    }),
  }),
});

async function readLedgerWithConnection(fetcher: typeof fetch, token: string, now: number) {
  try {
    const response = await fetcher(api + "/graphql", {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(requestTimeoutMs),
      headers: {
        "User-Agent": userAgent, "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query: ledgerQuery }),
    });
    if (!response.ok) return;
    const parsed = ledgerResponse.safeParse(await response.json());
    if (!parsed.success) return;
    const rows = parsed.data.data.repository.issue.comments.nodes.flatMap((node) => {
      const id = Number(node.url.split("#issuecomment-")[1]);
      const created = Date.parse(node.createdAt);
      if (node.isMinimized || !Number.isSafeInteger(id) || id < 1 ||
          node.url !== composerReceiptIndex + "#issuecomment-" + id ||
          created < now - releaseHistoryMs || created > now) return [];
      return [{ id, author_association: node.authorAssociation, created_at: node.createdAt, body: node.body }];
    });
    return newestItems(releaseReceipts(rows, receiptPageSize) ?? []);
  } catch {
    // Retain the original source failure. Never expose provider error content.
    return;
  }
}

async function readReceiptHistory(
  read: (path: string) => Promise<GetResult>,
  now: number,
): Promise<NonNullable<CommandCentreRepo["receiptHistory"]>> {
  const since = new Date(now - releaseHistoryMs).toISOString().slice(0, 19) + "Z";
  const path = `/issues/11/comments?per_page=${receiptPageSize}&since=${encodeURIComponent(since)}`;
  const first = await read(path);
  if (!first.ok) return unknown(first.reason);
  const last = lastPageFromLink(first.link);
  if (first.link && last === null) return unknown("GitHub did not identify the newest page of release comments.");
  const latest = last && last > 1 ? await read(`${path}&page=${last}`) : first;
  if (!latest.ok) return unknown(latest.reason);
  const records = releaseReceipts(latest.data, receiptPageSize);
  if (records === null) return unknown("GitHub did not return a readable page of release comments.");

  const items = newestItems(records);

  if (last && last > 1 && /rel="next"/i.test(latest.link ?? "")) {
    return { state: "ok", items, reason: "The release comments changed during this read. Refresh for the newest receipts." };
  }
  if (last && last > 1 && items.length < receiptHistoryLimit) {
    const previous = last === 2 ? first : await read(`${path}&page=${last - 1}`);
    const earlier = previous.ok ? releaseReceipts(previous.data, receiptPageSize) : null;
    if (earlier === null)
      return { state: "ok", items, reason: "The preceding page could not be read. Showing receipts from the page available." };
    return { state: "ok", items: newestItems([...records, ...earlier]) };
  }
  return { state: "ok", items };
}

let composerReceiptHistoryCache: {
  until: number;
  result: ReturnType<typeof readReceiptHistory>;
} | undefined;

export function readComposerReceiptHistory(fetcher = fetch) {
  const now = Date.now();
  const cached = composerReceiptHistoryCache;
  if (cached && now < cached.until) return cached.result;
  const repository = composerProjectRepository;
  const rate: RateLimit = { limit: null, remaining: null, resetAt: null };
  // The content request itself must enforce public visibility if it changes after metadata.
  const result = priorityRepositoryUnavailable(fetcher, repository, null, rate)
    .then((reason) => reason ? unknown(reason) : readReceiptHistory(
      (path) => githubGet(fetcher, `/repos/${repository}${path}`, null, rate),
      now,
    ));
  const entry = { until: now + commandCentrePublicCacheSeconds * 1000, result };
  composerReceiptHistoryCache = entry;
  void result.then((history) => {
    if (history.state === "unknown" || history.reason)
      entry.until = Math.min(entry.until, Date.now() + 60_000);
  }, () => {
    if (composerReceiptHistoryCache === entry) composerReceiptHistoryCache = undefined;
  });
  return result;
}

async function readLiveBranchDifference(
  read: (path: string) => Promise<GetResult>,
  repository: string,
  liveRevision: string,
  defaultRevision: string,
) {
  const range = `${liveRevision}...${defaultRevision}`;
  const parsed = parseGithub(githubCommitComparison,
    await read(`/compare/${range}?per_page=${commandCentreComparisonCommitLimit}`));
  if (!parsed.ok || parsed.data.html_url !== `https://github.com/${repository}/compare/${range}` ||
      parsed.data.base_commit.sha !== liveRevision) return null;
  const {
    status, ahead_by: ahead, behind_by: behind, merge_base_commit: mergeBase, files,
    commits,
  } = parsed.data;
  if (status === "ahead" && ahead > 0 && behind === 0 && mergeBase.sha === liveRevision) {
    const comparisonShas = new Set(commits?.map(({ sha }) => sha));
    const expectedCommits = Math.min(ahead, commandCentreComparisonCommitLimit);
    const validSample = commits?.length === expectedCommits &&
      comparisonShas.size === expectedCommits && !comparisonShas.has(liveRevision) &&
      comparisonShas.has(defaultRevision) === (ahead === expectedCommits);
    return {
      ahead,
      behind,
      paths: (files ?? []).slice(0, 5).map(({ filename }) => filename),
      commits: validSample ? commits.map(({ sha, commit }) => ({
        sha,
        subject: commit.message.split(/\r?\n/, 1)[0]?.trim().slice(0, 180) || sha.slice(0, 12),
      })) : undefined,
    };
  }
  if (status === "behind" && behind > 0 && ahead === 0 && mergeBase.sha === defaultRevision)
    return { ahead, behind, paths: [] };
  if (status === "diverged" && ahead > 0 && behind > 0 && mergeBase.sha !== liveRevision && mergeBase.sha !== defaultRevision)
    return { ahead, behind, paths: [] };
  return null;
}

// ---------------------------------------------------------------------------
// Projects V2 availability. GitHub exposes Projects V2 through GraphQL and a
// project-scoped credential; there is no REST endpoint this view could read. The
// probe therefore reports what the current credential can do and never infers a
// board from issues or pull requests.
// ---------------------------------------------------------------------------

function readScopes(raw: string | null): string[] {
  if (!raw) return [];
  const scopes = new Set<string>();
  for (const part of raw.split(",")) {
    const scope = part.trim();
    if (/^[A-Za-z0-9:_-]{1,40}$/.test(scope)) scopes.add(scope);
    if (scopes.size >= 8) break;
  }
  return [...scopes];
}

function projectsAvailability(
  metadata: GetResult,
  token: string | null,
): CommandCentreRepo["projects"] {
  if (!token)
    return {
      state: "unavailable",
      reason:
        "No GitHub credential is configured, so Projects V2 cannot be read. No project board is inferred from issues or pull requests.",
    };
  if (!metadata.ok)
    return {
      state: "unavailable",
      reason:
        "The repository metadata read failed, so the credential's project access could not be probed. No project board is inferred.",
    };
  const scopes = readScopes(metadata.scopes);
  if (scopes.length === 0)
    return {
      state: "unavailable",
      reason:
        "The configured credential reported no token scopes, so Projects V2 access cannot be confirmed. No project board is inferred.",
    };
  if (scopes.some((scope) => scope === "project" || scope === "read:project"))
    return {
      state: "credential-capable",
      reason:
        "The credential reports a project scope. This view still does not read a Projects V2 board: GitHub serves it through GraphQL, so no board, field or item is inferred here.",
    };
  return {
    state: "unavailable",
    reason: `The credential reports the scopes ${scopes.join(", ")}; no project scope is reported, so Projects V2 is unavailable. No project board is inferred.`,
  };
}

async function readBlockedLabelCount(
  fetcher: typeof fetch,
  repository: string,
  label: string,
  token: string | null,
  rate: RateLimit,
): Promise<Parsed<number>> {
  const result = await githubGet(
    fetcher,
    `/repos/${repository}/issues?state=open&labels=${encodeURIComponent(
      label,
    )}&per_page=100`,
    token,
    rate,
  );
  const parsed = parseGithub(githubIssueList, result);
  if (!parsed.ok) return parsed;
  if (result.ok && (result.link || parsed.data.length >= 100))
    return {
      ok: false,
      reason: `More than 100 open items carry the "${label}" label; this view reads one page.`,
    };
  return {
    ok: true,
    data: parsed.data.filter((issue) => !issue.pull_request).length,
  };
}

async function readBlockedSection(
  fetcher: typeof fetch, repository: string, token: string | null, rate: RateLimit, result: GetResult,
): Promise<CommandCentreRepo["blocked"]> {
  const labels = parseGithub(githubLabelList, result);
  if (!labels.ok) return unknown(labels.reason);
  const names = blockedLabelNames(labels.data);
  if (!names.length) {
    return labels.data.length >= commandCentreLabelLimit
      ? unknown("This repository returned 100 labels; this view reads one page and cannot confirm no blocked label exists.")
      : { state: "ok", labels: [], count: null };
  }
  const counts = await Promise.all(names.map((name) => readBlockedLabelCount(fetcher, repository, name, token, rate)));
  const entries = [];
  for (const [index, count] of counts.entries()) {
    if (!count.ok) return unknown(count.reason);
    entries.push({ name: names[index], count: count.data });
  }
  return { state: "ok", labels: entries, count: entries.reduce((sum, { count }) => sum + count, 0) };
}

// Review and check state for one open pull request. Each read is separate so a
// review failure never makes a check look clean, and a check failure never
// makes a review look approved.
async function readPullState(
  fetcher: typeof fetch,
  repository: string,
  token: string | null,
  rate: RateLimit,
  pull: GithubPull,
): Promise<{
  review: CommandCentrePullRequestItem["review"];
  checks: CommandCentrePullRequestItem["checks"];
}> {
  const headSha = pull.head.sha;
  const [reviewResult, checksResult, statusResult] = await Promise.all([
    githubGet(
      fetcher,
      `/repos/${repository}/pulls/${pull.number}/reviews?per_page=100`,
      token,
      rate,
    ),
    githubGet(
      fetcher,
      `/repos/${repository}/commits/${headSha}/check-runs?per_page=100`,
      token,
      rate,
    ),
    githubGet(
      fetcher,
      `/repos/${repository}/commits/${headSha}/status`,
      token,
      rate,
    ),
  ]);
  const reviews = parseGithub(githubReviewList, reviewResult);
  const runs = parseGithub(githubCheckRunList, checksResult);
  const status = parseGithub(githubCombinedStatus, statusResult);

  let review: CommandCentrePullRequestItem["review"];
  if (!reviews.ok) review = unknown(reviews.reason);
  else
    review = {
      state: "ok",
      ...mapReviewDecision(
        reviews.data.map((entry) => ({
          state: entry.state,
          login: entry.user?.login ?? null,
          submittedAt: entry.submitted_at ?? null,
        })),
        (pull.requested_reviewers ?? []).map((reviewer) => reviewer.login),
      ),
    };

  let checks: CommandCentrePullRequestItem["checks"];
  if (!runs.ok) checks = unknown(runs.reason);
  else if (!status.ok) checks = unknown(status.reason);
  else
    checks = {
      state: "ok",
      ...combineCheckState({
        legacy: {
          state: status.data.state,
          total: status.data.total_count,
        },
        runs: runs.data.check_runs.map((run) => ({
          status: run.status,
          conclusion: run.conclusion,
          headSha: run.head_sha ?? null,
        })),
        runTotal: runs.data.total_count,
        headSha,
      }),
    };
  return { review, checks };
}

async function readOpenPullRequests(input: {
  fetcher: typeof fetch;
  repository: string;
  token: string | null;
  rate: RateLimit;
  pullResult: GetResult;
  detail: Parsed<GithubPull[]>;
}): Promise<CommandCentreRepo["openPullRequests"]> {
  if (!input.detail.ok) return unknown(input.detail.reason);
  const sorted = [...input.detail.data].sort((left, right) =>
    right.updated_at.localeCompare(left.updated_at),
  );
  const items = sorted.slice(0, commandCentrePullRequestLimit);
  const probed = items.slice(0, commandCentreProbedPullRequestLimit);
  const probedStates = await Promise.all(
    probed.map((pull) =>
      readPullState(
        input.fetcher,
        input.repository,
        input.token,
        input.rate,
        pull,
      ),
    ),
  );
  const notRead = `Not read: review and check state is read for the ${commandCentreProbedPullRequestLimit} most recently updated open pull requests.`;
  return {
    state: "ok",
    scanned: input.detail.data.length,
    complete: !(input.pullResult.ok && input.pullResult.link !== null),
    items: items.map((pull, index): CommandCentrePullRequestItem => {
      const state = probedStates[index];
      return {
        ...mapPullRequestBase(pull),
        review: state?.review ?? unknown(notRead),
        checks: state?.checks ?? unknown(notRead),
      };
    }),
  };
}

async function readDefaultCommit(
  read: (path: string) => Promise<GetResult>,
  branch: string,
): Promise<{ commit: CommandCentreRepo["commit"]; pullHint?: string }> {
  const result = await read(`/commits?sha=${encodeURIComponent(branch)}&per_page=1`);
  const parsed = parseGithub(githubCommitList, result);
  if (!parsed.ok) return { commit: unknown(parsed.reason) };
  const [latest] = parsed.data;
  const message = latest?.commit.message;
  const pullHint = typeof message === "string"
    ? message.split("\n", 1)[0]?.match(/ \(#([1-9]\d{0,6})\)\s*$/)?.[1]
    : undefined;
  return { commit: { state: "ok", latest: latest ? mapCommit(latest) : null }, pullHint };
}

async function readLiveReceiptPages(read: (path: string) => Promise<GetResult>, since: string) {
  const path = `/issues/11/comments?per_page=${releaseCommentLimit}&since=${encodeURIComponent(since.slice(0, 19) + "Z")}`;
  const first = await read(path);
  if (!first.ok) return [];
  const last = lastPageFromLink(first.link);
  if (last === null || last === 1) return [first.data];

  // A later comment can verify a previously recorded deployment. Read the
  // two newest pages at most, plus the first page as a fallback.
  const pages = last > 2 ? [last, last - 1] : [last];
  const newer = await Promise.all(pages.map((page) => read(`${path}&page=${page}`)));
  return [...newer.flatMap((result) => result.ok ? [result.data] : []), first.data];
}

async function readProjectLiveEvidence(
  fetcher: typeof fetch,
  entry: RepositoryEntry,
  readBranch: Promise<{ name: string; revision: string | null; pullHint?: string } | null>,
  read: (path: string) => Promise<GetResult>,
  readPublicReceipt: (path: string) => Promise<GetResult>,
  now: number,
  receiptHistoryRead?: ReturnType<typeof readReceiptHistory>,
  readObserved = readLiveIdentity(fetcher, entry, now),
): Promise<CommandCentreRepo["liveIdentity"]> {
  const [observed, branch] = await Promise.all([readObserved, readBranch]);
  if (observed.state !== "ok" || !branch) return observed;
  const liveIdentity = {
    ...observed,
    defaultBranchCommit: branch.revision,
    matchesDefaultBranch: branch.revision === null ? null : observed.revision === branch.revision,
  };
  const repository = entry.repository;
  const revision = liveIdentity.revision;
  const since = liveIdentity.sourceCommittedAt ?? (repository === mediaStudioProjectRepository ? liveIdentity.builtAt : null);
  const defaultRevision = liveIdentity.matchesDefaultBranch === false ? liveIdentity.defaultBranchCommit : null;
  const [associated, comments, branchDifference, receiptHistory] = await Promise.all([
    read(`/commits/${revision}/pulls?per_page=${githubCommitPullLimit}`),
    projectUnderstandingAvailable(repository) && since ? readLiveReceiptPages(readPublicReceipt, since) : [],
    defaultRevision ? readLiveBranchDifference(read, repository, revision, defaultRevision) : undefined,
    receiptHistoryRead,
  ]);
  const parsed = parseGithub(githubCommitPullList, associated);
  const introducedRevision = (pull: z.infer<typeof githubCommitPull>) =>
    pull.state === "closed" &&
    pull.merged_at !== null &&
    pull.merge_commit_sha === revision &&
    pull.base.ref === branch.name &&
    pull.base.repo.full_name.toLowerCase() === repository;
  const matches = parsed.ok ? parsed.data.filter(introducedRevision) : [];
  let pull = matches.length === 1 ? matches[0] : undefined;
  // A squash commit's subject can point to the direct PR record while GitHub's
  // association is empty. The subject is a hint, so repeat every exact check.
  if (parsed.ok && parsed.data.length === 0 && liveIdentity.matchesDefaultBranch && branch.pullHint) {
    const direct = parseGithub(githubCommitPull, await read(`/pulls/${branch.pullHint}`));
    if (direct.ok && String(direct.data.number) === branch.pullHint && introducedRevision(direct.data))
      pull = direct.data;
  }
  const exactReceipt = repository === composerProjectRepository
    ? comments.flatMap((page) => releaseReceipts(page, releaseCommentLimit) ?? [])
      .filter((entry) => entry.revision === revision).sort((a, b) => b.id - a.id)[0]
    : undefined;
  // Both reads validate public owner receipts, but they can observe different
  // comment pages. Use the newest exact match observed by either read.
  const historyReceipt = receiptHistory?.state === "ok"
    ? receiptHistory.items.find((entry) => entry.revision === revision)
    : undefined;
  const receipt = historyReceipt &&
      (!exactReceipt || Number(historyReceipt.url.split("#issuecomment-")[1]) > exactReceipt.id)
    ? historyReceipt
    : exactReceipt;
  // GitHub can move rows between pages during the read. Compare validated
  // comment IDs across responses instead of treating page number as recency.
  const studioReceipt = repository === mediaStudioProjectRepository && pull
    ? comments.flatMap((page) => readStudioDeploymentReceipts(page, revision, pull.number))
      .sort((a, b) => b.id - a.id)[0]
    : undefined;
  return {
    ...liveIdentity,
    receipt: receipt ? {
      url: receipt.url,
      stage: receipt.stage,
      issues: receipt.issues,
      ...(receipt.verificationScope && { verificationScope: receipt.verificationScope }),
    } : studioReceipt ? {
      url: `${studioReceiptIndex}#issuecomment-${studioReceipt.id}`, stage: "deployed", issues: [11],
      ...(studioReceipt.verificationScope && { verificationScope: studioReceipt.verificationScope }),
    } : undefined,
    branchDifference,
    mergedPullRequest: pull ? {
      number: pull.number,
      title: pull.title,
      url: `https://github.com/${repository}/pull/${pull.number}`,
    } : null,
  };
}

async function readRepository(
  fetcher: typeof fetch,
  repository: string,
  token: string | null,
  now: number,
): Promise<RepositoryReading> {
  const checkedAt = new Date(now).toISOString();
  const rate: RateLimit = { limit: null, remaining: null, resetAt: null };
  const base = `/repos/${repository}`;
  const metadataRead = githubGet(fetcher, base, token, rate);
  const publicMetadata = metadataRead.then((result): Parsed<GithubRepository> => {
    const metadata = parseGithub(githubRepository, result);
    if (!metadata.ok) return metadata;
    if (metadata.data.private !== false || metadata.data.full_name.toLowerCase() !== repository)
      return { ok: false, reason: "GitHub no longer confirms this as the selected public repository." };
    return metadata;
  });
  const read = async (path: string): Promise<GetResult> => {
    // A credential can access more than the public portfolio. Check the exact
    // repository before following any scoped issue or pull-request URLs.
    if (token) {
      const metadata = await publicMetadata;
      if (!metadata.ok) return { ok: false, status: null, reason: metadata.reason };
    }
    return githubGet(fetcher, `${base}${path}`, token, rate);
  };

  // GitHub must enforce public visibility on the comment request itself.
  const publicReceiptRate: RateLimit = { limit: null, remaining: null, resetAt: null };
  const readPublicReceipt = (path: string) => githubGet(fetcher, `${base}${path}`, null, publicReceiptRate);
  const receiptHistoryRead = repository === composerProjectRepository
    ? publicMetadata.then(async (metadata) => {
        if (!metadata.ok) return unknown(metadata.reason);
        const history = await readReceiptHistory(readPublicReceipt, now);
        if (token && history.state === "unknown" && publicReceiptRate.remaining === 0) {
          const items = await readLedgerWithConnection(fetcher, token, now);
          if (items) return { state: "ok" as const, items };
        }
        return history;
      })
    : undefined;

  // Each follow-up depends only on the initial record that selects its scope.
  // In particular, slow review and label lookups need not delay release evidence.
  const pullsRead = read("/pulls?state=open&sort=updated&direction=desc&per_page=100");
  const openPullRequestsRead = pullsRead.then((pullResult) => readOpenPullRequests({
    fetcher, repository, token, rate, pullResult, detail: parseGithub(githubPullDetailList, pullResult),
  }));
  const blockedRead = read("/labels?per_page=100").then((result) => readBlockedSection(
    fetcher, repository, token, rate, result,
  ));
  const deliveryRead = publicMetadata.then(async (metadata) => {
    const commitRead = metadata.ok
      ? readDefaultCommit(read, metadata.data.default_branch)
      : Promise.resolve({ commit: unknown(metadata.reason), pullHint: undefined });
    const entry = commandCentreRepositories.find((candidate) => candidate.repository === repository)
      ?? commandCentreRepositories[0];
    const readBranch = commitRead.then(({ commit, pullHint }) => metadata.ok ? {
      name: metadata.data.default_branch,
      revision: commit.state === "ok" ? commit.latest?.sha ?? null : null,
      pullHint,
    } : null);
    const [current, liveIdentity] = await Promise.all([
      commitRead,
      readProjectLiveEvidence(fetcher, entry, readBranch, read, readPublicReceipt, now, receiptHistoryRead),
    ]);
    return { commit: current.commit, liveIdentity };
  });

  const [
    metadataResult, metadata, pullResult, releaseResult, recentResult, closedResult,
    openPullRequests, blocked, { commit, liveIdentity }, receiptHistory,
  ] = await Promise.all([
    metadataRead, publicMetadata, pullsRead,
    read(`/releases?per_page=${commandCentreReleaseLimit}`),
    read("/issues?state=open&sort=updated&direction=desc&per_page=100"),
    read("/issues?state=closed&sort=updated&direction=desc&per_page=100"),
    openPullRequestsRead, blockedRead, deliveryRead, receiptHistoryRead,
  ]);

  const pulls = parseGithub(githubPullList, pullResult);
  const releases = parseGithub(githubReleaseList, releaseResult);
  const recent = parseGithub(githubIssueList, recentResult);
  const closed = parseGithub(githubIssueList, closedResult);

  const url = metadata.ok
    ? metadata.data.html_url
    : `https://github.com/${repository}`;

  // Open issue count: GitHub's open item count includes pull requests. A
  // confirmed pull request count allows the split. Otherwise it stays unknown.
  let pullCount: number | null = null;
  let issueCount: CommandCentreRepo["issues"]["count"];
  if (!pulls.ok) issueCount = unknown(pulls.reason);
  else {
    pullCount = pullRequestCountFromList(
      pullResult.ok ? pullResult.link : null,
      pulls.data,
    );
    if (!metadata.ok) issueCount = unknown(metadata.reason);
    else if (pullCount === null)
      issueCount = unknown(
        "GitHub did not report the open pull request count in a readable form.",
      );
    else {
      const value = openIssueCount(metadata.data.open_issues_count, pullCount);
      issueCount =
        value === null
          ? unknown(
              "GitHub's open item count is smaller than its open pull request count.",
            )
          : { state: "ok", value };
    }
  }

  const pullRequests: CommandCentreRepo["pullRequests"] = pulls.ok
    ? pullCount === null
      ? unknown(
          "GitHub did not report the open pull request count in a readable form.",
        )
      : { state: "ok", value: pullCount }
    : unknown(pulls.reason);

  const recentIssues: CommandCentreRepo["issues"]["recent"] = recent.ok
    ? { state: "ok", ...mapRecentIssues(recent.data) }
    : unknown(recent.reason);

  const openIssueItems = recent.ok
    ? recent.data.filter((issue) => !issue.pull_request)
    : null;
  const openSampleComplete =
    issueCount.state === "ok" && openIssueItems !== null
      ? issueCount.value === openIssueItems.length
      : false;

  const plan: CommandCentreRepo["plan"] = recent.ok
    ? mapPlanSection(recent.data, repository, openSampleComplete)
    : unknown(recent.reason);

  const history: CommandCentreRepo["history"] = closed.ok
    ? mapHistorySection(
        closed.data,
        !(closedResult.ok && closedResult.link !== null),
      )
    : unknown(closed.reason);

  const releasesSection: CommandCentreRepo["releases"] = releases.ok
    ? { state: "ok", items: mapRecentReleases(releases.data, repository) }
    : unknown(releases.reason);

  let release: CommandCentreRepo["release"];
  if (!releases.ok) release = unknown(releases.reason);
  else {
    const latest = releases.data.find((entry) => entry.draft !== true);
    release = {
      state: "ok",
      latest: latest ? mapRelease(latest) : null,
    };
  }

  const projects = projectsAvailability(metadata.ok ? metadataResult : { ...metadata, status: null }, token);

  const closedPageComplete = closed.ok
    ? !(closedResult.ok && closedResult.link !== null)
    : null;
  const forecast = deriveForecast({
    observedAt: checkedAt,
    open:
      issueCount.state === "ok"
        ? {
            count: issueCount.value,
            sampled: openIssueItems?.length ?? null,
            complete:
              openIssueItems === null ? null : openSampleComplete,
          }
        : null,
    openItems: openIssueItems
      ? openIssueItems.map(mapForecastIssue)
      : null,
    closedItems: closed.ok
      ? closed.data
          .filter((issue) => !issue.pull_request)
          .map(mapForecastIssue)
      : null,
    closedPageComplete,
    oldestUpdatedAt:
      closed.ok && closed.data.length
        ? (closed.data[closed.data.length - 1]?.updated_at ?? null)
        : null,
  });

  const complete =
    metadata.ok &&
    !receiptHistory?.reason &&
    issueCount.state === "ok" &&
    recentIssues.state === "ok" &&
    pullRequests.state === "ok" &&
    openPullRequests.state === "ok" &&
    blocked.state === "ok" &&
    release.state === "ok" &&
    releasesSection.state === "ok" &&
    liveIdentity.state !== "unknown" &&
    (liveIdentity.state !== "ok" || liveIdentity.branchDifference !== null) &&
    commit.state === "ok" &&
    plan.state === "ok" &&
    history.state === "ok";

  const repo: CommandCentreRepo = {
    repository,
    url,
    links: githubLinks(repository),
    checkedAt,
    archived: metadata.ok ? metadata.data.archived : null,
    defaultBranch: metadata.ok ? metadata.data.default_branch : null,
    issues: { count: issueCount, recent: recentIssues },
    pullRequests,
    openPullRequests,
    blocked,
    release,
    releases: releasesSection,
    receiptHistory,
    liveIdentity,
    projects,
    commit,
    plan,
    history,
    forecast,
    complete,
  };
  return { repo, rateLimit: rate };
}

export interface ReadCommandCentreOptions {
  repository: string;
  token?: string | null;
  now?: number;
  fetch?: typeof fetch;
}

export async function readCommandCentre(
  options: ReadCommandCentreOptions,
): Promise<CommandCentreReport> {
  const repository = options.repository;
  const allowed = commandCentreRepositories.some(
    (entry) => entry.repository === repository,
  );
  if (!allowed)
    throw new Error("Repository is not in the command centre allowlist.");
  const now = options.now ?? Date.now();
  const fetcher = options.fetch ?? fetch;
  const token = readToken(options.token ?? null);
  const cacheSeconds = token
    ? commandCentreCacheSeconds
    : commandCentrePublicCacheSeconds;

  const base = {
    ok: true as const,
    schema: commandCentreSchema,
    source,
    selected: repository,
    repositories: commandCentreRepositories.map((entry) => ({
      repository: entry.repository,
      label: entry.label,
    })),
    limits,
  };

  const key = repository + ":" + (token ? await sourceDigest(token) : "public");
  let cache = repositoryCache.get(fetcher);
  if (!cache) {
    cache = new Map();
    repositoryCache.set(fetcher, cache);
  }
  const cached = cache.get(key);
  if (cached?.result && now - cached.startedAt <= cacheSeconds * 1000) {
    return commandCentreReport.parse({
      ...base,
      fetchedAt: cached.result.repo.checkedAt,
      cached: true,
      cacheSeconds,
      cacheAgeSeconds: Math.max(
        0,
        Math.min(cacheSeconds, Math.floor((now - cached.startedAt) / 1000)),
      ),
      ...cached.result,
    });
  }

  let entry = cached;
  if (!entry || entry.result) {
    entry = { startedAt: now, pending: Promise.resolve().then(() => readRepository(fetcher, repository, token, now)) };
    cache.delete(key);
    cache.set(key, entry);
    while (cache.size > maximumRepositories) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }
  let reading;
  try {
    reading = entry.result = await entry.pending;
  } catch (error) {
    if (cache.get(key) === entry) cache.delete(key);
    throw error;
  }
  const { repo, rateLimit } = reading;
  return commandCentreReport.parse({
    ...base,
    fetchedAt: repo.checkedAt,
    cached: false,
    cacheSeconds,
    cacheAgeSeconds: 0,
    rateLimit,
    repo,
  });
}

async function readPublicProjectEvidence(
  entry: RepositoryEntry, fetcher: typeof fetch, now: number, observed?: CommandCentreRepo["liveIdentity"],
): Promise<ProjectEvidence> {
  const { repository, label } = entry;
  const fetchedAt = new Date(now).toISOString();
  const rate: RateLimit = { limit: null, remaining: null, resetAt: null };
  const read = (path: string) => githubGet(fetcher, `/repos/${repository}${path}`, null, rate);
  const unavailable = (reason: string) => ({ repository, label, fetchedAt, liveIdentity: unknown(reason), receiptHistory: null });
  try {
    const metadataRead = await read("");
    if (!metadataRead.ok && metadataRead.temporary) {
      // The registered public deployment is independent of GitHub's current
      // availability. Keep its observed identity without opening repo reads.
      const liveIdentity = observed ?? await readLiveIdentity(fetcher, entry, now);
      const githubUnavailableReason = metadataRead.reason;
      const receiptHistory = repository === composerProjectRepository ? unknown(githubUnavailableReason) : null;
      return { repository, label, fetchedAt, liveIdentity, receiptHistory, githubUnavailableReason };
    }
    const metadata = parseGithub(githubRepository, metadataRead);
    if (!metadata.ok) return unavailable(metadata.reason);
    if (metadata.data.private !== false || metadata.data.full_name.toLowerCase() !== repository)
      return unavailable("GitHub no longer confirms this as the selected public repository.");
    const name = metadata.data.default_branch;
    const receiptHistoryRead = repository === composerProjectRepository ? readReceiptHistory(read, now) : undefined;
    const readBranch = readDefaultCommit(read, name).then(({ commit, pullHint }) => ({
      name, revision: commit.state === "ok" ? commit.latest?.sha ?? null : null, pullHint,
    }));
    const liveIdentity = await readProjectLiveEvidence(
      fetcher, entry, readBranch, read, read, now, receiptHistoryRead,
      observed ? Promise.resolve(observed) : undefined,
    );
    return { repository, label, fetchedAt, liveIdentity, receiptHistory: (await receiptHistoryRead) ?? null };
  } catch {
    return unavailable("The public project evidence could not be confirmed.");
  }
}

type ProjectEvidence = {
  repository: string;
  label: string;
  fetchedAt: string;
  liveIdentity: CommandCentreRepo["liveIdentity"];
  receiptHistory: CommandCentreRepo["receiptHistory"] | null;
  githubUnavailableReason?: string;
};

async function refreshNewComposerReceipt(
  fetcher: typeof fetch,
  project: ProjectEvidence,
  live: Extract<CommandCentreRepo["liveIdentity"], { state: "ok" }>,
  now: number,
): Promise<ProjectEvidence> {
  const rate: RateLimit = { limit: null, remaining: null, resetAt: null };
  const read = (path: string) => githubGet(fetcher, `/repos/${composerProjectRepository}${path}`, null, rate);
  const response = await read("");
  if (!response.ok && response.temporary) return project;
  const metadata = parseGithub(githubRepository, response);
  if (!metadata.ok || metadata.data.private !== false || metadata.data.full_name.toLowerCase() !== composerProjectRepository) {
    const reason = metadata.ok ? "GitHub no longer confirms this as the selected public repository." : metadata.reason;
    return { ...project, liveIdentity: unknown(reason), receiptHistory: null };
  }
  const history = await readReceiptHistory(read, now);
  if (history.state !== "ok") return project;
  const match = history.items.find(({ revision }) => revision === live.revision);
  if (!match) return project;
  const { url, stage, issues, verificationScope } = match;
  return {
    ...project, receiptHistory: history,
    liveIdentity: { ...live, receipt: { url, stage, issues, ...(verificationScope && { verificationScope }) } },
  };
}

type EvidenceRead<T> = { until: number; result: Promise<T> };
type ProjectEvidenceRead = EvidenceRead<ProjectEvidence> & { receiptRetryUntil: number };
type ScopedProjectEvidence = ProjectEvidence & {
  releaseComparisons?: { revision: string; production: ReturnType<typeof compareReleaseToProduction> }[];
};
type ProjectEvidenceCache = {
  projects: Map<string, ProjectEvidenceRead>;
  recentBuilds: Map<string, EvidenceRead<ProjectEvidence> & { base: ProjectEvidenceRead }>;
  portfolio?: EvidenceRead<ScopedProjectEvidence[]>;
};
let projectEvidenceCaches = new WeakMap<typeof fetch, ProjectEvidenceCache>();

function getProjectEvidenceCache(fetcher: typeof fetch) {
  let cache = projectEvidenceCaches.get(fetcher);
  if (!cache) {
    cache = { projects: new Map(), recentBuilds: new Map() };
    projectEvidenceCaches.set(fetcher, cache);
  }
  return cache;
}

function readSelectedProject(
  entry: RepositoryEntry, fetcher: typeof fetch, now: number, observed?: CommandCentreRepo["liveIdentity"],
) {
  const cache = getProjectEvidenceCache(fetcher);
  const cached = cache.projects.get(entry.repository);
  if (!observed && cached && now < cached.until) return cached;
  const result = readPublicProjectEvidence(entry, fetcher, now, observed);
  const reading = {
    until: now + commandCentrePublicCacheSeconds * 1000,
    receiptRetryUntil: observed ? now + newReleaseReceiptWindowMs : 0,
    result,
  };
  cache.projects.set(entry.repository, reading);
  if (observed) cache.portfolio = undefined;
  void result.then(({ liveIdentity, receiptHistory }) => {
    if (liveIdentity.state !== "ok" || liveIdentity.matchesDefaultBranch === null ||
        receiptHistory?.state === "unknown" || receiptHistory?.reason) {
      reading.until = Math.min(reading.until, Date.now() + 60_000);
    }
  });
  return reading;
}

function readCurrentProject(entry: RepositoryEntry, fetcher: typeof fetch, now: number) {
  const cache = getProjectEvidenceCache(fetcher);
  const base = readSelectedProject(entry, fetcher, now);
  const recent = cache.recentBuilds.get(entry.repository);
  if (recent?.base === base && now < recent.until) return recent;

  const until = Math.min(base.until, now + commandCentreCacheSeconds * 1000);
  const result = base.result.then(async (project) => {
    const prior = project.liveIdentity;
    if (prior.state !== "ok" || now - Date.parse(prior.fetchedAt) < commandCentreCacheSeconds * 1000) return project;
    const current = await readLiveIdentity(fetcher, entry, now);
    if (current.state !== "ok") return { ...project, liveIdentity: current };
    if (current.revision !== prior.revision || current.app !== prior.app) {
      // The provider route is public, but refreshed repository evidence still
      // passes GitHub's public visibility check before any follow-up request.
      if (cache.projects.get(entry.repository) !== base) return readSelectedProject(entry, fetcher, now).result;
      return readSelectedProject(entry, fetcher, now, current).result;
    }
    const { fetchedAt, builtAt } = current;
    const live = { ...prior, fetchedAt, builtAt };
    const observed = { ...project, liveIdentity: live };
    const sourceAge = now - Date.parse(current.sourceCommittedAt ?? "");
    const recentSource = sourceAge >= 0 && sourceAge < newReleaseReceiptWindowMs;
    if (entry.repository !== composerProjectRepository || live.receipt ||
        (!recentSource && now >= base.receiptRetryUntil)) return observed;

    // The receipt is filed after deployment; poll only recent builds missing one.
    const refreshed = await refreshNewComposerReceipt(fetcher, observed, live, now);
    if (cache.projects.get(entry.repository) !== base) return readSelectedProject(entry, fetcher, now).result;
    if (refreshed !== observed) {
      base.result = Promise.resolve(refreshed);
      if (refreshed.liveIdentity.state === "unknown")
        base.until = Math.min(base.until, now + commandCentreCacheSeconds * 1000);
    }
    return refreshed;
  });
  const reading = { base, until, result };
  cache.recentBuilds.set(entry.repository, reading);
  void result.then(() => { reading.until = Math.min(reading.until, base.until); });
  return reading;
}

export function readProjectEvidence(fetcher: typeof fetch = fetch) {
  const now = Date.now();
  const cache = getProjectEvidenceCache(fetcher);
  if (cache.portfolio && now < cache.portfolio.until) return cache.portfolio.result;
  const projects = commandCentreRepositories
    .filter(({ repository }) => projectUnderstandingAvailable(repository))
    .map((entry) => readCurrentProject(entry, fetcher, now));
  const result = Promise.all(projects.map(({ result }) => result)).then((evidence) => evidence.map((project) => {
    const { repository, liveIdentity, receiptHistory } = project;
    if (receiptHistory?.state !== "ok") return project;
    return {
      ...project,
      releaseComparisons: receiptHistory.items.map(({ revision }) => ({
        revision, production: compareReleaseToProduction(repository, revision, liveIdentity),
      })),
    };
  }));
  const reading = { until: Math.min(...projects.map(({ until }) => until)), result };
  cache.portfolio = reading;
  void result.then(() => { reading.until = Math.min(...projects.map(({ until }) => until)); });
  return result;
}

function reject(code: string, message: string, status: number): never {
  throw new PluginRouteError(code, message, status);
}

export async function manageCommandCentre(
  ctx: Context,
  runtime: Runtime,
  fetcher: typeof fetch = fetch,
) {
  if (!ctx.user?.id || !isCreatorRole(ctx.user.role))
    return reject(
      "FORBIDDEN",
      "The command centre requires a signed-in Composer creator.",
      403,
    );
  if (ctx.request.method !== "GET")
    return reject("METHOD_NOT_ALLOWED", "This view is read-only.", 405);
  const url = new URL(ctx.request.url);
  const origin = ctx.request.headers.get("Origin");
  if (origin !== null && origin !== url.origin)
    return reject(
      "FORBIDDEN",
      "Open this view from Composer administration.",
      403,
    );

  const input =
    ctx.input && typeof ctx.input === "object" && !Array.isArray(ctx.input)
      ? (ctx.input as Record<string, unknown>)
      : {};
  if (input.view === "portfolio") {
    if (Object.keys(input).some((key) => key !== "view" && key !== "project") ||
        (input.project !== undefined && typeof input.project !== "string"))
      return reject("INVALID", "Choose a project from the portfolio.", 400);
    const context = projectMapInventoryRead(typeof input.project === "string" ? input.project : undefined);
    if (!context.projects.length)
      return reject("INVALID", "Choose a project from the portfolio.", 400);
    return {
      ...context,
      maestro: {
        platform: "App Composer",
        focusDecision: composerFocusDecisionUrl,
        guidance: "https://github.com/loftwah/app-composer/blob/main/docs/project-map.md#choose-the-work",
      },
    };
  }
  const extra = Object.keys(input).filter((key) => key !== "repo" && key !== "view");
  if (extra.length)
    return reject(
      "INVALID",
      "Choose a repository and an optional supported view.",
      400,
    );
  const requested =
    input.repo === undefined
      ? commandCentreRepositories[0].repository
      : input.repo;
  if (
    typeof requested !== "string" ||
    !commandCentreRepositories.some((entry) => entry.repository === requested)
  )
    return reject(
      "INVALID",
      "Choose one of the allowlisted Composer repositories.",
      400,
    );

  const entry = commandCentreRepositories.find(({ repository }) => repository === requested)!;
  if (input.view !== undefined && (input.view !== "understanding" || !projectUnderstandingAvailable(entry.repository)))
    return reject("INVALID", "Choose a project that supports Project Understanding.", 400);

  const canFileProjectFeedback = ctx.user.role === 50 && !ctx.request.headers.has("Authorization");
  try {
    if (input.view === "understanding") {
      const { repository, fetchedAt, liveIdentity, receiptHistory } = await readCurrentProject(entry, fetcher, Date.now()).result;
      return commandCentreUnderstandingReport.parse({
        ok: true, schema: commandCentreSchema, mode: "understanding", source,
        selected: repository, fetchedAt, canFileProjectFeedback,
        repositories: commandCentreRepositories.map(({ repository, label }) => ({ repository, label })),
        repo: { repository, url: `https://github.com/${repository}`, liveIdentity, receiptHistory: receiptHistory ?? undefined },
      });
    }
    // Return the plain report object, not a raw Response. EmDash wraps plain
    // plugin route results as `{ success: true, data: report }`; returning a
    // Response would serialize it as an empty `data: {}` for the admin page.
    const report = await readCommandCentre({
      repository: requested,
      token: prioritySourceToken(runtime),
      fetch: fetcher,
    });
    return { ...report, canFileProjectFeedback };
  } catch (error) {
    const failure = error instanceof z.ZodError
      ? error.issues.slice(0, 6).map(({ code, path }) => ({ code, path }))
      : error instanceof Error && error.message.includes("I/O on behalf of a different request")
        ? "cross-request I/O"
        : error instanceof TypeError ? "type error" : "unexpected read failure";
    console.warn("Command centre source read failed", {
      view: input.view === "understanding" ? "understanding" : "full",
      failure,
    });
    return reject(
      "UNAVAILABLE",
      "The command centre could not confirm a valid source reading. Nothing is shown as complete.",
      503,
    );
  }
}
