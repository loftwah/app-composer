import { scoutReview, scoutProposal } from "../lib/scout-review";
import { projectMapInventory } from "../lib/project-map-inventory.ts";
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
  const unlistedIssue = Boolean(issueNumber && !issue);
  const reviewIssueNumber = issue?.number ?? issueNumber;
  const pull = reviewIssueNumber
    ? issue && findIssueOpenPullRequest(repo, issue)
    : repo.openPullRequests.state === "ok" ? repo.openPullRequests.items[0] : undefined;
  const live = repo.liveIdentity.state === "ok" ? repo.liveIdentity : undefined;
  const check = projectMapInventory.find(project => project.repository === repo.repository)?.verification;
  const blocked = Boolean(issue?.blockedByLabel || issue?.blockers.length);
  const issueReceipt = reviewIssueNumber ? findIssueReleaseReceipt(repo.receiptHistory, reviewIssueNumber) : undefined;
  const releasedPullNumber = issueReceipt?.pullRequestNumber;
  const releasedPullUrl = releasePullRequestUrl(repo.repository, releasedPullNumber);
  const [automationOpen, setAutomationOpen] = useState(false);
  const liveStatus = live?.receipt?.stage === "verified" ? "Live check recorded"
    : live?.receipt?.stage === "deployed" ? "Deployment recorded"
    : live ? "Build observed" : "Source unconfirmed";

  const brief = reviewIssueNumber && projectHandoffBrief(repo, issue ?? reviewIssueNumber);
  const issueUrl = issue?.url ?? `https://github.com/${repo.repository}/issues/${reviewIssueNumber}`;
  const receipt = issueReceipt && (
    <p className="project-map-meta">
      {issueReceipt.stage === "verified" ? "Live check recorded" : "Deployment recorded"} for #{reviewIssueNumber}
      {" · "}<a href={issueReceipt.url} target="_blank" rel="noreferrer">{issueReceipt.title}</a>
      {" · "}<a href={`https://github.com/${repo.repository}/commit/${issueReceipt.revision}`} target="_blank" rel="noreferrer">{issueReceipt.revision.slice(0, 8)}</a>
      {releasedPullUrl && <>{" · "}<a href={releasedPullUrl} target="_blank" rel="noreferrer">PR #{releasedPullNumber}</a></>}
      {issueReceipt.verificationScope && <>{" · "}{issueReceipt.verificationScope}</>}
    </p>
  );

  return (
    <ProjectMap
      station={station}
      onStation={(next) => onNavigate(next, issueNumber ?? issue?.number)}
      signals={{
        work: {
          label: issue ? (blocked ? `#${issue.number} · Blocked` : `#${issue.number} · Open`)
            : unlistedIssue ? `#${reviewIssueNumber} · Check status` : repo.plan.state === "ok" ? "No sampled issues" : "Issues unavailable",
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
          <h2>{issue ? issue.title : unlistedIssue ? `Check issue #${reviewIssueNumber}` : "Choose what to work on"}</h2>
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
          {reviewIssueNumber ? (
            <>
              {unlistedIssue && <p>This number comes from the map link. Check the issue on GitHub for its current status.</p>}
              {issue && blocked && (
                <p>Blocked {issue.blockers.length ? `· ${issueCountLabel(issue.blockers.length, "recorded dependency")}` : "by a source label"}.{issue.blockers.map((entry) => (
                  <span key={entry.repository + entry.number}>{" "}{entry.url
                    ? <a href={entry.url}>{entry.repository} #{entry.number}</a>
                    : <span>{entry.repository} #{entry.number}</span>}</span>
                ))}</p>
              )}
              <div className="project-map-actions">
                <a className="project-map-primary" href={issueUrl} target="_blank" rel="noreferrer">Open issue #{reviewIssueNumber}</a>
                <button type="button" onClick={(event) => {
                  const map = event.currentTarget.closest(".project-map");
                  onNavigate("handoff", reviewIssueNumber);
                  map?.querySelector<HTMLButtonElement>('[data-map-station="handoff"]')?.focus();
                }}>Hand off this issue</button>
                {focusDecisionHref && <a href={focusDecisionHref}>Set project focus</a>}
              </div>
              {receipt}
            </>
          ) : <p>{repo.plan.state !== "ok" ? repo.plan.reason : "The latest read found no open issues in its sample."}</p>}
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
          {receipt}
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
          {check && (
            <>
              <p>{check.next}</p>
              <div className="project-map-actions">
                <a href={check.identity} target="_blank" rel="noreferrer">Standalone build · {check.field}</a>
                {check.mountedIdentity && <a href={check.mountedIdentity} target="_blank" rel="noreferrer">Mounted build · revision</a>}
              </div>
              <p>Run this in the App Composer checkout</p>
              <code style={{ overflowWrap: "anywhere" }}>{check.command}</code>
            </>
          )}
        </>
      )}
      {station === "handoff" && (
        <>
          <h2>{reviewIssueNumber ? `Hand off #${reviewIssueNumber}` : "Hand off project work"}</h2>
          {brief && reviewIssueNumber ? (
            <>
              {receipt}
              <p>
                <a href={issueUrl} target="_blank" rel="noreferrer">Open issue #{reviewIssueNumber}</a>
                {unlistedIssue && " · Outside the current sample. Confirm the issue and its status on GitHub first."}
                {!receipt && (repo.receiptHistory?.reason
                  ? <> · {repo.receiptHistory.reason} <a href="https://github.com/loftwah/app-composer/issues/11" target="_blank" rel="noreferrer">Check the release record</a></>
                  : " · No matching release in this view.")}
              </p>
              <p>Give the brief to your agent using its existing access. Copying starts no job. Reload this page for recent release evidence.</p>
              <CopyProjectBrief key={reviewIssueNumber} brief={brief}
                fileName={`${repo.repository.split("/").at(-1)}-issue-${reviewIssueNumber}.md`} />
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
