import { useEffect, useState, type SubmitEvent } from "react";
import { Button } from "@cloudflare/kumo";
import type { PluginAdminExports } from "emdash";
import { useLocation } from "@tanstack/react-router";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  analyticsMcpScope,
  analyticsPath,
  analyticsPluginId,
  probeStateLabels,
  workspaceOutcomesPath,
} from "../lib/project-analytics-contract";
import type {
  AnalyticsOverview,
  ProjectAnalytics,
} from "../lib/project-analytics";
import {
  dailyValuesCsv,
  formatPortfolioValue,
  previousPeriod,
  reportAddress,
  type Period,
} from "../lib/portfolio-report";
import "./project-analytics-admin.css";

const dayMs = 86_400_000;
const fullDate = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const utcTime = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const valueText = (value: number | null, unit: "count" | "seconds") =>
  value === null ? "Unavailable" : formatPortfolioValue(value, unit);
const usageLabels = {
  reported: "Data returned",
  "no-observations": "No retained observations",
  unavailable: "Report unavailable",
  unconfigured: "No usage source",
} as const;
const checkLabels = {
  passing: "Responding",
  recovered: "Responded after failure",
  failing: "Repeated check failures",
  "failed-once": "Latest check failed",
  stale: "Checks overdue",
  waiting: "Waiting for first check",
  unavailable: "Check history unavailable",
} as const;
const qualityLabels = {
  exact: "Exact",
  partial: "Partial",
  bounded: "Lower bound",
  sampled: "Sampled",
  unavailable: "Unavailable",
} as const;
type Report = AnalyticsOverview | ProjectAnalytics;
type Check = NonNullable<AnalyticsOverview["projects"][number]["checks"]>;

function adminLink(period: Period, project?: string) {
  if (project) return reportAddress(project, period, undefined, analyticsPath);
  return `${analyticsPath}?${new URLSearchParams({ from: period.from, to: period.to })}`;
}

