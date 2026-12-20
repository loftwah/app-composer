import { scoutReview, scoutProposal } from "../lib/scout-review";
import { useState } from "react";
import { CopyProjectBrief, ProjectMap, type MapStation } from "../components/ProjectMap";
import { findIssueOpenPullRequest, findIssueReleaseReceipt, projectHandoffBrief, releasePullRequestUrl, type CommandCentreReport } from "../lib/command-centre-contract";
import { WorkspaceAutomation } from "./workspace-automation";

function issueCountLabel(count: number, singular: string) {
  return count === 1 ? `1 ${singular}` : `${count} ${singular}s`;
}

export function ProjectMapPanel({
  report, station, issueNumber, onNavigate, focusDecisionHref,
}: {
  report: CommandCentreReport;
  station: MapStation;
  issueNumber: number | undefined;
  onNavigate: (station: MapStation, issueNumber?: number) => void;
  focusDecisionHref?: string;
}) {
  const { repo } = report;
  const issues = repo.plan.state === "ok" ? repo.plan.items : [];
  const issue = issueNumber
    ? issues.find(({ number }) => number === issueNumber)
    : issues.find((entry) => !entry.blockedByLabel && !entry.blockers.length) ?? issues[0];
  const unlistedIssue = Boolean(issueNumber && !issue && repo.plan.state === "ok");
  const reviewIssueNumber = issue?.number ?? issueNumber;
  const pull = reviewIssueNumber
    ? issue && findIssueOpenPullRequest(repo, issue)
    : repo.openPullRequests.state === "ok" ? repo.openPullRequests.items[0] : undefined;
  const live = repo.liveIdentity.state === "ok" ? repo.liveIdentity : undefined;
  const blocked = Boolean(issue?.blockedByLabel || issue?.blockers.length);
  const issueReceipt = issue && findIssueReleaseReceipt(repo.receiptHistory, issue.number);
  const releasedPullNumber = issueReceipt?.pullRequestNumber;
  const releasedPullUrl = releasePullRequestUrl(repo.repository, releasedPullNumber);
  const [automationOpen, setAutomationOpen] = useState(false);
  const liveStatus = live?.receipt?.stage === "verified" ? "Live check recorded"
    : live?.receipt?.stage === "deployed" ? "Deployment recorded"
    : live ? "Build observed" : "Source unconfirmed";

  const brief = issue && projectHandoffBrief(repo, issue);

  return (
    <ProjectMap
      station={station}
      onStation={(next) => onNavigate(next, issueNumber ?? issue?.number)}
      signals={{
        work: {
          label: issue ? (blocked ? `#${issue.number} · Blocked` : `#${issue.number} · Open`)
            : repo.plan.state === "ok" ? "No sampled issues" : "Issues unavailable",
          state: blocked ? "attention" : undefined,
        },
        review: { label: pull ? `PR #${pull.number}` : releasedPullUrl ? `Released PR #${releasedPullNumber}`
          : repo.openPullRequests.state === "ok" ? "None in sample" : "Review unavailable" },
        live: { label: liveStatus, state: live?.receipt?.stage === "verified" ? "confirmed" : undefined },
        handoff: { label: "Agent or workspace" },
      }}
    >
      {station === "work" && (
        <>
          <h2>{issue ? issue.title : "Choose what to work on"}</h2>
          {issues.length > 0 && (
            <label className="project-map-field">
              Open issues in the latest sample
              <select value={issue?.number ?? ""} onChange={(event) => onNavigate("work", Number(event.target.value))}>
                {unlistedIssue && <option value="" disabled>Choose an issue</option>}
                {issues.map((entry) => (
                  <option key={entry.number} value={entry.number}>#{entry.number} · {entry.title}</option>
                ))}
              </select>
            </label>
          )}
          {issue ? (
            <>
              {blocked && (
                <p>Blocked {issue.blockers.length ? `· ${issueCountLabel(issue.blockers.length, "recorded dependency")}` : "by a source label"}.{issue.blockers.map((entry) => (
                  <span key={entry.repository + entry.number}>{" "}{entry.url
                    ? <a href={entry.url}>{entry.repository} #{entry.number}</a>
                    : <span>{entry.repository} #{entry.number}</span>}</span>
                ))}</p>
              )}
              <div className="project-map-actions">
                <a className="project-map-primary" href={issue.url} target="_blank" rel="noreferrer">Open issue #{issue.number}</a>
                <button type="button" onClick={(event) => {
                  const map = event.currentTarget.closest(".project-map");
                  onNavigate("handoff", issue.number);
                  map?.querySelector<HTMLButtonElement>('[data-map-station="handoff"]')?.focus();
                }}>Hand off this issue</button>
                {focusDecisionHref && <a href={focusDecisionHref}>Set project focus</a>}
              </div>
              {issueReceipt && <p className="project-map-meta">
                {issueReceipt.stage === "verified" ? "Live check recorded" : "Deployment recorded"}
                {" · "}<a href={issueReceipt.url} target="_blank" rel="noreferrer">{issueReceipt.title}</a>
                {releasedPullUrl && <>{" · "}
                  <a href={releasedPullUrl} target="_blank" rel="noreferrer">PR #{releasedPullNumber}</a>
                </>}
              </p>}
            </>
          ) : <p>{repo.plan.state !== "ok" ? repo.plan.reason : unlistedIssue ? `#${issueNumber} is outside the latest sample. Choose a listed issue or open the repository to find it.` : "The latest read found no open issues in its sample."}</p>}
          <p className="project-map-meta">Issue selection follows this map’s address. Project focus is saved in Decisions.</p>
        </>
      )}
      {station === "review" && (
        <>
          <h2>{pull?.title ?? (reviewIssueNumber ? `Changes for #${reviewIssueNumber}` : "Open changes")}</h2>
          {pull ? (
            <>
              <p>{pull.draft ? "Draft pull request" : "Open pull request"} · #{pull.number}</p>
              <div className="project-map-actions"><a className="project-map-primary" href={pull.url}>Review on GitHub</a></div>
            </>
          ) : <p>{repo.openPullRequests.state === "ok"
            ? reviewIssueNumber ? "No open pull request is linked to this issue in the latest sample." : "No open pull requests in the latest sample."
            : repo.openPullRequests.reason}</p>}
          {releasedPullUrl && <div className="project-map-actions">
            <a className={pull ? undefined : "project-map-primary"} href={releasedPullUrl}>Review released PR #{releasedPullNumber}</a>
            {issueReceipt && <a href={issueReceipt.url}>Read its release receipt</a>}
          </div>}
          <div className="project-map-actions"><a href={repo.links.pullRequests}>View all repository pull requests</a></div>
        </>
      )}
      {station === "live" && (
        <>
          <h2>{liveStatus}</h2>
          {live ? (
            <>
              <p>Production source <code>{live.revision.slice(0, 12)}</code>.
                {live.matchesDefaultBranch === false && " The default branch is at a different revision."}
              </p>
              {live.receipt?.verificationScope && <p>{live.receipt.verificationScope}</p>}
              <div className="project-map-actions">
                {live.receipt && <a className="project-map-primary" href={live.receipt.url}>Read release receipt</a>}
                <a href={live.url}>Inspect live build</a>
              </div>
            </>
          ) : <p>{repo.liveIdentity.state !== "ok" && repo.liveIdentity.reason}</p>}
        </>
      )}
      {station === "handoff" && (
        <>
          <h2>{issue ? `Hand off #${issue.number}` : "Hand off project work"}</h2>
          {brief && issue ? (
            <>
              <p>Paste this into your chosen agent. It can use its existing GitHub access. Its results stay with the linked issue or pull request.</p>
              <CopyProjectBrief key={issue.number} brief={brief}
                fileName={`${repo.repository.split("/").at(-1)}-issue-${issue.number}.md`} />
            </>
          ) : <p>Choose an issue from the project sample to prepare an agent brief.</p>}
          <div className="project-map-actions">
            <a href="/docs#project-map">API and MCP guidance</a>
            <a href="/share/project-map">Open public replay</a>
          </div>
          {repo.repository === "loftwah/app-composer" && <PreviewFinding />}
          <details open={automationOpen} onToggle={(event) => setAutomationOpen(event.currentTarget.open)}>
            <summary>Workspace automations</summary>
            {automationOpen && <WorkspaceAutomation />}
          </details>
        </>
      )}
    </ProjectMap>
  );
}

function PreviewFinding() {
  const [notes, setNotes] = useState("");
  return (
    <details>
      <summary>Developer · Get Ready preview check</summary>
      <div className="project-map-brief">
        <p>{scoutReview.summary}</p>
        <p>{scoutReview.layer} · {scoutReview.finding} · guide {scoutReview.source.slice(0,8)} · 5.1 s CLI · 34.6 s MCP · no paid calls</p>
        <div className="project-map-actions">
          <a href={scoutReview.evidence}>{scoutReview.run}</a>
          <a href="/benchmarks/suites#scout-01">Compare the checks</a>
          <a href="https://github.com/loftwah/app-composer/issues/1127">Check existing work</a>
        </div>
        <p>With the isolated preview running, try <code>{scoutReview.command}</code>. Replace mcp with cli to repeat the finding.</p>
        <label>Issue draft for review
          <textarea rows={3} maxLength={1200} value={notes} placeholder="Add constraints or a different fix" onChange={event => setNotes(event.currentTarget.value)} />
        </label>
        <p>Notes stay here until you copy or download the draft. Nothing is filed on GitHub.</p>
        <CopyProjectBrief brief={scoutProposal(notes)} fileName={scoutReview.run + "-" + scoutReview.finding + ".md"} />
      </div>
    </details>
  );
}
