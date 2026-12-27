import "../styles/loading.css";
import { LinkButton } from "@cloudflare/kumo";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  commandCentreReport,
  commandCentreUnderstandingReport,
  compareReleaseToProduction,
  findIssueReleaseReceipt,
  utcClock,
  type CommandCentreChecksSection,
  type CommandCentreForecast,
  type CommandCentreForecastObservations,
  type CommandCentreHistoryItem,
  type CommandCentreIssueReference,
  type CommandCentrePlanItem,
  type CommandCentrePullRequestItem,
  type CommandCentreReport,
  type CommandCentreUnderstandingReport,
  type CommandCentreRepo,
  type CommandCentreReviewSection,
  type CommandCentreUnknownSection,
} from "../lib/command-centre-contract";
import {
  commandCentreUrl,
  composerFocusDecisionUrl,
  composerIssueReviewUrl,
  composerPrioritiesUrl,
  composerProjectRepository,
  mediaStudioProjectRepository,
  priorityCandidates,
  priorityDecisionId,
  priorityReceiptTiming,
  prioritySourceReturnUrl,
  projectUnderstandingAvailable,
  withCommandCentreReturn,
  type CommandCentreView,
} from "../lib/composer-priority-decision";
import { decisionResponseUrl } from "../lib/portfolio-decision-contract";
import { importantAdminLinksPath } from "../lib/important-admin-links.mjs";
import { ownerFocusStatus, useComposerPriorities } from "../lib/composer-priority-client";
import type { ComposerPriorityStatus } from "../lib/composer-priorities.ts";
import { projectMapInventory } from "../lib/project-map-inventory.ts";
import { Explain } from "../components/Explain";
import OwnerFeedback, { ProjectEvidenceRequests } from "../components/OwnerFeedback";
import { mapStations, type MapStation } from "../components/ProjectMap";
import { GameCapturePanel } from "./game-capture-panel";
import { ProjectMapPanel } from "./project-map-panel";
import { bindControlMaterial } from "../browser/control-material.ts";
import "./command-centre-page.css";

const base = "/_emdash/api/plugins/composer-stacks/commandCentreRead";

// The page uses EmDash's apiFetch and parseApiResponse so the request carries
// `X-EmDash-Request: 1` and the `{ success, data }` envelope is unwrapped before
// the contract validates the report.
export async function loadCommandCentre(
  repo: string,
  signal: AbortSignal,
  understandingOnly = false,
): Promise<CommandCentreReport | CommandCentreUnderstandingReport> {
  const params = new URLSearchParams();
  if (repo) params.set("repo", repo);
  if (understandingOnly) params.set("view", "understanding");
  const response = await apiFetch(
    base + (params.size ? "?" + params : ""),
    { cache: "no-store", signal },
  );
  const raw = await parseApiResponse<unknown>(
    response,
    "The command centre is unavailable. Sign in as a creator and try again.",
  );
  const parsed = (understandingOnly ? commandCentreUnderstandingReport : commandCentreReport).safeParse(raw);
  if (!parsed.success)
    throw new Error("The command centre returned an unexpected shape.");
  return parsed.data;
}

let timestampFormat: Intl.DateTimeFormat | undefined;
let dayFormat: Intl.DateTimeFormat | undefined;

function stamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "an unreadable time";
  timestampFormat ??= new Intl.DateTimeFormat("en-AU", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
    timeZoneName: "short",
  });
  return timestampFormat.format(date);
}

function dayStamp(value: string | null) {
  if (!value) return "an unreadable date";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "an unreadable date";
  dayFormat ??= new Intl.DateTimeFormat("en-AU", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  });
  return dayFormat.format(date);
}

function Unknown({
  section,
  checkedAt,
}: {
  section: CommandCentreUnknownSection;
  checkedAt: string;
}) {
  return (
    <p className="cc-unknown" data-state="unknown">
      <strong>Unknown</strong> — checked at {utcClock(checkedAt)} UTC.{" "}
      {section.reason}
    </p>
  );
}

function CountStat({
  label,
  value,
  checkedAt,
  href,
  note,
}: {
  label: string;
  value: CommandCentreRepo["issues"]["count"];
  checkedAt: string;
  href: string;
  note?: string;
}) {
  return (
    <article className="cc-stat" data-state={value.state}>
      <p className="cc-stat-label">{label}</p>
      {value.state === "ok" ? (
        <p className="cc-stat-value">
          <a href={href} rel="noreferrer noopener" target="_blank">
            {value.value}
          </a>
        </p>
      ) : (
        <Unknown section={value} checkedAt={checkedAt} />
      )}
      {note && <p className="cc-stat-note">{note}</p>}
    </article>
  );
}

function ReleaseStat({
  section,
  checkedAt,
}: {
  section: CommandCentreRepo["release"];
  checkedAt: string;
}) {
  return (
    <article className="cc-stat" data-state={section.state}>
      <p className="cc-stat-label">Latest release</p>
      {section.state === "unknown" ? (
        <Unknown section={section} checkedAt={checkedAt} />
      ) : section.latest ? (
        <>
          <p className="cc-stat-value">
            <a
              href={section.latest.url}
              rel="noreferrer noopener"
              target="_blank"
            >
              {section.latest.tag}
            </a>
          </p>
          <p className="cc-stat-note">
            {section.latest.prerelease ? "Pre-release · " : ""}
            {section.latest.publishedAt
              ? `Published ${stamp(section.latest.publishedAt)}`
              : "The source recorded no publication date."}
          </p>
        </>
      ) : (
        <p className="cc-stat-none">No release recorded</p>
      )}
    </article>
  );
}

function CommitStat({
  section,
  repo,
  checkedAt,
}: {
  section: CommandCentreRepo["commit"];
  repo: CommandCentreRepo;
  checkedAt: string;
}) {
  return (
    <article className="cc-stat" data-state={section.state}>
      <p className="cc-stat-label">Latest commit</p>
      {section.state === "unknown" ? (
        <Unknown section={section} checkedAt={checkedAt} />
      ) : section.latest ? (
        <>
          <p className="cc-stat-value cc-sha">
            <a
              href={section.latest.url}
              rel="noreferrer noopener"
              target="_blank"
            >
              {section.latest.sha.slice(0, 12)}
            </a>
          </p>
          <p className="cc-stat-note">
            {repo.defaultBranch ?? "Default branch"} ·{" "}
            {stamp(section.latest.committedAt)}
          </p>
        </>
      ) : (
        <p className="cc-stat-none">No commit reported</p>
      )}
    </article>
  );
}

const checkLabels: Record<CommandCentreChecksSection["value"], string> = {
  success: "Checks passed",
  pending: "Checks pending",
  failure: "Checks failing",
  none: "No check result",
  stale: "Checks stale",
  unknown: "Check result not recognised",
};

const reviewLabels: Record<CommandCentreReviewSection["value"], string> = {
  approved: "Approved by reviewers",
  changes_requested: "Changes requested",
  review_required: "Review required",
  none: "No review submitted",
};

const mergeableLabels: Record<string, string> = {
  behind: "behind the base branch",
  blocked: "merge blocked",
  clean: "mergeable",
  dirty: "merge conflict",
  draft: "draft",
  unstable: "unstable checks",
  unknown: "state not recognised",
};

function PullFlag({
  label,
  section,
  checkedAt,
}: {
  label: string;
  section: CommandCentrePullRequestItem["review"] | CommandCentrePullRequestItem["checks"];
  checkedAt: string;
}) {
  if (section.state === "unknown")
    return (
      <div className="cc-flag" data-state="unknown">
        <span className="cc-flag-kind">{label}</span>
        <Unknown section={section} checkedAt={checkedAt} />
      </div>
    );
  const value =
    "value" in section ? section.value : undefined;
  const text =
    value === undefined
      ? "Unknown"
      : label === "Review"
        ? (reviewLabels[value as CommandCentreReviewSection["value"]] ??
          "Review state not recognised")
        : (checkLabels[value as CommandCentreChecksSection["value"]] ??
          "Check state not recognised");
  // "No result", "stale" and "unknown" look clean at a glance, so they carry
  // the counted basis in the row instead of only a title attribute.
  const explain =
    value === "none" || value === "stale" || value === "unknown"
      ? section.detail
      : null;
  return (
    <div className="cc-flag" data-state={value ?? "unknown"}>
      <span className="cc-flag-kind">{label}</span>
      <span className="cc-flag-value">{text}</span>
      {explain && <span className="cc-flag-detail">{explain}</span>}
    </div>
  );
}