function saveFile(name: string, type: string, data: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CheckStatus({ value }: { value: Check | null }) {
  if (!value) return <span className="pa-muted">No endpoint check</span>;
  return (
    <span className="pa-check-state" data-state={value.state}>
      {checkLabels[value.state]}
    </span>
  );
}

function Overview({ report }: { report: AnalyticsOverview }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const atRisk = (row: AnalyticsOverview["projects"][number]) =>
    row.checks &&
    ["failing", "failed-once", "stale", "unavailable"].includes(
      row.checks.state,
    );
  const usageGap = (row: AnalyticsOverview["projects"][number]) =>
    row.usage !== "reported" ||
    row.missingMeasures.length > 0 ||
    row.metrics.some(
      (metric) =>
        metric.readDays !== report.period.days || metric.quality !== "exact",
    );
  const recording = report.projects.filter(
    ({ usage }) => usage === "reported",
  ).length;
  const monitored = report.projects.filter(
    ({ checks }) => checks !== null,
  ).length;
  const attention = report.projects.filter(atRisk).length;
  const shown = report.projects.filter((row) => {
    return (
      `${row.name} ${row.category}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (filter === "all" ||
        (filter === "attention" && atRisk(row)) ||
        (filter === "gaps" && usageGap(row)))
    );
  });
  return (
    <>
      <dl className="pa-overview-totals">
        <div>
          <dt>Projects reporting usage</dt>
          <dd>
            {recording} <small>of {report.projects.length}</small>
          </dd>
        </div>
        <div>
          <dt>Scheduled endpoint checks</dt>
          <dd>
            {monitored} <small>projects</small>
          </dd>
        </div>
        <div>
          <dt>Checks to investigate</dt>
          <dd>
            {attention} <small>projects</small>
          </dd>
        </div>
      </dl>
      <section aria-labelledby="pa-projects">
        <div className="pa-section-head">
          <h2 id="pa-projects">Projects</h2>
          <div className="pa-list-controls">
            <label>
              Find a project
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label>
              Show
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value="all">All projects</option>
                <option value="attention">Checks to investigate</option>
                <option value="gaps">Usage gaps</option>
              </select>
            </label>
          </div>
        </div>
        {shown.length ? (
          <ul className="pa-project-list">
            {shown.map((row) => (
              <li key={row.id}>
                <div className="pa-project-name">
                  <a href={row.links.admin}>{row.name}</a>
                  <span>{row.category}</span>
                </div>
                <div className="pa-project-usage">
                  {row.metrics.some(({ value }) => value !== null) ? (
                    <ul aria-label="Reported measures">
                      {row.metrics
                        .filter(({ value }) => value !== null)
                        .slice(0, 3)
                        .map((metric) => (
                          <li key={metric.key}>
                            <b>
                              {metric.quality === "bounded" ? "≥ " : ""}
                              {valueText(metric.value, metric.unit)}
                            </b>{" "}
                            {metric.label}
                            {metric.quality !== "exact" && (
                              <span className="pa-metric-quality">
                                {" "}
                                · {qualityLabels[metric.quality]}
                              </span>
                            )}
                          </li>
                        ))}
                    </ul>
                  ) : (
                    <span className="pa-muted">{usageLabels[row.usage]}</span>
                  )}
                </div>
                <div className="pa-project-check">
                  <CheckStatus value={row.checks} />
                  {row.checks && (
                    <span className="pa-muted">{row.checks.label}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status">No projects match these filters.</p>
        )}
      </section>
    </>
  );
}

function Trend({ report }: { report: ProjectAnalytics }) {
  const [key, setKey] = useState<string>();
  const [day, setDay] = useState(report.period.days - 1);
  const metric =
    report.usage.metrics.find((item) => item.key === key) ??
    report.usage.metrics.find(({ value }) => value !== null) ??
    report.usage.metrics[0];
  const checksOnDay = report.monitoring.history?.days[day];
  const activeDay = metric?.days[day];
  const priorDay = metric?.comparison?.days[day];
  const height = 122;
  const width = metric ? Math.max(metric.days.length * 22, 176) : 176;
  const step = metric ? width / metric.days.length : width;
  const prior = metric?.comparison;
  const max = Math.max(
    1,
    ...(metric?.days ?? []).map((point) => point.value ?? 0),
    ...(prior?.days ?? []).map((point) => point.value ?? 0),
  );

  return (
    <section className="pa-panel" aria-labelledby="pa-usage">
      <div className="pa-section-head">
        <h2 id="pa-usage">Recorded usage</h2>
        {metric && (
          <label>
            Measure
            <select
              value={metric.key}
              onChange={(event) => setKey(event.target.value)}
            >
              {report.usage.metrics.map((item) => (
                <option value={item.key} key={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {metric && activeDay ? (
        <>
          <div className="pa-reading">
            <div>
              <strong>
                {metric.quality === "bounded" && metric.value !== null
                  ? "≥ "
                  : ""}
                {valueText(metric.value, metric.unit)}
              </strong>
              <span>
                {metric.label} · {qualityLabels[metric.quality]} ·{" "}
                {metric.readDays}/{report.period.days} days recorded
              </span>
            </div>
            <div className="pa-comparison">
              {prior ? (
                <>
                  <strong>
                    {prior.delta > 0 ? "+" : prior.delta < 0 ? "−" : ""}
                    {valueText(Math.abs(prior.delta), metric.unit)}
                  </strong>
                  <span>
                    {prior.percent === null
                      ? "Prior total was zero"
                      : `${prior.percent > 0 ? "+" : ""}${new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 }).format(prior.percent)}%`}{" "}
                    · {report.usage.previous.from} to {report.usage.previous.to}
                  </span>
                </>
              ) : (
                <span>
                  Previous-period comparison needs matching definitions and
                  complete, exact data in both windows.
                </span>
              )}
            </div>
          </div>
          <div className="pa-chart">
            <svg
              aria-hidden="true"
              viewBox={`0 0 ${width} ${height + 8}`}
              preserveAspectRatio="none"
            >
              <path
                className="pa-gridline"
                d={`M0 ${height / 2}H${width} M0 ${height}H${width}`}
              />
              <rect
                className="pa-selected"
                x={day * step}
                y="0"
                width={step}
                height={height + 8}
              />
              {metric.days.map((point, index) => {
                const previous = prior?.days[index].value;
                const current = point.value;
                const currentHeight =
                  current === null
                    ? 0
                    : Math.max(2, (current / max) * (height - 15));
                const previousHeight =
                  previous === undefined || previous === null
                    ? 0
                    : Math.max(2, (previous / max) * (height - 15));
                return (
                  <g key={point.date}>
                    {previousHeight > 0 && (
                      <rect
                        className="pa-previous-bar"
                        x={index * step + step * 0.14}
                        y={height - previousHeight}
                        width={step * 0.27}
                        height={previousHeight}
                      />
                    )}
                    {current !== null ? (
                      <rect
                        className={
                          point.partial || point.capped
                            ? "pa-limited-bar"
                            : "pa-current-bar"
                        }
                        x={index * step + step * (prior ? 0.49 : 0.2)}
                        y={height - currentHeight}
                        width={step * (prior ? 0.32 : 0.6)}
                        height={currentHeight}
                      />
                    ) : (
                      <path
                        className="pa-gap"
                        d={`M${index * step + step * 0.3} ${height - 2}l${step * 0.4} -8m${-step * 0.4} 0l${step * 0.4} 8`}
                      />
                    )}
                  </g>
                );
              })}
            </svg>
            <div className="pa-chart-axis">
              <span>{report.period.from}</span>
              <span>{report.period.to}</span>
            </div>
            <div className="pa-chart-key">
              <span>
                <i className="pa-key-current" /> Current period
              </span>
              {prior && (
                <span>
                  <i className="pa-key-previous" /> Prior period
                </span>
              )}
              <span>× Missing day</span>
            </div>
          </div>
          <div className="pa-day">
            <label>
              Inspect UTC day
              <input
                type="range"
                min={0}
                max={metric.days.length - 1}
                value={day}
                aria-valuetext={fullDate.format(new Date(activeDay.date))}
                onChange={(event) => setDay(Number(event.target.value))}
              />
            </label>
            <output aria-live="polite">
              {activeDay.date} · {activeDay.capped ? "At least " : ""}
              {valueText(activeDay.value, metric.unit)}
              {activeDay.partial && " (partial)"}
              {priorDay && (
                <span>
                  Prior {priorDay.date} ·{" "}
                  {valueText(priorDay.value, metric.unit)}
                </span>
              )}
              {checksOnDay && (
                <span>
                  Endpoint checks · {checksOnDay.passed} passed ·{" "}
                  {checksOnDay.failed} failed ·{" "}
                  {checksOnDay.expected -
                    checksOnDay.passed -
                    checksOnDay.failed}{" "}
                  missing
                </span>
              )}
            </output>
          </div>
          <p>{metric.definition}</p>
          <details className="pa-disclosure">
            <summary>Daily values and coverage</summary>
            <div className="pa-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">UTC date</th>
                    <th scope="col">Recorded value</th>
                    {prior && <th scope="col">Prior date and value</th>}
                  </tr>
                </thead>
                <tbody>
                  {metric.days.map((point, index) => (
                    <tr key={point.date}>
                      <th scope="row">{point.date}</th>
                      <td>
                        {point.capped ? "≥ " : ""}
                        {valueText(point.value, metric.unit)}
                        {point.partial ? " (partial)" : ""}
                      </td>
                      {prior && (
                        <td>
                          {prior.days[index].date} ·{" "}
                          {valueText(prior.days[index].value, metric.unit)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button
              variant="secondary"
              onClick={() =>
                saveFile(
                  `${report.project.id}-${metric.key}-${report.period.from}.csv`,
                  "text/csv",
                  dailyValuesCsv(metric.days),
                )
              }
            >
              Download daily CSV
            </Button>
          </details>
        </>
      ) : (
        <p>
          {usageLabels[report.usage.status]}.{" "}
          {report.usage.status === "unconfigured"
            ? "This project can still have endpoint checks."
            : "Open the producer report to inspect coverage."}
        </p>
      )}
      <details className="pa-disclosure">
        <summary>Usage sources and limits</summary>
        {report.usage.missingMeasures.length > 0 && (
          <p>
            Measures omitted by the source:{" "}
            {report.usage.missingMeasures.join(", ")}.
          </p>
        )}
        {report.usage.limitations.map((note) => (
          <p key={note}>{note}</p>
        ))}
        {report.usage.source.revision && (
          <p>
            Reporting revision <code>{report.usage.source.revision}</code>
          </p>
        )}
        <nav aria-label="Usage evidence" className="pa-links">
          {report.links.publicReport && (
            <a href={report.links.publicReport}>Public activity report</a>
          )}
          {report.usage.source.current && (
            <a href={report.usage.source.current}>Current producer data</a>
          )}
          {report.usage.source.previous && (
            <a href={report.usage.source.previous}>Previous producer data</a>
          )}
          {!report.usage.source.current && (
            <span className="pa-muted">
              This project has no registered aggregate usage endpoint.
            </span>
          )}
        </nav>
      </details>
    </section>
  );
}

function Checks({ report }: { report: ProjectAnalytics }) {
  const {
    checks,
    monitoring: { recent, history, intervalMinutes },
  } = report;
  const missing = history
    ? history.expected - history.passed - history.failed
    : 0;
  return (
    <section className="pa-panel" aria-labelledby="pa-checks">
      <div className="pa-section-head">
        <h2 id="pa-checks">Endpoint checks</h2>
        <CheckStatus value={checks} />
      </div>
      {checks && (
        <>
          <p>
            <a href={checks.url}>{checks.label}</a> · every {intervalMinutes}{" "}
            minutes
          </p>
          {checks.latest && (
            <p className="pa-muted">
              Latest sample {utcTime.format(checks.latest.observedAt)} UTC ·{" "}
              {probeStateLabels[checks.latest.state]}
              {checks.latest.status !== null &&
                ` · HTTP ${checks.latest.status}`}{" "}
              · {checks.latest.elapsedMs} ms
              {checks.latest.revision && (
                <span className="pa-latest-revision">
                  {" "}
                  · <code>{checks.latest.revision}</code>
                </span>
              )}
            </p>
          )}
          {history ? (
            <>
              <div
                className="pa-check-counts"
                aria-label="Samples in the selected date range"
              >
                {history.passed.toLocaleString("en-AU")} passed ·{" "}
                {history.failed.toLocaleString("en-AU")} failed ·{" "}
                {missing.toLocaleString("en-AU")} missing of{" "}
                {history.expected.toLocaleString("en-AU")} slots
              </div>
              <details className="pa-disclosure">
                <summary>Daily check coverage and latency</summary>
                <div className="pa-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">UTC date</th>
                        <th scope="col">Passed</th>
                        <th scope="col">Failed</th>
                        <th scope="col">Missing</th>
                        <th scope="col">p95</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.days.map((day) => (
                        <tr key={day.date}>
                          <th scope="row">{day.date}</th>
                          <td>{day.passed}</td>
                          <td>{day.failed}</td>
                          <td>{day.expected - day.passed - day.failed}</td>
                          <td>
                            {day.p95Ms === null ? "—" : `${day.p95Ms} ms`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="pa-muted">
                  p95 appears with 20 successful samples in a UTC day. Missing
                  checks include time before monitoring began.
                </p>
              </details>
            </>
          ) : (
            <p>
              The selected check history could not be read. Refresh to retry.
            </p>
          )}
          {recent.length > 0 && (
            <details className="pa-disclosure">
              <summary>Latest scheduled samples</summary>
              <ul className="pa-evidence-list">
                {recent.map((sample) => (
                  <li key={sample.slot}>
                    {utcTime.format(sample.observedAt)} UTC ·{" "}
                    {probeStateLabels[sample.state]}
                    {sample.status !== null &&
                      ` · HTTP ${sample.status}`} · {sample.elapsedMs} ms
                  </li>
                ))}
              </ul>
            </details>
          )}
          {history?.failedSamples.length ? (
            <details className="pa-disclosure">
              <summary>Recent failures in this period</summary>
              <ul className="pa-evidence-list">
                {history.failedSamples.map((sample) => (
                  <li key={sample.slot}>
                    {utcTime.format(sample.observedAt)} UTC ·{" "}
                    {probeStateLabels[sample.state]}
                    {sample.status !== null && ` · HTTP ${sample.status}`}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <details className="pa-disclosure">
            <summary>Observed revision changes</summary>
            {history?.revisionChanges.length ? (
              <ul className="pa-evidence-list">
                {history.revisionChanges.map((change) => (
                  <li key={change.at}>
                    {utcTime.format(change.at)} UTC ·{" "}
                    <code>{change.previous.slice(0, 10)}</code> to{" "}
                    {change.url ? (
                      <a href={change.url}>
                        <code>{change.revision.slice(0, 10)}</code>
                      </a>
                    ) : (
                      <code>{change.revision.slice(0, 10)}</code>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                No revision changes were observed within the selected check
                history.
              </p>
            )}
          </details>
          <p className="pa-muted">
            {checks.kind === "page"
              ? "Checks for a successful HTML response. Browser behaviours need their own checks."
              : checks.kind === "build"
                ? "Validates the public build manifest. Individual site journeys need their own checks."
                : "Validates the service’s published health response. Coverage follows that endpoint’s contract."}
          </p>
        </>
      )}
    </section>
  );
}

function AnalyticsPage() {
  const search = useLocation({ select: (location) => location.searchStr });
  return <AnalyticsReport key={search} search={search} />;
}

function AnalyticsReport({ search }: { search: string }) {
  const [selection] = useState(() => {
    const params = new URLSearchParams(search);
    const project = params.get("project");
    const from = params.get("from");
    const to = params.get("to");
    const days = params.get("days") === "30" ? 30 : 7;
    return { project, input: from && to ? { from, to } : { days } };
  });
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(true);
  const [linkStatus, setLinkStatus] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => controller.abort("timeout"),
      17_000,
    );
    const route = selection.project ? "project" : "overview";
    setBusy(true);
    setError("");
    void apiFetch(`/_emdash/api/plugins/${analyticsPluginId}/${route}`, {
      method: "POST",
      cache: "no-store",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...selection.input,
        ...(selection.project && { project: selection.project }),
      }),
    })
      .then((response) =>
        parseApiResponse<Report>(response, "Analytics could not be loaded."),
      )
      .then((result) => {
        if (
          result.schema !==
            (selection.project
              ? "composer.project-analytics/1"
              : "composer.analytics-overview/1") ||
          ("project" in result && result.project.id !== selection.project) ||
          ("from" in selection.input &&
            (selection.input.from !== result.period.from ||
              selection.input.to !== result.period.to))
        )
          throw new Error(
            "The server returned a different report. Open Project analytics and select the period again.",
          );
        setReport(result);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(
            reason instanceof Error
              ? reason.message
              : "Analytics could not be loaded.",
          );
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (
          !controller.signal.aborted ||
          controller.signal.reason === "timeout"
        ) {
          if (controller.signal.aborted)
            setError("Analytics took too long to respond. Refresh to retry.");
          setBusy(false);
        }
      });
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [selection, attempt]);

  function chooseDate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!report) return;
    const end = String(new FormData(event.currentTarget).get("end") ?? "");
    const endMs = Date.parse(end);
    if (!Number.isFinite(endMs)) return;
    const from = new Date(endMs - (report.period.days - 1) * dayMs)
      .toISOString()
      .slice(0, 10);
    location.assign(
      adminLink(
        { from, to: end, days: report.period.days },
        selection.project ?? undefined,
      ),
    );
  }

  const detail = report && "project" in report ? report : undefined;
  const rangeLink = (days: 7 | 30) =>
    `${analyticsPath}?${new URLSearchParams({
      days: String(days),
      ...(selection.project && { project: selection.project }),
    })}`;
  return (
    <div className="project-analytics">
      <header className="pa-header">
        {detail && (
          <a className="pa-back" href={adminLink(detail.period)}>
            All project analytics
          </a>
        )}
        <div className="pa-section-head">
          <div>
            <h1>{detail?.project.name ?? "Project analytics"}</h1>
            <p>
              {detail
                ? "Usage, endpoint history and source evidence."
                : "See which projects have activity, what can be compared and which production endpoints need a look."}
            </p>
          </div>
          <a href={workspaceOutcomesPath}>Workspace outcomes</a>
        </div>
      </header>
      <div className="pa-controls" aria-label="Report controls">
        <nav
          aria-label="Latest completed reporting periods"
          className="pa-range"
        >
          <a href={rangeLink(7)}>Latest 7 days</a>
          <a href={rangeLink(30)}>Latest 30 days</a>
        </nav>
        {report && (
          <>
            <form onSubmit={chooseDate}>
              <label>
                Period ends (UTC)
                <input
                  name="end"
                  type="date"
                  required
                  defaultValue={report.period.to}
                  max={new Date(
                    Date.parse(new Date().toISOString().slice(0, 10)) - dayMs,
                  )
                    .toISOString()
                    .slice(0, 10)}
                />
              </label>
              <Button variant="secondary" type="submit">
                Go to date
              </Button>
            </form>
            <a
              href={adminLink(
                previousPeriod(report.period),
                selection.project ?? undefined,
              )}
            >
              Previous period
            </a>
          </>
        )}
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => setAttempt((value) => value + 1)}
        >
          Refresh
        </Button>
      </div>
      {error && (
        <p className="pa-error" role="alert">
          {error} {report && "The last completed report is still shown."}
        </p>
      )}
      {busy && (
        <p role="status">
          {report
            ? "Refreshing report…"
            : "Reading project data and endpoint checks…"}
        </p>
      )}
      {report && (
        <>
          <div className="pa-stamp">
            <strong>
              {report.period.from} to {report.period.to} UTC
            </strong>
            <span>Read {utcTime.format(new Date(report.generatedAt))} UTC</span>
          </div>
          {detail ? (
            <>
              <Trend
                key={`${detail.project.id}-${detail.period.to}`}
                report={detail}
              />
              <Checks report={detail} />
            </>
          ) : (
            "projects" in report && <Overview report={report} />
          )}
          <footer className="pa-footer">
            <div className="pa-links">
              <Button
                variant="secondary"
                onClick={() =>
                  saveFile(
                    `analytics-${detail?.project.id ?? "portfolio"}-${report.period.from}.json`,
                    "application/json",
                    JSON.stringify(report, null, 2),
                  )
                }
              >
                Download report JSON
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const url = new URL(
                    adminLink(report.period, detail?.project.id),
                    location.origin,
                  );
                  void navigator.clipboard.writeText(url.href).then(
                    () => setLinkStatus("Dated admin link copied."),
                    () =>
                      setLinkStatus(
                        "Clipboard unavailable. Use the dated link.",
                      ),
                  );
                }}
              >
                Copy dated link
              </Button>
              <a href={adminLink(report.period, detail?.project.id)}>
                Dated report
              </a>
              {detail?.links.repository && (
                <a href={detail.links.repository}>Repository</a>
              )}
              {!detail && (
                <a href="/activity/portfolio">Public portfolio reports</a>
              )}
            </div>
            <p role="status">{linkStatus}</p>
            <details className="pa-disclosure">
              <summary>Connect an agent</summary>
              <p>
                Enable Agent access for Project analytics in EmDash. Use the
                existing Cloudflare Access connection and a named token scoped
                only to <code>{analyticsMcpScope}</code>, expiring within 30
                days.
              </p>
              <p>
                The read-only tools return an overview, one project’s evidence,
                or a workspace report for a workspace the issuing administrator
                can already access.
              </p>
            </details>
          </footer>
        </>
      )}
    </div>
  );
}

export const pages: PluginAdminExports["pages"] = {
  "/projects": AnalyticsPage,
};