function PullRequestsLens({
  repo,
  checkedAt,
}: {
  repo: CommandCentreRepo;
  checkedAt: string;
}) {
  const section = repo.openPullRequests;
  const count = repo.pullRequests;
  return (
    <section className="cc-section" aria-labelledby="cc-pulls-title">
      <div className="cc-section-head">
        <h3 id="cc-pulls-title">Open pull requests and review state</h3>
        {section.state === "ok" && (
          <p className="cc-bounded">
            {section.items.length} shown ·{" "}
            {section.complete
              ? "complete open list"
              : `one page of ${section.scanned}`}
          </p>
        )}
      </div>
      {section.state === "unknown" ? (
        <Unknown section={section} checkedAt={checkedAt} />
      ) : section.items.length > 0 ? (
        <ul className="cc-pulls">
          {section.items.map((pull) => (
            <li key={pull.number}>
              <p className="cc-issue-title">
                <a href={pull.url} rel="noreferrer noopener" target="_blank">
                  <span className="cc-issue-number">#{pull.number}</span>{" "}
                  {pull.title}
                </a>
                {pull.draft && <span className="cc-badge">Draft</span>}
              </p>
              <p className="cc-issue-meta">
                {pull.author ? `${pull.author} · ` : ""}Updated{" "}
                {stamp(pull.updatedAt)} ·{" "}
                {pull.mergeableState
                  ? (mergeableLabels[pull.mergeableState] ??
                    "state not recognised")
                  : "merge state not reported"}
              </p>
              <p className="cc-issue-meta">
                {pull.requestedReviewers.length > 0
                  ? `Requested: ${pull.requestedReviewers.join(", ")}`
                  : "No reviewer is requested."}
              </p>
              <div className="cc-flags">
                <PullFlag
                  label="Review"
                  section={pull.review}
                  checkedAt={checkedAt}
                />
                <PullFlag
                  label="Checks"
                  section={pull.checks}
                  checkedAt={checkedAt}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : count.state === "ok" && count.value === 0 ? (
        <p className="cc-none" data-state="none">
          No open pull request. The source reported none for this repository at{" "}
          {stamp(checkedAt)}.
        </p>
      ) : (
        <p className="cc-none" data-state="none">
          No open pull request appeared in this bounded page. That is not a claim
          that none is open.
        </p>
      )}
      <p className="cc-hint">
        A pull request is not an issue. A passing check, an approving review or a
        merged pull request is not a live release.
      </p>
    </section>
  );
}

function LiveIdentityStat({
  section,
  checkedAt,
}: {
  section: CommandCentreRepo["liveIdentity"];
  checkedAt: string;
}) {
  return (
    <article className="cc-stat" data-state={section.state}>
      <p className="cc-stat-label">Live release identity</p>
      {section.state === "ok" ? (
        <>
          <p className="cc-stat-value cc-sha">
            <a href={section.url} rel="noreferrer noopener" target="_blank">
              {section.revision.slice(0, 12)}
            </a>
          </p>
          <p className="cc-stat-note">
            {section.matchesDefaultBranch === true
              ? "Matches the latest default-branch commit."
              : section.matchesDefaultBranch === false
                ? "Does not match the latest default-branch commit."
                : "The default-branch commit is unknown, so no comparison is made."}
          </p>
        </>
      ) : section.state === "not-configured" ? (
        <>
          <p className="cc-stat-none">Not configured</p>
          <p className="cc-stat-note">{section.reason}</p>
        </>
      ) : (
        <Unknown section={section} checkedAt={checkedAt} />
      )}
    </article>
  );
}

function BranchDifference({ difference, repoUrl }: {
  difference: Extract<CommandCentreRepo["liveIdentity"], { state: "ok" }>["branchDifference"];
  repoUrl: string;
}) {
  if (!difference) return <p className="cc-hint">GitHub could not confirm the commit counts for these revisions.</p>;
  const { ahead, behind, paths } = difference;
  const commits = (count: number) => `${count} ${count === 1 ? "commit" : "commits"}`;
  return (
    <>
      <p className="cc-hint">
        {ahead && behind
          ? `${commits(ahead)} only on the default branch and ${commits(behind)} only in production.`
          : ahead
            ? `The default branch is ${commits(ahead)} ahead of production.`
            : `Production is ${commits(behind)} ahead of the default branch.`}
      </p>
      {difference.commits && (
        <details className="cc-evidence-disclosure">
          <summary>Commits on the default branch since production</summary>
          <ul className="cc-understanding-questions">
            {difference.commits.map(({ sha, subject }) => (
              <li key={sha}><a href={`${repoUrl}/commit/${sha}`}>{subject}</a></li>
            ))}
          </ul>
          {ahead > difference.commits.length && (
            <p className="cc-hint">Showing the first {difference.commits.length} commits. Open the comparison for the full list.</p>
          )}
        </details>
      )}
      {paths.length > 0 && (
        <details className="cc-evidence-disclosure">
          <summary>Changed paths in the GitHub comparison</summary>
          <ul className="cc-understanding-questions">
            {paths.map((path) => <li key={path}><code>{path}</code></li>)}
          </ul>
          {paths.length === 5 && <p className="cc-hint">Showing five changed paths. Open the comparison to see the full diff.</p>}
        </details>
      )}
    </>
  );
}

function ReceiptIssues({ issues, repository = composerProjectRepository }: { issues: number[]; repository?: string }) {
  if (!issues.length) return null;
  return (
    <p className="cc-meta">
      Related {issues.length === 1 ? "issue" : "issues"}{" "}
      {issues.map((number, index) => (
        <span key={number}>
          {index > 0 && ", "}
          <a href={`https://github.com/${repository}/issues/${number}`}>#{number}</a>
        </span>
      ))}
    </p>
  );
}

function DeployedChange({
  repository,
  identity,
}: {
  repository: string;
  identity: Extract<CommandCentreRepo["liveIdentity"], { state: "ok" }>;
}) {
  const repoUrl = `https://github.com/${repository}`;
  const releaseRecord = projectUnderstandingAvailable(repository) ? `${repoUrl}/issues/11` : null;
  const receipt = identity.receipt;
  const branchRevision = identity.matchesDefaultBranch === false
    ? identity.defaultBranchCommit
    : null;
  return (
    <>
      {identity.mergedPullRequest && (
        <p>Released change <a href={identity.mergedPullRequest.url}>{identity.mergedPullRequest.title}</a>.</p>
      )}
      {identity.mergedPullRequest === null && (
        <p>GitHub did not confirm an exact merged pull request for this revision.</p>
      )}
      {branchRevision && <BranchDifference difference={identity.branchDifference} repoUrl={repoUrl} />}
      <div className="cc-work-links">
        <a href={`${repoUrl}/commit/${identity.revision}`}>View the deployed source</a>
        {branchRevision && (
          <>
            <a href={`${repoUrl}/commit/${branchRevision}`}>View the default-branch source</a>
            <a href={`${repoUrl}/compare/${identity.revision}..${branchRevision}`}>Compare deployed source with the default branch</a>
          </>
        )}
        {releaseRecord && (
          <a href={receipt?.url ?? releaseRecord}>
            {receipt ? "Read this release receipt" : repository === mediaStudioProjectRepository ? "Read Studio’s MCP release notes" : "Read the release receipts"}
          </a>
        )}
      </div>
      {receipt && <ReceiptIssues issues={receipt.issues} repository={repository} />}
      {releaseRecord && (
        <p className="cc-hint">
          {receipt?.stage === "verified"
            ? receipt.verificationScope ?? "The receipt records a live behaviour check. Open it for the verification scope."
            : receipt?.stage === "deployed"
              ? receipt.verificationScope
                ? `Deployment recorded. ${receipt.verificationScope}`
                : "The receipt records deployment. A live behaviour check is unconfirmed here."
              : "No release receipt for this exact revision was found in the available records."}
        </p>
      )}
    </>
  );
}

function LiveIdentitySection({
  repo,
  checkedAt,
}: {
  repo: CommandCentreRepo;
  checkedAt: string;
}) {
  const section = repo.liveIdentity;
  return (
    <section className="cc-section" aria-labelledby="cc-live-title">
      <div className="cc-section-head">
        <h4 id="cc-live-title">Live release identity</h4>
        <p className="cc-bounded">A second, independent release source</p>
      </div>
      {section.state === "ok" ? (
        <div className="cc-live" data-state="ok">
          <p>
            <a href={section.url} rel="noreferrer noopener" target="_blank">
              {section.url}
            </a>
          </p>
          <p className="cc-issue-meta">
            Revision <code>{section.revision}</code>
            {section.app ? ` · app ${section.app}` : ""} · fetched{" "}
            {stamp(section.fetchedAt)}
            {section.builtAt ? ` · built ${stamp(section.builtAt)}` : ""}
            {section.readVia ? ` · read via ${section.readVia}` : ""}
          </p>
          <p className="cc-issue-meta">
            {section.matchesDefaultBranch === true
              ? `Matches the latest commit on ${repo.defaultBranch ?? "the default branch"}.`
              : section.matchesDefaultBranch === false
                ? `Does not match the latest commit on ${repo.defaultBranch ?? "the default branch"}${
                    section.defaultBranchCommit
                      ? ` (${section.defaultBranchCommit.slice(0, 12)})`
                      : ""
                  }.`
                : "The default-branch commit is unknown, so whether this matches is not claimed."}
          </p>
          <DeployedChange repository={repo.repository} identity={section} />
          <p className="cc-hint">
            Deployment evidence from the published build identity. Verify the
            affected behaviour separately.
          </p>
        </div>
      ) : section.state === "not-configured" ? (
        <p className="cc-none" data-state="none">
          <strong>Not configured.</strong> {section.reason}
        </p>
      ) : (
        <Unknown section={section} checkedAt={checkedAt} />
      )}
    </section>
  );
}

function ProjectsSection({ repo }: { repo: CommandCentreRepo }) {
  const projects = repo.projects;
  return (
    <section className="cc-section" aria-labelledby="cc-projects-title">
      <div className="cc-section-head">
        <h3 id="cc-projects-title">Projects V2 availability</h3>
        <p className="cc-bounded">Credential probe only</p>
      </div>
      <p className="cc-none" data-state={projects.state}>
        <strong>
          {projects.state === "unavailable"
            ? "Unavailable"
            : "Credential reports project access"}
        </strong>{" "}
        — {projects.reason}
      </p>
      <p className="cc-hint">
        No project board, field, item or status is inferred from issues or pull
        requests.
      </p>
    </section>
  );
}

function FactsNote() {
  return (
    <section className="cc-facts" aria-labelledby="cc-facts-title">
      <h3 id="cc-facts-title">Three different facts</h3>
      <ul>
        <li>
          <strong>Issue state</strong> — what the tracker still has open. A
          closed issue is not a deployment.
        </li>
        <li>
          <strong>Pull-request and review state</strong> — what is proposed,
          reviewed and checked. A green pull request is not a live release.
        </li>
        <li>
          <strong>Live release identity</strong> — what a deployment says it was
          built from, read from its own public build identity where one is
          published.
        </li>
      </ul>
      <p className="cc-hint">
        These are read separately and none is derived from another. Where a fact
        was not read, it stays unknown with the reason.
      </p>
    </section>
  );
}

function CopyLink({ url, label = "Copy link" }: { url: string; label?: string }) {  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <span className="cc-copy-wrap">
      <button
        type="button"
        className="cc-copy"
        onClick={() => {
          void (async () => {
            try {
              await navigator.clipboard.writeText(url);
              setStatus("copied");
            } catch {
              setStatus("failed");
            }
          })();
        }}
      >
        {status === "copied" ? "Copied" : label}
      </button>
      <span className="cc-copy-status" role="status" aria-live="polite">
        {status === "copied"
          ? "Link copied to the clipboard."
          : status === "failed"
            ? "Copy was blocked. Open the link instead."
            : ""}
      </span>
    </span>
  );
}

function BlockedSection({
  section,
  checkedAt,
}: {
  section: CommandCentreRepo["blocked"];
  checkedAt: string;
}) {
  return (
    <section className="cc-section" aria-labelledby="cc-blocked-title">
      <div className="cc-section-head">
        <h3 id="cc-blocked-title">Blocked and needs attention</h3>
        <p className="cc-bounded">Real source labels only</p>
      </div>
      {section.state === "unknown" ? (
        <Unknown section={section} checkedAt={checkedAt} />
      ) : section.state === "ok" && section.labels.length === 0 ? (
        <p className="cc-none" data-state="none">
          None — this repository defines no blocked or needs-attention label.
        </p>
      ) : (
        <ul className="cc-blocked-list">
          {section.labels.map((label) => (
            <li key={label.name}>
              <code>{label.name}</code>
              <span>
                {label.count} open issue{label.count === 1 ? "" : "s"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentIssues({
  repo,
  checkedAt,
}: {
  repo: CommandCentreRepo;
  checkedAt: string;
}) {
  const recent = repo.issues.recent;
  const count = repo.issues.count;
  return (
    <section className="cc-section" aria-labelledby="cc-recent-title">
      <div className="cc-section-head">
        <h3 id="cc-recent-title">Recently updated open issues</h3>
        {recent.state === "ok" && (
          <p className="cc-bounded">
            Up to five · one page of {recent.scanned} open items
          </p>
        )}
      </div>
      {recent.state === "unknown" ? (
        <Unknown section={recent} checkedAt={checkedAt} />
      ) : recent.items.length > 0 ? (
        <ol className="cc-issues">
          {recent.items.map((issue) => (
            <li key={issue.number}>
              <p className="cc-issue-title">
                <a href={issue.url} rel="noreferrer noopener" target="_blank">
                  <span className="cc-issue-number">#{issue.number}</span>{" "}
                  {issue.title}
                </a>
              </p>
              <p className="cc-issue-meta">
                Updated {stamp(issue.updatedAt)}
                {issue.reopened ? " · reopened" : ""}
              </p>
              {issue.labels.length > 0 && (
                <ul className="cc-labels" aria-label="Issue labels">
                  {issue.labels.map((label) => (
                    <li key={label}>{label}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      ) : count.state === "ok" && count.value === 0 ? (
        <div className="cc-empty" data-state="empty">
          <p>
            <strong>No open issues.</strong> The source reported no open issues
            for this repository at {stamp(checkedAt)}.
          </p>
          {repo.pullRequests.state === "ok" && repo.pullRequests.value > 0 && (
            <p>
              {repo.pullRequests.value} open pull request
              {repo.pullRequests.value === 1 ? " is" : "s are"} counted
              separately, not as issues.
            </p>
          )}
          {repo.links.newIssue && (
            <p>
              <a
                href={repo.links.newIssue}
                rel="noreferrer noopener"
                target="_blank"
              >
                Open the issue chooser
              </a>{" "}
              to start the first one.
            </p>
          )}
        </div>
      ) : (
        <p className="cc-none" data-state="none">
          No open issue appeared in the bounded window.{" "}
          {recent.complete
            ? "This read found no incoming issues."
            : "This is not a claim that nothing is open; the window was full of pull requests."}
        </p>
      )}
      {recent.state === "ok" && !recent.complete && recent.items.length > 0 && (
        <p className="cc-hint">
          The 100-item window was full, so only the five most recently updated
          issues are shown.
        </p>
      )}
    </section>
  );
}

function referenceLabel(reference: CommandCentreIssueReference, repo: string) {
  const title = reference.title ? ` — ${reference.title}` : "";
  return `${reference.repository === repo ? `#${reference.number}` : `${reference.repository}#${reference.number}`}${title}`;
}

function ReferenceLink({
  reference,
  repo,
}: {
  reference: CommandCentreIssueReference;
  repo: string;
}) {
  const label = referenceLabel(reference, repo);
  if (!reference.url) return <code>{label}</code>;
  return (
    <a href={reference.url} rel="noreferrer noopener" target="_blank">
      {label}
    </a>
  );
}

function planRow(
  item: CommandCentrePlanItem,
  repo: string,
): ReactNode {
  const relationships: React.ReactNode[] = [];
  if (item.parent)
    relationships.push(
      <li key="parent">
        <span className="cc-relation-kind">Parent</span>{" "}
        <ReferenceLink reference={item.parent} repo={repo} />
      </li>,
    );
  for (const child of item.children)
    relationships.push(
      <li key={`child-${child.repository}-${child.number}`}>
        <span className="cc-relation-kind">Sub-issue</span>{" "}
        <ReferenceLink reference={child} repo={repo} />
      </li>,
    );
  for (const blocker of item.blockers)
    relationships.push(
      <li key={`blocker-${blocker.repository}-${blocker.number}`}>
        <span className="cc-relation-kind">Blocked by</span>{" "}
        <ReferenceLink reference={blocker} repo={repo} />
      </li>,
    );
  for (const pull of item.pullRequests)
    relationships.push(
      <li key={`pull-${pull.repository}-${pull.number}`}>
        <span className="cc-relation-kind">Pull request</span>{" "}
        <ReferenceLink reference={pull} repo={repo} />{" "}
        <span className="cc-relation-note">state not read</span>
      </li>,
    );

  const blocked = item.blockedByLabel
    ? "Blocked label"
    : item.blockers.length
      ? "Declared blocker"
      : item.reopened
        ? "Reopened"
        : "—";

  return (
    <tr key={item.number}>
      <th scope="row" data-label="Issue">
        <a href={item.url} rel="noreferrer noopener" target="_blank">
          <span className="cc-issue-number">#{item.number}</span> {item.title}
        </a>
        <span className="cc-row-meta">
          Updated {stamp(item.updatedAt)}
          {item.reopened ? " · reopened" : ""}
        </span>
        {item.labels.length > 0 && (
          <span className="cc-row-labels">{item.labels.join(" · ")}</span>
        )}
      </th>
      <td data-label="Milestone">
        {item.milestone ? (
          <>
            {item.milestone.url ? (
              <a
                href={item.milestone.url}
                rel="noreferrer noopener"
                target="_blank"
              >
                {item.milestone.title}
              </a>
            ) : (
              item.milestone.title
            )}
            {item.milestone.dueOn && (
              <span className="cc-row-meta">
                Due {dayStamp(item.milestone.dueOn)}
              </span>
            )}
          </>
        ) : (
          <span className="cc-row-meta">Not recorded</span>
        )}
      </td>
      <td data-label="Relationships">
        {relationships.length > 0 ? (
          <ul className="cc-relations">{relationships}</ul>
        ) : item.linkState === "unknown" ? (
          <span className="cc-row-meta">
            Unknown. The issue body was unavailable or incomplete.
          </span>
        ) : (
          <span className="cc-row-meta">
            No explicit parent, sub-issue, blocker or pull-request reference.
          </span>
        )}
      </td>
      <td data-label="Attention">
        <span className="cc-row-meta">{blocked}</span>
      </td>
      <td data-label="Actions">
        <span className="cc-actions">
          <a
            href={item.url}
            rel="noreferrer noopener"
            target="_blank"
            className="cc-action"
          >
            Open issue
          </a>
          {item.pullRequests[0]?.url && (
            <a
              href={item.pullRequests[0].url}
              rel="noreferrer noopener"
              target="_blank"
              className="cc-action"
            >
              Review PR
            </a>
          )}
          <CopyLink url={item.url} />
        </span>
      </td>
    </tr>
  );
}

function PlanLens({ report }: { report: CommandCentreReport }) {
  const repo = report.repo;
  const plan = repo.plan;
  return (
    <section className="cc-section cc-lens" aria-labelledby="cc-plan-title">
      <div className="cc-section-head">
        <h3 id="cc-plan-title">Plan and dependencies</h3>
        {plan.state === "ok" && (
          <p className="cc-bounded">
            {plan.items.length} open items ·{" "}
            {plan.complete ? "complete open-issue sample" : "bounded sample"} ·
            one page of {plan.scanned}
          </p>
        )}
      </div>
      {plan.state === "unknown" ? (
        <Unknown section={plan} checkedAt={repo.checkedAt} />
      ) : plan.items.length === 0 ? (
        plan.complete ? (
          <div className="cc-empty" data-state="empty">
            <p>
              <strong>No open issues.</strong> There is no plan to outline for
              this repository at {stamp(repo.checkedAt)}.
            </p>
            {repo.links.newIssue && (
              <p>
                <a
                  href={repo.links.newIssue}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  Open the issue chooser
                </a>{" "}
                to start the first one.
              </p>
            )}
          </div>
        ) : (
          <p className="cc-none" data-state="none">
            No open issue appeared in the sampled page. The page was bounded, so
            this is not a claim that nothing is open.
          </p>
        )
      ) : (
        <>
          <p className="cc-hint">{plan.relationshipBasis}</p>
          {plan.milestones.length > 0 ? (
            <div className="cc-milestones">
              <h4>Grouped by milestone</h4>
              <ul>
                {plan.milestones.map((milestone) => (
                  <li key={milestone.title}>
                    <span>{milestone.title}</span>
                    <span className="cc-row-meta">
                      {milestone.openIssues} open
                      {milestone.blockedIssues
                        ? ` · ${milestone.blockedIssues} blocked or with a declared blocker`
                        : ""}
                      {milestone.dueOn
                        ? ` · due ${dayStamp(milestone.dueOn)}`
                        : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="cc-hint">
                Grouping only. Order inside a milestone is not a schedule.
              </p>
            </div>
          ) : (
            <p className="cc-none" data-state="none">
              No milestone is recorded on the sampled open issues. This view
              does not invent one.
            </p>
          )}
          {!plan.complete && (
            <p className="cc-hint">
              Only the {plan.items.length} most recently updated open issues
              were sampled; this table is not the whole backlog.
            </p>
          )}
          <div
            className="cc-table-scroll"
            role="region"
            aria-label="Plan table, horizontally scrollable on narrow screens"
            tabIndex={0}
          >
            <table className="cc-table">
              <caption>
                Open issues with explicit milestones, relationships and
                blockers. Review and check state lives with the pull requests on
                Pulse; native sub-issue fields are not read.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Issue</th>
                  <th scope="col">Milestone</th>
                  <th scope="col">Relationships</th>
                  <th scope="col">Attention</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {plan.items.map((item) => planRow(item, repo.repository))}
              </tbody>
            </table>
          </div>
          <p className="cc-hint">
            Every relationship above is a link or a declared reference. Nothing
            is promoted into a dependency by prose alone.
          </p>
        </>
      )}
    </section>
  );
}

function observation(value: string | number | null, fallback = "Unknown") {
  return value === null ? fallback : String(value);
}

function Observations({
  observations,
}: {
  observations: CommandCentreForecastObservations;
}) {
  const measuredWindow = observations.windowDays !== null;
  return (
    <dl className="cc-observations">
      <div>
        <dt>Observation window</dt>
        <dd>
          {measuredWindow
            ? `${observations.windowDays} days from ${dayStamp(observations.windowStartsAt)}`
            : "Not enough complete weeks"}
        </dd>
      </div>
      <div>
        <dt>Sampled closed issues</dt>
        <dd>{observation(observations.sampledClosed)}</dd>
      </div>
      <div>
        <dt>Sampled span</dt>
        <dd>
          {observations.sampledSpanDays === null
            ? "Unknown"
            : `${observations.sampledSpanDays} days`}
        </dd>
      </div>
      <div>
        <dt>Closure coverage</dt>
        <dd>
          {observations.windowCoverage === "complete"
            ? "Complete for the measured window"
            : observations.windowCoverage === "partial"
              ? "Partial — more than 100 closed items were recently updated"
              : "Unknown"}
        </dd>
      </div>
      <div>
        <dt>Completed</dt>
        <dd>
          {observation(observations.sampledCompleted)}{" "}
          <span className="cc-observation-note">
            with the source's completed reason
          </span>
        </dd>
      </div>
      <div>
        <dt>Not planned / duplicate</dt>
        <dd>
          {observation(observations.notPlanned)} /{" "}
          {observation(observations.duplicate)}
        </dd>
      </div>
      <div>
        <dt>Unclassified closures</dt>
        <dd>
          {observation(observations.unclassified)}{" "}
          <span className="cc-observation-note">
            no recognised reason; excluded from completed
          </span>
        </dd>
      </div>
      <div>
        <dt>Missing close timestamps</dt>
        <dd>
          {observation(observations.missingTimestamps)}{" "}
          <span className="cc-observation-note">excluded from the rate</span>
        </dd>
      </div>
      <div>
        <dt>Throughput</dt>
        <dd>
          {observations.perWeek === null
            ? "Unknown"
            : `${observations.perWeek} completed per week`}
        </dd>
      </div>
      <div>
        <dt>Median cycle time</dt>
        <dd>
          {observations.medianCycleDays === null
            ? "Unknown — timestamps are missing or fewer than three samples"
            : `${observations.medianCycleDays} days (n=${observations.cycleSample})`}
        </dd>
      </div>
      <div>
        <dt>Open backlog</dt>
        <dd>{observation(observations.backlog)}</dd>
      </div>
      <div>
        <dt>Reopened in sample</dt>
        <dd>
          {observations.reopens === null
            ? "Unknown"
            : observations.reopensComplete === false
              ? `${observations.reopens} observed; the open sample is bounded`
              : observations.reopens}
        </dd>
      </div>
      <div>
        <dt>Bulk closure day</dt>
        <dd>
          {observations.bulkClosure
            ? `${observations.bulkClosure.date} · ${observations.bulkClosure.count} issues`
            : measuredWindow
              ? "None observed"
              : "Not measured"}
        </dd>
      </div>
      <div>
        <dt>Recent scope</dt>
        <dd>
          {observations.scope
            ? `${observations.scope.state} — ${observations.scope.notes.join(" ")}`
            : "Unknown"}
        </dd>
      </div>
      <div>
        <dt>Completed with a release link</dt>
        <dd>
          {observation(observations.releaseLinked)}{" "}
          <span className="cc-observation-note">
            a release link is not a live check
          </span>
        </dd>
      </div>
    </dl>
  );
}

function ForecastView({
  forecast,
  checkedAt,
}: {
  forecast: CommandCentreForecast;
  checkedAt: string;
}) {
  if (forecast.state === "unknown") {
    return (
      <section
        className="cc-forecast"
        data-state="unknown"
        aria-labelledby="cc-forecast-title"
      >
        <h4 id="cc-forecast-title">Cautious completion window</h4>
        <p className="cc-unknown">
          <strong>Unknown</strong> — checked at {utcClock(checkedAt)} UTC.{" "}
          {forecast.reason}
        </p>
        <p className="cc-hint">
          No date is shown, because this history does not support one.
        </p>
        <Observations observations={forecast.observations} />
        {forecast.notes.length > 0 && (
          <ul className="cc-notes">
            {forecast.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
      </section>
    );
  }
  return (
    <section
      className="cc-forecast"
      data-state="ok"
      aria-labelledby="cc-forecast-title"
    >
      <h4 id="cc-forecast-title">Cautious completion window</h4>
      {forecast.interval ? (
        <>
          <p className="cc-forecast-band">
            {dayStamp(forecast.interval.earliestAt)} –{" "}
            {dayStamp(forecast.interval.latestAt)}
          </p>
          <p className="cc-hint">
            {forecast.interval.confidence} confidence ·{" "}
            {forecast.interval.earliestDays}–{forecast.interval.latestDays} days
            from {dayStamp(forecast.observedAt)} UTC
            {forecast.interval.beyondYear
              ? " · beyond 12 months at the observed rate"
              : ""}
            .
          </p>
          <p className="cc-hint">{forecast.interval.method}</p>
        </>
      ) : (
        <p className="cc-none" data-state="none">
          No open issues in the confirmed backlog, so there is no completion
          window to project.
        </p>
      )}
      <Observations observations={forecast.observations} />
      {forecast.notes.length > 0 && (
        <ul className="cc-notes">
          {forecast.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function reasonLabel(reason: CommandCentreHistoryItem["stateReason"]) {
  if (reason === "completed") return "Completed";
  if (reason === "not_planned") return "Not planned";
  if (reason === "duplicate") return "Duplicate";
  if (reason === "reopened") return "Reopened";
  if (reason === "unknown") return "Reason not recognised";
  return "No reason recorded";
}

function HistoryLens({ repo }: { repo: CommandCentreRepo }) {
  const history = repo.history;
  return (
    <section className="cc-section" aria-labelledby="cc-history-title">
      <div className="cc-section-head">
        <h4 id="cc-history-title">Recent completions</h4>
        {history.state === "ok" && (
          <p className="cc-bounded">
            {history.recent.length} shown · {history.closed} closed in one page
            of {history.scanned}
          </p>
        )}
      </div>
      {history.state === "unknown" ? (
        <Unknown section={history} checkedAt={repo.checkedAt} />
      ) : history.recent.length === 0 ? (
        <div className="cc-empty" data-state="empty">
          <p>
            <strong>No closed issues in this read.</strong>{" "}
            {history.complete
              ? "The source returned no closed item, so there is no completion history yet."
              : "The bounded window returned no closed issue; that is not proof that none exist."}
          </p>
        </div>
      ) : (
        <>
          <div
            className="cc-table-scroll"
            role="region"
            aria-label="Recent completions table, horizontally scrollable on narrow screens"
            tabIndex={0}
          >
            <table className="cc-table">
              <caption>
                Recently closed issues. A closure is not a live deployment, and
                a linked release is publication evidence only.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Issue</th>
                  <th scope="col">Closed</th>
                  <th scope="col">Reason</th>
                  <th scope="col">Release</th>
                </tr>
              </thead>
              <tbody>
                {history.recent.map((item) => (
                  <tr key={item.number}>
                    <th scope="row">
                      <a
                        href={item.url}
                        rel="noreferrer noopener"
                        target="_blank"
                      >
                        <span className="cc-issue-number">
                          #{item.number}
                        </span>{" "}
                        {item.title}
                      </a>
                      {item.milestone && (
                        <span className="cc-row-meta">
                          Milestone: {item.milestone}
                        </span>
                      )}
                      <span className="cc-actions">
                        <a
                          href={item.url}
                          rel="noreferrer noopener"
                          target="_blank"
                          className="cc-action"
                        >
                          Open issue
                        </a>
                        <CopyLink url={item.url} />
                      </span>
                    </th>
                    <td data-label="Closed">
                      {item.closedAt
                        ? stamp(item.closedAt)
                        : "Close timestamp missing"}
                    </td>
                    <td data-label="Reason">{reasonLabel(item.stateReason)}</td>
                    <td data-label="Release">
                      {item.linkedRelease ? (
                        <>
                          <a
                            href={item.linkedRelease.url}
                            rel="noreferrer noopener"
                            target="_blank"
                          >
                            {item.linkedRelease.tag}
                          </a>
                          <span className="cc-row-meta">not a live check</span>
                        </>
                      ) : (
                        <span className="cc-row-meta">
                          No release linked in this read
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!history.complete && (
            <p className="cc-hint">
              More than 100 closed items were recently updated, so this list is
              a bounded sample.
            </p>
          )}
          <p className="cc-hint">
            Closed means the source recorded a closure. It is never presented as
            verified live.
          </p>
        </>
      )}
    </section>
  );
}

function ReleasesLens({ repo }: { repo: CommandCentreRepo }) {
  const releases = repo.releases;
  return (
    <section className="cc-section" aria-labelledby="cc-releases-title">
      <div className="cc-section-head">
        <h4 id="cc-releases-title">Recent releases and source activity</h4>
        {releases.state === "ok" && (
          <p className="cc-bounded">Up to five releases</p>
        )}
      </div>
      {releases.state === "unknown" ? (
        <Unknown section={releases} checkedAt={repo.checkedAt} />
      ) : releases.items.length === 0 ? (
        <p className="cc-none" data-state="none">
          No release was returned for this repository. That is not a claim that
          nothing shipped; it means no release record was read.
        </p>
      ) : (
        <ol className="cc-releases">
          {releases.items.map((release) => (
            <li key={release.tag}>
              <p className="cc-release-title">
                <a
                  href={release.url}
                  rel="noreferrer noopener"
                  target="_blank"
                >
                  {release.tag}
                </a>
                {release.name ? ` — ${release.name}` : ""}
                {release.prerelease ? (
                  <span className="cc-badge">Pre-release</span>
                ) : null}
              </p>
              <p className="cc-issue-meta">
                {release.publishedAt
                  ? `Published ${stamp(release.publishedAt)}`
                  : "No publication date recorded"}
              </p>
              {release.issues.length > 0 && (
                <p className="cc-issue-meta">
                  Release notes reference{" "}
                  {release.issues.map((entry, index) => (
                    <span key={entry.number}>
                      {index > 0 ? ", " : ""}
                      <a
                        href={entry.url}
                        rel="noreferrer noopener"
                        target="_blank"
                      >
                        #{entry.number}
                      </a>
                    </span>
                  ))}
                  . A reference is authored text, not a live check.
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      <div className="cc-source-activity">
        <h4>Latest default-branch commit</h4>
        {repo.commit.state === "unknown" ? (
          <Unknown section={repo.commit} checkedAt={repo.checkedAt} />
        ) : repo.commit.latest ? (
          <p>
            <a
              href={repo.commit.latest.url}
              rel="noreferrer noopener"
              target="_blank"
            >
              {repo.commit.latest.sha.slice(0, 12)}
            </a>{" "}
            on {repo.defaultBranch ?? "the default branch"} ·{" "}
            {stamp(repo.commit.latest.committedAt)}
          </p>
        ) : (
          <p className="cc-none">No commit reported.</p>
        )}
      </div>
    </section>
  );
}

function DeliveryLens({ report }: { report: CommandCentreReport }) {
  const repo = report.repo;
  const pullCount = repo.pullRequests;
  return (
    <section className="cc-section cc-lens" aria-labelledby="cc-delivery-title">
      <div className="cc-section-head">
        <h3 id="cc-delivery-title">Delivery and outlook</h3>
        <p className="cc-bounded">
          Measured closures only · no merged or released claim is "live"
        </p>
      </div>
      <section className="cc-stats cc-stats-compact" aria-label="Delivery state">
        <CountStat
          label="Open issues"
          value={repo.issues.count}
          checkedAt={repo.checkedAt}
          href={repo.links.issues}
          note="The confirmed backlog."
        />
        <CountStat
          label="Open pull requests"
          value={repo.pullRequests}
          checkedAt={repo.checkedAt}
          href={repo.links.pullRequests}
          note="Counted separately from issues."
        />
        <article className="cc-stat" data-state="ok">
          <p className="cc-stat-label">Completion basis</p>
          <p className="cc-stat-none">Closed issue</p>
          <p className="cc-stat-note">
            Not a deployment, merge or live check.
          </p>
        </article>
      </section>
      <ForecastView forecast={repo.forecast} checkedAt={repo.checkedAt} />
      <HistoryLens repo={repo} />
      <ReleasesLens repo={repo} />
      <LiveIdentitySection repo={repo} checkedAt={repo.checkedAt} />
      <section className="cc-next" aria-labelledby="cc-next-title">
        <h4 id="cc-next-title">Next actions</h4>
        <ul className="cc-action-links">
          <li>
            <a
              href={repo.links.issues}
              rel="noreferrer noopener"
              target="_blank"
            >
              Open the issue list
            </a>
          </li>
          <li>
            {pullCount.state === "unknown" ? (
              <span>Pull request count unknown</span>
            ) : pullCount.value > 0 ? (
              <a
                href={repo.links.pullRequests}
                rel="noreferrer noopener"
                target="_blank"
              >
                Review {pullCount.value} open pull request
                {pullCount.value === 1 ? "" : "s"}
              </a>
            ) : (
              <span>No open pull request to review</span>
            )}
          </li>
          {repo.links.newIssue && (
            <li>
              <a
                href={repo.links.newIssue}
                rel="noreferrer noopener"
                target="_blank"
              >
                Open a new issue
              </a>
            </li>
          )}
        </ul>
        <p className="cc-hint">
          These are links only. This view never writes, approves, merges or
          deploys.
        </p>
      </section>
    </section>
  );
}

const understandingView = { id: "understanding", label: "Understanding" } as const;
const operationalViews = [
  { id: "map", label: "Project map" },
  { id: "pulse", label: "Pulse" },
  { id: "plan", label: "Plan" },
  { id: "delivery", label: "Delivery" },
] as const;

const projectViews = [understandingView, ...operationalViews] as const;

const viewExplanation: Record<CommandCentreView, string> = {
  map: "Follow work from an open issue to what is running live. Select an issue to review it or give an agent the starting context.",
  pulse: "See what people have asked to change, what is waiting for review and where work has moved recently.",
  plan: "See what is queued next and which work is waiting on something else.",
  delivery: "Check what is live right now and how it compares with the latest code on GitHub.",
  understanding: "Find out what this project does, where to try it and what we have verified so far.",
};

function TabList({
  view,
  onChange,
  views,
}: {
  view: CommandCentreView;
  views: readonly (typeof projectViews)[number][];
  onChange: (next: CommandCentreView) => void;
}) {
  const material = useRef<HTMLDivElement>(null);
  const solid = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (material.current && solid.current) return bindControlMaterial(material.current, solid.current);
  }, []);

  return (
    <div className="cc-tab-frame composer-control-material" ref={material}>
      <div
        className="cc-tabs"
        role="tablist"
        aria-label="Command centre views"
      >
        {views.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            id={`cc-tab-${entry.id}`}
            aria-selected={view === entry.id}
            aria-controls={`cc-panel-${entry.id}`}
            tabIndex={view === entry.id ? 0 : -1}
            onClick={() => onChange(entry.id)}
            onKeyDown={(event) => {
              const index = views.findIndex((candidate) => candidate.id === view);
              let next = index;
              if (event.key === "ArrowRight")
                next = (index + 1) % views.length;
              else if (event.key === "ArrowLeft")
                next = (index - 1 + views.length) % views.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = views.length - 1;
              else return;
              event.preventDefault();
              const target = views[next];
              if (!target) return;
              onChange(target.id);
              document.getElementById(`cc-tab-${target.id}`)?.focus();
            }}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <button className="cc-solid-material" type="button" ref={solid} aria-label="Solid controls" hidden>
        Solid
      </button>
    </div>
  );
}

function PulseLens({ report }: { report: CommandCentreReport }) {
  const repo = report.repo;
  const forecast = repo.forecast;
  return (
    <>
      <section className="cc-stats" aria-label="Repository state">
        <CountStat
          label="Open issues"
          value={repo.issues.count}
          checkedAt={repo.checkedAt}
          href={repo.links.issues}
          note="Pull requests are counted separately."
        />
        <CountStat
          label="Open pull requests"
          value={repo.pullRequests}
          checkedAt={repo.checkedAt}
          href={repo.links.pullRequests}
        />
        <ReleaseStat section={repo.release} checkedAt={repo.checkedAt} />
        <CommitStat
          section={repo.commit}
          repo={repo}
          checkedAt={repo.checkedAt}
        />
        <article className="cc-stat" data-state={forecast.state}>
          <p className="cc-stat-label">Completion outlook</p>
          {forecast.state === "ok" && forecast.interval ? (
            <>
              <p className="cc-stat-value cc-stat-window">
                {dayStamp(forecast.interval.earliestAt)} –{" "}
                {dayStamp(forecast.interval.latestAt)}
              </p>
              <p className="cc-stat-note">
                {forecast.interval.confidence} confidence · see Delivery for the
                method
              </p>
            </>
          ) : forecast.state === "ok" ? (
            <>
              <p className="cc-stat-none">No open issues</p>
              <p className="cc-stat-note">
                {repo.pullRequests.state === "unknown"
                  ? "Open pull-request state is unknown, so this is not a claim that nothing is open."
                  : repo.pullRequests.value === 0
                    ? "No open pull request either."
                    : `${repo.pullRequests.value} open pull request${
                        repo.pullRequests.value === 1 ? "" : "s"
                      } still need review.`}
              </p>
            </>
          ) : (
            <Unknown
              section={{ state: "unknown", reason: forecast.reason }}
              checkedAt={repo.checkedAt}
            />
          )}
        </article>
        <LiveIdentityStat
          section={repo.liveIdentity}
          checkedAt={repo.checkedAt}
        />
      </section>
      <FactsNote />
      <PullRequestsLens repo={repo} checkedAt={repo.checkedAt} />
      <BlockedSection section={repo.blocked} checkedAt={repo.checkedAt} />
      <RecentIssues repo={repo} checkedAt={repo.checkedAt} />
      <ProjectsSection repo={repo} />
    </>
  );
}

const understandingHistory = [
  {
    id: "portfolio-issue-review",
    title: "Owners can review live issues across three projects",
    change: "Composer, Media Studio and Liferaft now share issue review in Decisions. This gives an owner comparable source records before choosing what to pursue.",
    revision: "a12ce7c68072597de4788be5bb831a0198d66dcc",
    receipt: "7342398468",
  },
  {
    id: "priority-source-recovery",
    title: "An unavailable source now leaves priority evidence unknown",
    change: "The previous assessment stays visible when GitHub cannot confirm a source. A fresh reading is required before that evidence can support the recommendation again.",
    revision: "dd1bdf968c89f3504288487492c65c7f3650d7db",
    receipt: "7341454932",
  },
  {
    id: "owner-focus",
    title: "A saved owner choice now guides the next review",
    change: "The same focus decision is visible in Decisions and Inbox. The production replay confirmed a saved pin and its restoration.",
    revision: "19945611768c97cdc04fd0f48a3d01463f34eb7b",
    receipt: "7340477987",
  },
] as const;

function ProjectFocusDecision({ history }: { history: CommandCentreRepo["receiptHistory"] }) {
  const { data, error } = useComposerPriorities<ComposerPriorityStatus>(true);
  const issue = data?.status === "pinned"
    ? priorityCandidates.find(({ number }) => data.candidate === `issue-${number}`)
    : undefined;
  const receipt = issue ? findIssueReleaseReceipt(history, issue.number) : undefined;
  return (
    <div className="cc-focus-decision">
      <h4>Current focus decision</h4>
      <p aria-live="polite">
        {data ? ownerFocusStatus(data) : error ? "Focus decision details are unavailable." : "Reading the focus decision…"}
      </p>
      {data?.directionRevision && data.directionSavedAt && (
        <p className="cc-meta">
          <a href={decisionResponseUrl(priorityDecisionId, data.directionRevision)}>Direction recorded in revision {data.directionRevision}</a>
          {" · "}<time dateTime={data.directionSavedAt}>{stamp(data.directionSavedAt)}</time>
        </p>
      )}
      {data?.savedAt && data.revision !== data.directionRevision && (
        <p className="cc-meta">
          <a href={decisionResponseUrl(priorityDecisionId, data.revision)}>Latest response, revision {data.revision}</a>
          {" · "}<time dateTime={data.savedAt}>{stamp(data.savedAt)}</time>
        </p>
      )}
      {issue && (
        <p className="cc-meta">
          <a href={composerIssueReviewUrl(composerProjectRepository, issue.number)}>Review pinned issue #{issue.number}</a>
        </p>
      )}
      {receipt && (
        <p className="cc-meta">
          The latest related receipt in this history is{" "}
          <a href={receipt.url}>{receipt.title}</a>
          {" · "}{receipt.stage === "verified" ? "Live behaviour checked" : "Deployment recorded"}
          {" · "}{priorityReceiptTiming(receipt.createdAt, data?.directionSavedAt ?? null)}
          {" · "}<time dateTime={receipt.createdAt}>{stamp(receipt.createdAt)}</time>
        </p>
      )}
      {receipt?.verificationScope && <p className="cc-meta">{receipt.verificationScope}</p>}
      <p><a href={data?.decisionUrl ?? composerFocusDecisionUrl}>Open the focus decision</a> to review or change the selected priority.</p>
    </div>
  );
}

function RecentReleaseReceipts({ history, live }: {
  history: CommandCentreRepo["receiptHistory"];
  live: CommandCentreRepo["liveIdentity"];
}) {
  return (
    <details className="cc-evidence-disclosure">
      <summary>Recent release receipts</summary>
      {history?.state === "ok" ? (
        <>
          <p className="cc-meta">Up to five revisions from the newest pages of receipts updated in the past seven days.</p>
          {history.reason && <p className="cc-hint">{history.reason}</p>}
          {history.items.length ? (
            <ol className="cc-understanding-history">
              {history.items.map((entry) => {
                const comparison = compareReleaseToProduction(composerProjectRepository, entry.revision, live);
                return (
                  <li key={entry.revision}>
                    <a href={entry.url}>{entry.title}</a>
                    <p className="cc-meta">
                      <time dateTime={entry.createdAt}>{stamp(entry.createdAt)}</time>
                      {" · "}{entry.stage === "verified" ? "Live behaviour checked" : "Deployment recorded"}
                      {" · "}<a href={`https://github.com/${composerProjectRepository}/commit/${entry.revision}`}><code>{entry.revision.slice(0, 12)}</code></a>
                      {comparison.state === "serving" && " · Currently serving"}
                    </p>
                    {entry.verificationScope && <p className="cc-meta">{entry.verificationScope}</p>}
                    <ReceiptIssues issues={entry.issues} />
                    {comparison.state === "different" && (
                      <div className="cc-work-links">
                        <a href={comparison.url} aria-label={`Compare ${entry.title} with production`}>Compare with production</a>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          ) : <p>No release receipts were found in the pages read.</p>}
        </>
      ) : <p>{history?.reason ?? "Recent release receipts are unavailable."}</p>}
      <a href="https://github.com/loftwah/app-composer/issues/11">Open the full release record</a>
    </details>
  );
}

function ComposerUnderstandingNotes({ history, live }: {
  history: CommandCentreRepo["receiptHistory"];
  live: CommandCentreRepo["liveIdentity"];
}) {
  return (
    <>
      <ProjectFocusDecision history={history} />

      <RecentReleaseReceipts history={history} live={live} />

      <h4>Selected earlier changes</h4>
      <ol className="cc-understanding-history">
        {understandingHistory.map((entry) => (
          <li key={entry.id}>
            <details id={entry.id}>
              <summary>{entry.title}</summary>
              <p>{entry.change}</p>
              <div className="cc-work-links">
                <a href={`https://github.com/loftwah/app-composer/issues/11#issuecomment-${entry.receipt}`}>Production evidence</a>
                <a href={`https://github.com/loftwah/app-composer/commit/${entry.revision}`}>Source revision</a>
              </div>
            </details>
          </li>
        ))}
      </ol>

      <h4>Open questions</h4>
      <ul className="cc-understanding-questions">
        <li><a href="https://github.com/loftwah/app-composer/issues/1562">Is the admin pleasant to use?</a> The owner’s usability incident remains open. The live issue review establishes that one task works.</li>
        <li><a href={`${composerPrioritiesUrl}#priorities-evidence`}>Did social discovery lead to sustained use?</a> The Bluesky film has a publication receipt and observation windows. Attributable arrivals, listens and returning creators are unknown.</li>
      </ul>
    </>
  );
}

function ProjectUnderstanding({ repo, canFileFeedback }: {
  repo: CommandCentreUnderstandingReport["repo"];
  canFileFeedback?: boolean;
}) {
  const live = repo.liveIdentity;
  const studio = repo.repository === mediaStudioProjectRepository;
  const project = studio ? mediaStudioProjectRepository : composerProjectRepository;
  const [requestRevision, setRequestRevision] = useState(0);
  return (
    <section className="cc-section cc-understanding" aria-labelledby="cc-understanding-title">
      <h3 id="cc-understanding-title">Project understanding</h3>
      {studio
        ? <p>Media Studio helps creators organise source media, make images and films, and approve publication. Its media and project grants belong to the independent Studio.</p>
        : <p>Composer helps people build and run the software they want with their own agents, creative tools and infrastructure. Useful work on Cloudflare Workers AI is the commercial priority.</p>}
      <a href={`${repo.url}/blob/main/PRODUCT.md#product-purpose`}>Read the product direction</a>

      <h4>What is live</h4>
      {live.state === "ok" ? (
        <>
          <p>
            Production reports <a href={live.url}><code>{live.revision.slice(0, 12)}</code></a>.
            {live.matchesDefaultBranch === true && " It matches the default branch."}
            {live.matchesDefaultBranch === false && " The default branch is at a different revision."}
            {live.matchesDefaultBranch === null && " The default branch could not be compared."}
          </p>
          <DeployedChange repository={repo.repository} identity={live} />
          {canFileFeedback && (
            <OwnerFeedback
              key={live.revision}
              target={{ type: "project", id: project, revision: live.revision }}
              label="Correct or request evidence"
              onSaved={() => setRequestRevision((current) => current + 1)}
            />
          )}
        </>
      ) : <p>{live.reason}</p>}
      {canFileFeedback && <ProjectEvidenceRequests key={project} project={project} refresh={requestRevision} />}

      {studio ? (
        <div className="cc-work-links">
          <a href="https://media.loftwah.com/">Open Media Studio</a>
          <a href={`${repo.url}/issues/11`}>Review Studio’s MCP scope and acceptance</a>
        </div>
      ) : <ComposerUnderstandingNotes history={repo.receiptHistory} live={live} />}
    </section>
  );
}

type ProjectContext = (typeof projectMapInventory)[number];

export function projectHref(project: ProjectContext, view: CommandCentreView) {
  if (!project.repository)
    return `${commandCentreUrl("", "map")}&project=${encodeURIComponent(project.id)}`;
  return commandCentreUrl(project.repository,
    view === "understanding" && !projectUnderstandingAvailable(project.repository) ? "map" : view);
}

export function ProjectPicker({
  selected, view, onSelect,
}: {
  selected?: ProjectContext;
  view: CommandCentreView;
  onSelect: (href: string) => void;
}) {
  const groups = [
    { name: "Maestro and platform", projects: projectMapInventory.filter(({ role }) => role === "platform") },
    { name: "Maestro mini apps", projects: projectMapInventory.filter(({ role }) => role === "mini-app") },
    { name: "Independent portfolio", projects: projectMapInventory.filter(({ role, lifecycle }) => role === "portfolio" && lifecycle === "active") },
    { name: "Tools and references", projects: projectMapInventory.filter(({ role }) => role === "support" || role === "reference") },
    { name: "Paused and retired", projects: projectMapInventory.filter(({ lifecycle }) => lifecycle === "paused" || lifecycle === "retired") },
  ];
  return (
    <label className="cc-project-picker">
      Project
      <select value={selected?.id ?? ""} onChange={(event) => {
        const next = projectMapInventory.find(({ id }) => id === event.target.value);
        if (next) onSelect(projectHref(next, view));
      }}>
        {!selected && <option value="" disabled>Choose a project</option>}
        {groups.map(({ name, projects }) => (
          <optgroup key={name} label={name}>
            {[...projects].sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function ProjectContextDetails({ project }: { project: ProjectContext }) {
  const snapshot = project.snapshot;
  return (
    <div className="cc-project-context">
      {project.delivery && <p className="cc-meta">
        {project.role === "mini-app" ? "Maestro mini app" : "Platform capability"} · {project.delivery === "composer"
          ? "Released with App Composer" : "Independent release"}
        {project.mount && <> · <a href={project.mount.path}>Mounted copy</a> pinned to <code>{project.mount.revision.slice(0, 12)}</code></>}
      </p>}
      {project.verification && !project.repository && <>
        <p>{project.verification.next}</p>
        <div className="cc-work-links">
          <a href={project.verification.identity}>{project.delivery === "composer" ? "Composer" : "Standalone"} build · {project.verification.field}</a>
        </div>
        <p className="cc-meta">From the App Composer checkout <code style={{ overflowWrap: "anywhere" }}>{project.verification.command}</code></p>
      </>}
      {project.role === "portfolio" && project.lifecycle === "active" && <p>Check this product’s own priorities before starting work. For Maestro, follow the integration affected by the change.</p>}
      {snapshot ? (
        <>
          <p className="cc-meta">
            {project.lifecycle === "retired" ? "Retired" : project.lifecycle === "paused" ? "Paused" : "Active in portfolio snapshot"}
            {" · "}<a href={snapshot.source}>Reviewed {dayStamp(snapshot.reviewed)}</a>
          </p>
          <dl>
            <dt>Recorded state</dt><dd>{snapshot.state}</dd>
            <dt>What still needed checking</dt><dd>{snapshot.nextProof}</dd>
            <dt>What the source established</dt><dd>{snapshot.boundary}</dd>
          </dl>
        </>
      ) : <p className="cc-meta">{project.lifecycle === "reference" ? "Reference project" : "Project purpose from the linked source"}</p>}
      <div className="cc-work-links">
        <a href={project.source}>Read project source</a>
        {project.site && project.site !== project.source && <a href={project.site}>{project.lifecycle === "paused" || project.lifecycle === "retired" ? "Historical site" : "Open project"}</a>}
      </div>
    </div>
  );
}

function ProjectContextPage({ project, onSelect }: { project?: ProjectContext; onSelect: (href: string) => void }) {
  return (
    <>
      <ProjectPicker selected={project} view="map" onSelect={onSelect} />
      {project ? (
        <section className="cc-section cc-project-profile" aria-labelledby="cc-profile-title">
          <h2 id="cc-profile-title">{project.name}</h2>
          <p>{project.summary}</p>
          <Explain label="Full context">
            <ProjectContextDetails project={project} />
          </Explain>
          {project.delivery === "composer" ? (
            <a href={commandCentreUrl(composerProjectRepository, "map")}>Review App Composer issues and release evidence</a>
          ) : <p className="cc-meta">GitHub work and live release checks are unavailable for this project in Command centre.</p>}
          {(project.id === "fighter" || project.id === "shoalshot" || project.id === "bubbles" || project.id === "protocol-11") && <GameCapturePanel key={project.id} project={project.id} />}
        </section>
      ) : <p role="alert">That project is unavailable. Choose another project from the portfolio.</p>}
    </>
  );
}

export function CommandCentreBoard({
  report,
  requestedView,
  onViewChange,
  loading,
  mapStation = "work",
  mapIssue,
  onMapNavigate,
}: {
  report: CommandCentreReport | CommandCentreUnderstandingReport;
  requestedView: CommandCentreView;
  onViewChange: (next: CommandCentreView) => void;
  loading?: boolean;
  mapStation?: MapStation;
  mapIssue?: number;
  onMapNavigate?: (station: MapStation, issue?: number) => void;
}) {
  const repo = report.repo;
  const full = "mode" in report ? undefined : report;
  const hasUnderstanding = projectUnderstandingAvailable(repo.repository);
  const view = !hasUnderstanding && requestedView === "understanding" ? "pulse" : requestedView;
  const views = hasUnderstanding ? projectViews : operationalViews;
  const context = projectMapInventory.find(({ repository }) => repository === repo.repository);
  const from = commandCentreUrl(repo.repository, view);
  const fromProject = view === "map"
    ? `${from}&station=${mapStation}${mapIssue ? `&issue=${mapIssue}` : ""}`
    : from;
  const focusDecisionHref = repo.repository === composerProjectRepository && view !== "understanding"
    ? withCommandCentreReturn(composerFocusDecisionUrl, fromProject)
    : undefined;
  const nativeIssues = repo.repository === composerProjectRepository ||
    repo.repository === mediaStudioProjectRepository || repo.repository === "loftwah/liferaft";
  const issueReview = mapIssue && view === "map"
    ? composerIssueReviewUrl(repo.repository, mapIssue)
    : `${composerPrioritiesUrl}&repo=${encodeURIComponent(repo.repository)}#priorities-project-issues`;
  const selected = report.repositories.find(
    (entry) => entry.repository === report.selected,
  );
  const mapIsOpen = view === "map";
  const repositorySource = (
    <p className="cc-repo">
      <code>{repo.repository}</code>
      <span aria-hidden="true"> · </span>
      <a href={repo.url} rel="noreferrer noopener" target="_blank">
        Open repository
      </a>
      <span aria-hidden="true"> · </span>
      <span>Source: {report.source.label}</span>
    </p>
  );
  const projectDetails = (
    <>
      <nav className="cc-work-links" aria-label="Project work">
        {focusDecisionHref && (
          <LinkButton variant="primary" href={focusDecisionHref}>
            Review focus decision
          </LinkButton>
        )}
        <a href={nativeIssues ? withCommandCentreReturn(issueReview, fromProject) : `${repo.url}/issues`}>
          {nativeIssues && view === "map" && mapIssue ? `Review issue #${mapIssue}` : "Review project issues"}
        </a>
        <a href="/_emdash/admin/plugins/composer-stacks/enquiries">Open Inbox</a>
      </nav>
      <dl className="cc-work-summary">
        <div>
          <dt>Agent work</dt>
          <dd>Live execution status unavailable here</dd>
        </div>
        <div>
          <dt>Ready to inspect</dt>
          <dd>{repo.liveIdentity.state === "ok" && repo.liveIdentity.revision
            ? <a href={repo.liveIdentity.url}>Production build <code>{repo.liveIdentity.revision.slice(0, 12)}</code></a>
            : "Production build unconfirmed"}</dd>
        </div>
      </dl>
      {context && (
        <details className="cc-project-context-toggle">
          <summary>{view === "understanding" ? "Portfolio source" : "Project understanding"}</summary>
          <p>{context.summary}</p>
          <ProjectContextDetails project={context} />
          <a href="/ecosystem#projects">Connections and ownership</a>
        </details>
      )}
    </>
  );
  const explanation = <Explain key={view}><p>{viewExplanation[view]}</p></Explain>;
  return (
    <>
      <header className="cc-board-head" data-map-context={mapIsOpen || undefined}>
        {!mapIsOpen && <h2>{context?.name ?? selected?.label ?? repo.repository}</h2>}
        {!mapIsOpen && repositorySource}
        {full && !full.repo.complete && <p className="cc-hint">{mapIsOpen ? "Partial source read" : "Partial read. Some sources could not be confirmed."}</p>}
        {full?.repo.archived === true && (
          <p className="cc-archived">
            This repository is archived. Its open state is historical.
          </p>
        )}
      </header>
      {!mapIsOpen && projectDetails}
      <TabList view={view} onChange={onViewChange} views={views} />
      {!mapIsOpen && explanation}
      <div
        className="cc-panel"
        role="tabpanel"
        id={`cc-panel-${view}`}
        aria-labelledby={`cc-tab-${view}`}
        tabIndex={0}
      >
        {view === "understanding" && <ProjectUnderstanding repo={repo} canFileFeedback={report.canFileProjectFeedback} />}
        {view === "map" && full && onMapNavigate && <ProjectMapPanel
          report={full} station={mapStation} issueNumber={mapIssue} onNavigate={onMapNavigate}
          focusDecisionHref={focusDecisionHref} /> }
        {view === "pulse" && full && <PulseLens report={full} />}
        {view === "plan" && full && <PlanLens report={full} />}
        {view === "delivery" && full && <DeliveryLens report={full} />}
        {view !== "understanding" && !full && loading && <p role="status" data-skeleton="rows">Reading issues and reviews…</p>}
      </div>

      {mapIsOpen && <div className="cc-map-project-details">
        {explanation}
        {repositorySource}
        {projectDetails}
      </div>}

      {full ? <details className="cc-limits">
        <summary>Source details</summary>
        <p className="cc-meta">
          Fetched {stamp(report.fetchedAt)} ·{" "}
          {full.cached ? `served from the ${full.cacheSeconds}-second cache` : "not cached"}
          {full.repo.complete && " · every read section was confirmed"}
        </p>
        {full.rateLimit.remaining !== null && (
          <p className="cc-rate">
            {report.source.label} quota: {full.rateLimit.remaining}
            {full.rateLimit.limit !== null ? ` of ${full.rateLimit.limit}` : ""}{" "}
            left{full.rateLimit.resetAt ? ` · resets ${utcClock(full.rateLimit.resetAt)} UTC` : ""}.
          </p>
        )}
        {full.repo.archived === null && <p className="cc-hint">Repository archive status could not be confirmed.</p>}
        <ul>
          {full.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
        <div className="cc-foot">
          <p>
            Effective cache: {full.cacheSeconds}-second window · this response
            is{" "}
            {full.cached
              ? `${full.cacheAgeSeconds} seconds old`
              : "fresh in this request"}
            .
          </p>
          {full.cacheSeconds > 60 && (
            <p>
              No {report.source.label} credential is configured. A cached read
              can be up to {Math.floor(full.cacheSeconds / 60)} minutes old.
            </p>
          )}
        </div>
      </details> : (
        <details className="cc-limits">
          <summary>Source details</summary>
          <p className="cc-meta">GitHub evidence read {stamp(report.fetchedAt)}.</p>
          {repo.liveIdentity.state === "ok" && (
            <p className="cc-meta">Public build checked {stamp(repo.liveIdentity.fetchedAt)}.</p>
          )}
        </details>
      )}
    </>
  );
}

export function CommandCentrePage() {
  const search = useLocation({ select: (location) => location.searchStr });
  const params = new URLSearchParams(search);
  const projectId = params.get("project");
  const project = projectId === null ? undefined : projectMapInventory.find(({ id }) => id === projectId);
  const repository = project?.repository ?? params.get("repo") ?? "";
  const view = projectViews.find(({ id }) => id === params.get("view"))?.id ?? (repository ? "pulse" : "map");
  const station = mapStations.find((entry) => entry === params.get("station")) ?? "work";
  const issue = params.get("issue");
  const issueNumber = issue && /^[1-9]\d{0,7}$/.test(issue) ? Number(issue) : undefined;
  const sourceSearch = params.get("fromPriorities");
  const issueSource = repository && sourceSearch ? new URLSearchParams(sourceSearch) : undefined;
  if (projectId !== null && !project?.repository)
    return <PortfolioContext projectId={projectId} />;
  return <CommandCentre key={repository} repository={repository} view={view} station={station} issueNumber={issueNumber} issueSource={issueSource} />;
}

function PromptShortcut({ compact = false, issueResults }: { compact?: boolean; issueResults?: string }) {
  return (
    <nav className="cc-toolbar-links" aria-label="Quick links">
      {issueResults && <a href={issueResults}>Return to issue results</a>}
      <a className={compact ? undefined : "cc-prompt-shortcut"} href="/prompts">
        {compact ? "Prompt library" : "TLDR · Just give me the prompts"}
      </a>
      <a href={importantAdminLinksPath}>Important links</a>
    </nav>
  );
}

function PortfolioContext({ projectId }: { projectId: string }) {
  const router = useRouter();
  const project = projectMapInventory.find(({ id }) => id === projectId);
  return (
    <section className="composer-command" aria-labelledby="command-centre-title">
      <header className="cc-page-head cc-project-toolbar">
        <h1 id="command-centre-title">Command centre</h1>
        <PromptShortcut />
      </header>
      <ProjectContextPage project={project?.repository ? undefined : project} onSelect={(href) => router.history.push(href)} />
    </section>
  );
}

function CommandCentre({ repository, view, station, issueNumber, issueSource }: {
  repository: string; view: CommandCentreView; station: MapStation; issueNumber: number | undefined; issueSource?: URLSearchParams;
}) {
  const router = useRouter();
  const [report, setReport] = useState<CommandCentreReport | CommandCentreUnderstandingReport>();
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const fullReport = useRef<CommandCentreReport>(undefined);
  const understandingOnly = view === "understanding" &&
    (!repository || projectUnderstandingAvailable(repository));

  useEffect(() => {
    setError("");
    if (fullReport.current) {
      setReport(fullReport.current);
      return;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const next = await loadCommandCentre(repository, controller.signal, understandingOnly);
        if (!controller.signal.aborted) {
          if (!("mode" in next)) fullReport.current = next;
          setReport(next);
        }
      } catch {
        if (!controller.signal.aborted)
          setError(
            "The command centre could not be read. No source state is shown as zero or complete. Try again.",
          );
      }
    })();
    return () => controller.abort();
  }, [repository, understandingOnly, generation]);

  return (
    <section
      className="composer-command"
      aria-labelledby="command-centre-title"
    >
      <header className="cc-page-head cc-project-toolbar" data-map-toolbar={view === "map" || undefined}>
        <h1 id="command-centre-title">Command centre</h1>
        <PromptShortcut compact={view === "map"} issueResults={issueSource && prioritySourceReturnUrl(repository, issueSource)} />
        <ProjectPicker
          selected={projectMapInventory.find((project) => project.repository === (repository || composerProjectRepository))}
          view={view}
          onSelect={(href) => router.history.push(href)}
        />
      </header>
      {!report && !error && <p role="status" data-skeleton="report">Reading the source…</p>}

      {error && (
        <div role="alert" className="cc-alert">
          <p>{error}</p>
          <button onClick={() => setGeneration((value) => value + 1)}>
            Try again
          </button>
        </div>
      )}

      {report && (
        <CommandCentreBoard report={report} requestedView={view} loading={!error} onViewChange={(next) => {
          if (next !== view) router.history.replace(commandCentreUrl(repository, next, issueSource));
        }} mapStation={station} mapIssue={issueNumber} onMapNavigate={(next, issue) => {
          const url = new URL(commandCentreUrl(repository, "map", issueSource), window.location.origin);
          url.searchParams.set("station", next);
          if (issue) url.searchParams.set("issue", String(issue));
          router.history.replace(url.pathname + url.search);
        }} />
      )}
    </section>
  );
}
