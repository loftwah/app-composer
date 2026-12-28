import CloudflareRecipe from "../components/CloudflareRecipe";
import "../styles/loading.css";
import { withFinder } from "./admin-finder";
import {
  lazy, Suspense,
  useEffect,
  useState,
  type MouseEvent,
  type PointerEvent,
  type SubmitEvent,
} from "react";
import { Button } from "@cloudflare/kumo";
import type { PluginAdminExports } from "emdash";
import { useLocation, useRouter } from "@tanstack/react-router";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  analyticsMcpScope,
  analyticsPath,
  analyticsPluginId,
  dailyCoverage,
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
import { Explain } from "../components/Explain";
import "./project-analytics-admin.css";

const SearchWorkbench = lazy(() => import("./search-workbench").then(m => ({default:m.SearchWorkbench})));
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
  capped: "Capped days",
  mismatch: "Daily values differ from total",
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

type Row = AnalyticsOverview["projects"][number];
type Metric = Row["metrics"][number];
type View = {
  filter: "all" | "issues" | "pending" | "gaps";
  search: string;
  focus: string;
  series: string;
};
type Investigation = { view: View; change: (update: Partial<View>) => void };

function Strip({ metric }: { metric: Metric }) {
  const high = Math.max(1, ...metric.daily.map((value) => value ?? 0));
  return (
    <svg
      className="pa-strip"
      aria-hidden="true"
      viewBox={`0 0 ${metric.daily.length * 12} 58`}
      preserveAspectRatio="none"
    >
      {metric.daily.map((value, index) => {
        const x = index * 12 + 2;
        if (value === null)
          return (
            <path
              key={index}
              d={`M${x} 47l8 8m-8 0l8 -8`}
              stroke="currentColor"
              fill="none"
              vectorEffect="non-scaling-stroke"
              strokeWidth="1.5"
            />
          );
        const height = value === 0 ? 1 : Math.max(2, (value / high) * 54);
        const limited =
          metric.capped.includes(index) || metric.partial.includes(index);
        return (
          <rect
            key={index}
            x={x}
            y={56 - height}
            width="8"
            height={height}
            fill={limited ? "var(--pa-prior)" : "currentColor"}
          />
        );
      })}
    </svg>
  );
}

function featuredSeries(report: AnalyticsOverview, series: string) {
  const options = report.projects.flatMap((row) =>
    row.metrics
      .filter((m) => m.value !== null)
      .map((metric) => ({ row, metric, id: row.id + "/" + metric.key })),
  );
  // Preserve catalogue order. Different units and project sizes cannot be ranked together.
  const selected =
    options.find((item) => item.id === series) ??
    options.find(
      ({ metric: m }) =>
        dailyCoverage(m) === "exact" && new Set(m.daily).size > 1,
    ) ??
    options[0];
  return { options, selected };
}

function Highlight({
  report,
  view,
  change,
}: { report: AnalyticsOverview } & Investigation) {
  const { options, selected } = featuredSeries(report, view.series);
  if (!selected)
    return (
      <div className="pa-lead">
        <h2>No recorded usage</h2>
        <p>Open a project to check its source and reporting limits.</p>
      </div>
    );
  const { row, metric } = selected;
  const last = metric.daily.length - 1;
  const complete = dailyCoverage(metric) === "exact";
  const peak = complete
    ? metric.daily.indexOf(Math.max(...metric.daily.map((value) => value ?? 0)))
    : -1;
  const highlightDay =
    peak >= 0 && new Set(metric.daily).size > 1 ? peak : last;
  const date = new Date(Date.parse(report.period.from) + highlightDay * dayMs)
    .toISOString()
    .slice(0, 10);
  return (
    <div className="pa-lead">
      {view.series && view.series !== selected.id && (
        <span role="status">
          That measure is unavailable. Showing {row.name} · {metric.label}.
        </span>
      )}
      <select
        aria-label="Featured project and measure"
        value={selected.id}
        onChange={(event) => change({ series: event.target.value })}
      >
        {options.map(({ row, metric, id }) => (
          <option key={id} value={id}>
            {row.name} · {metric.label}
          </option>
        ))}
      </select>
      <a href={metric.link + "&day=" + date} data-pa-return="lead">
        <div>
          <strong>
            {metric.quality === "bounded" ? "≥ " : ""}
            {valueText(metric.value, metric.unit)}
          </strong>
          <span>{metric.label}</span>
        </div>
        <Strip metric={metric} />
        {!complete && (
          <span className="pa-strip-key">
            {[
              metric.daily.includes(null) && "× Missing day",
              (metric.capped.length || metric.partial.length) > 0 &&
                "Blue bars show limited readings",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        )}
        <span className="pa-finding">
          {peak >= 0
            ? new Set(metric.daily).size === 1
              ? `${valueText(metric.daily[peak], metric.unit)} every day`
              : `Peak of ${valueText(metric.daily[peak], metric.unit)} on ${fullDate.format(new Date(date))}`
            : `${metric.readDays}/${report.period.days} days · ${qualityLabels[dailyCoverage(metric)]}`}
          {" · "}
          <u>Inspect days</u>
        </span>
      </a>
    </div>
  );
}

function Overview({
  report,
  view,
  change,
}: { report: AnalyticsOverview } & Investigation) {
  const { search, filter } = view;
  const { latestFailed, missingOrOverdue, usageLimits } = report.findings;
  const ids = {
    all: report.projects.map((row) => row.id),
    issues: latestFailed,
    pending: missingOrOverdue,
    gaps: usageLimits,
  };
  const monitored = report.projects.filter((row) => row.checks).length;
  const shown = report.projects.filter(
    (row) =>
      ids[filter].includes(row.id) &&
      `${row.name} ${row.category}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const current = monitored - latestFailed.length - missingOrOverdue.length;
  const latestSample = Math.max(
    0,
    ...report.projects.map((row) => row.checks?.latest?.observedAt ?? 0),
  );
  const allWaiting =
    monitored > 0 &&
    report.projects.every(
      (row) => !row.checks || row.checks.state === "waiting",
    );
  const recording = report.projects.filter(
    (row) => row.usage === "reported",
  ).length;

  useEffect(() => {
    if (!view.focus) return;
    const target = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".project-analytics [data-pa-return]",
      ),
    ).find((element) => element.dataset.paReturn === view.focus);
    const focus = target ?? document.getElementById("pa-search");
    focus?.focus({ preventScroll: true });
    focus?.scrollIntoView({ block: "center" });
    change({ focus: "" });
  }, [view.focus, change]);

  function narrow(next: View["filter"]) {
    change({ filter: next, search: "" });
    document.getElementById("pa-projects")?.focus({ preventScroll: true });
    document.getElementById("pa-projects")?.scrollIntoView({ block: "start" });
  }

  return (
    <>
      <section className="pa-pulse" aria-label="Portfolio findings">
        <Highlight report={report} view={view} change={change} />
        <div className="pa-findings">
          <button
            type="button"
            onClick={() =>
              narrow(
                latestFailed.length
                  ? "issues"
                  : missingOrOverdue.length
                    ? "pending"
                    : "all",
              )
            }
          >
            <span>Endpoint checks now</span>
            <strong>
              {latestFailed.length
                ? `${latestFailed.length} failed`
                : allWaiting
                  ? "Awaiting first checks"
                  : missingOrOverdue.length
                    ? `${missingOrOverdue.length} missing or overdue`
                    : monitored
                      ? `${current} responding`
                      : "No checks configured"}
            </strong>
            <span>
              {latestFailed.length && missingOrOverdue.length
                ? `${missingOrOverdue.length} missing or overdue`
                : latestSample && current === monitored
                  ? `Last check ${shortTime.format(latestSample)} UTC`
                  : `${monitored} scheduled`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => narrow(usageLimits.length ? "gaps" : "all")}
          >
            <span>Usage coverage</span>
            <strong>
              {usageLimits.length
                ? `${usageLimits.length} with limits`
                : "Full coverage"}
            </strong>
            <span>
              {recording} of {report.projects.length} reporting
            </span>
          </button>
        </div>
      </section>
      <section aria-labelledby="pa-projects">
        <div className="pa-section-head">
          <h2 id="pa-projects" tabIndex={-1}>
            Projects
          </h2>
          <div className="pa-list-controls">
            <input
              id="pa-search"
              type="search"
              placeholder="Find a project"
              aria-label="Find a project"
              maxLength={80}
              value={search}
              onChange={(event) => change({ search: event.target.value })}
            />
          </div>
        </div>
        <div
          className="pa-board-controls"
          role="group"
          aria-label="Filter projects"
        >
          {(
            [
              ["all", "All projects"],
              ["issues", "Failed checks"],
              ["pending", "Missing or overdue"],
              ["gaps", "Usage limits"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => change({ filter: id })}
            >
              {label} <span>{ids[id].length}</span>
            </button>
          ))}
        </div>
        {shown.length ? (
          <ul className="pa-project-list">
            {shown.map((row) => (
              <li key={row.id}>
                <div className="pa-project-name">
                  <a href={row.links.admin} data-pa-return={row.id}>
                    {row.name}
                    <span className="pa-project-arrow" aria-hidden="true">
                      <TransportIcon kind="next" />
                    </span>
                  </a>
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
                            <a
                              href={metric.link}
                              data-pa-return={row.id + "-" + metric.key}
                            >
                              <b>
                                {metric.quality === "bounded" ? "≥ " : ""}
                                {valueText(metric.value, metric.unit)}
                              </b>{" "}
                              {metric.label}
                            </a>
                            {dailyCoverage(metric) !== "exact" && (
                              <span className="pa-metric-quality">
                                {" "}
                                · {qualityLabels[dailyCoverage(metric)]}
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
                    <a
                      className="pa-muted"
                      data-pa-return={row.id + "-check"}
                      href={row.links.admin + "#pa-checks"}
                    >
                      {row.checks.label}
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status">
            {search
              ? "No projects match these filters."
              : filter === "issues"
                ? "No current failed checks."
                : "No projects in this group."}{" "}
            <button
              type="button"
              onClick={() => change({ search: "", filter: "all" })}
            >
              Show all projects
            </button>
          </p>
        )}
      </section>
      <details className="pa-panel">
        <summary>Cloudflare costs and shared allowances</summary>
        <CloudflareRecipe privateView />
      </details>
    </>
  );
}

function TransportIcon({ kind }: { kind: "prev" | "next" | "play" | "pause" }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={
          {
            prev: "m14 6-6 6 6 6",
            next: "m10 6 6 6-6 6",
            play: "m9 5 11 7-11 7z",
            pause: "M9 5v14m6-14v14",
          }[kind]
        }
      />
    </svg>
  );
}

function Trend({
  report,
  initialDay,
  initialMetric,
  onReading,
}: {
  report: ProjectAnalytics;
  initialDay: string | null;
  initialMetric: string | null;
  onReading: (value: { metric: string; day: string }) => void;
}) {
  const [key, setKey] = useState(initialMetric);
  const last = report.period.days - 1;
  const [day, setDay] = useState(() => {
    if (!initialDay || !/^\d{4}-\d{2}-\d{2}$/.test(initialDay)) return last;
    const time = Date.parse(initialDay);
    if (
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== initialDay
    )
      return last;
    const offset = (time - Date.parse(report.period.from)) / dayMs;
    return offset >= 0 && offset <= last ? offset : last;
  });
  const [playing, setPlaying] = useState(false);
  const metric =
    report.usage.metrics.find((item) => item.key === key) ??
    report.usage.metrics.find(({ value }) => value !== null) ??
    report.usage.metrics[0];
  const checksOnDay = report.monitoring.history?.days[day];
  const activeDay = metric?.days[day];
  const priorDay = metric?.comparison?.days[day];
  const coverage =
    metric &&
    dailyCoverage({
      ...metric,
      daily: metric.days.map((point) => point.value),
      partial: metric.days.flatMap((point, i) => (point.partial ? [i] : [])),
      capped: metric.days.flatMap((point, i) => (point.capped ? [i] : [])),
    });
  useEffect(() => {
    if (metric && activeDay)
      onReading({ metric: metric.key, day: activeDay.date });
  }, [metric, activeDay, onReading]);
  const height = 142;
  const width = metric ? Math.max(metric.days.length * 22, 176) : 176;
  const step = metric ? width / metric.days.length : width;
  const prior = metric?.comparison;
  const max = Math.max(
    1,
    ...(metric?.days ?? []).map((point) => point.value ?? 0),
    ...(prior?.days ?? []).map((point) => point.value ?? 0),
  );

  useEffect(() => {
    if (!playing || day >= last) return;
    const timer = window.setTimeout(
      () => {
        setDay(day + 1);
        if (day + 1 === last) setPlaying(false);
      },
      report.period.days === 7 ? 630 : 280,
    );
    return () => window.clearTimeout(timer);
  }, [day, last, playing, report.period.days]);

  function moveTo(index: number) {
    setPlaying(false);
    setDay(Math.min(Math.max(index, 0), last));
  }

  function pickOnPlot(event: PointerEvent<SVGSVGElement>) {
    const plot = event.currentTarget;
    if (event.type === "pointerdown") {
      if (!event.isPrimary || event.button !== 0) return;
      plot.setPointerCapture(event.pointerId);
    } else if (!plot.hasPointerCapture(event.pointerId)) return;
    const rect = plot.getBoundingClientRect();
    if (rect.width > 0)
      moveTo(
        Math.floor(((event.clientX - rect.left) / rect.width) * (last + 1)),
      );
  }

  function togglePlayback() {
    if (playing) setPlaying(false);
    else {
      if (day === last) setDay(0);
      setPlaying(true);
    }
  }

  return (
    <section className="pa-panel" aria-labelledby="pa-usage">
      <div className="pa-section-head">
        <h2 id="pa-usage" tabIndex={-1}>
          Recorded usage
        </h2>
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
      {initialMetric &&
        !report.usage.metrics.some((m) => m.key === initialMetric) && (
          <p className="pa-error" role="status">
            The requested measure is unavailable for this period.
            {metric ? " Showing " + metric.label + " instead." : ""}
          </p>
        )}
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
                {metric.label} · {qualityLabels[coverage ?? "unavailable"]} ·{" "}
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
                  Comparison needs matching measures and two exact, complete
                  periods.
                </span>
              )}
            </div>
          </div>
          <div className="pa-instrument">
            <header className="pa-instrument-head">
              <div
                className="pa-transport"
                role="group"
                aria-label="Timeline playback"
              >
                <button
                  type="button"
                  aria-label="Previous day"
                  disabled={day === 0}
                  onClick={() => moveTo(day - 1)}
                >
                  <TransportIcon kind="prev" />
                </button>
                <button
                  type="button"
                  className="pa-play"
                  onClick={togglePlayback}
                >
                  <TransportIcon kind={playing ? "pause" : "play"} />
                  {playing ? "Pause" : "Play timeline"}
                </button>
                <button
                  type="button"
                  aria-label="Next day"
                  disabled={day === last}
                  onClick={() => moveTo(day + 1)}
                >
                  <TransportIcon kind="next" />
                </button>
              </div>
              <p>Tap or drag the chart to pick a day.</p>
            </header>
            <div className="pa-instrument-body">
              <div className="pa-chart">
                <div className="pa-scale" aria-hidden="true">
                  <span>{valueText(max, metric.unit)}</span>
                  <span>{valueText(0, metric.unit)}</span>
                </div>
                <div className="pa-plot">
                  <svg
                    id="pa-plot"
                    aria-hidden="true"
                    viewBox={`0 0 ${width} ${height + 14}`}
                    preserveAspectRatio="none"
                    onPointerDown={pickOnPlot}
                    onPointerMove={pickOnPlot}
                  >
                    <path
                      className="pa-gridline"
                      d={`M0 14H${width} M0 ${(height + 14) / 2}H${width} M0 ${height}H${width}`}
                    />
                    <rect
                      className="pa-selected"
                      x={day * step}
                      y="0"
                      width={step}
                      height={height + 14}
                    />
                    {metric.days.map((point, index) => {
                      const x = index * step;
                      const previous = prior?.days[index].value;
                      const bar =
                        point.value === null
                          ? 0
                          : Math.max(1.4, (point.value / max) * (height - 14));
                      const baseline =
                        previous === undefined || previous === null
                          ? 0
                          : Math.max(1.4, (previous / max) * (height - 14));
                      return (
                        <g
                          key={point.date}
                          className="pa-plot-day"
                          data-active={index === day}
                        >
                          <path
                            className="pa-day-rule"
                            d={`M${x} 14V${height}`}
                          />
                          {baseline > 0 && (
                            <rect
                              className="pa-previous-bar"
                              x={x + step * 0.16}
                              y={height - baseline}
                              width={step * 0.25}
                              height={baseline}
                            />
                          )}
                          {point.value === null ? (
                            <path
                              className="pa-gap"
                              d={`M${x + step * 0.34} ${height - 2}l${step * 0.32} -8m${-step * 0.32} 0l${step * 0.32} 8`}
                            />
                          ) : (
                            <rect
                              className={
                                point.partial || point.capped
                                  ? "pa-limited-bar"
                                  : "pa-current-bar"
                              }
                              x={x + step * (prior ? 0.49 : 0.24)}
                              y={height - bar}
                              width={step * (prior ? 0.31 : 0.52)}
                              height={bar}
                            />
                          )}
                        </g>
                      );
                    })}
                    <path
                      className="pa-cursor"
                      d={`M${(day + 0.5) * step} 0V${height + 12}`}
                    />
                  </svg>
                  <div className="pa-chart-axis">
                    <span>{report.period.from}</span>
                    <span>{report.period.to}</span>
                  </div>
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
                  {metric.days.some(({ value }) => value === null) && (
                    <span>× Missing day</span>
                  )}
                </div>
              </div>
              <output
                className="pa-day-reading"
                aria-live={playing ? "off" : "polite"}
              >
                <time dateTime={activeDay.date}>
                  {fullDate.format(new Date(activeDay.date))} UTC
                </time>
                <strong>
                  {activeDay.capped ? "≥ " : ""}
                  {valueText(activeDay.value, metric.unit)}
                </strong>
                <span>
                  {metric.label}
                  {activeDay.partial ? " · Partial day" : ""}
                </span>
                {priorDay && (
                  <span>
                    {fullDate.format(new Date(priorDay.date))} ·{" "}
                    {valueText(priorDay.value, metric.unit)} in the prior period
                  </span>
                )}
                {checksOnDay && (
                  <span className="pa-day-checks">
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
            <footer className="pa-day">
              <label>
                Inspect UTC day
                <input
                  type="range"
                  min={0}
                  max={last}
                  value={day}
                  aria-valuetext={fullDate.format(new Date(activeDay.date))}
                  onChange={(event) => moveTo(Number(event.target.value))}
                />
              </label>
              <a
                href={`${adminLink(report.period, report.project.id)}&${new URLSearchParams({ day: activeDay.date, metric: metric.key })}#pa-usage`}
              >
                Link to this reading
              </a>
            </footer>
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
            <a href={report.links.publicReport}>Public activity page</a>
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

const shortTime = new Intl.DateTimeFormat("en-AU", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

function SampleStrip({
  recent,
}: {
  recent: ProjectAnalytics["monitoring"]["recent"];
}) {
  const [selected, setSelected] = useState<number>();
  const sample = recent.find(({ slot }) => slot === selected) ?? recent[0];
  if (!sample) return null;
  return (
    <div className="pa-sample-strip">
      <h3>
        Recent samples <span>UTC</span>
      </h3>
      <div className="pa-sample-keys" role="group" aria-label="Recent samples">
        {[...recent].reverse().map((item) => (
          <button
            key={item.slot}
            type="button"
            data-probe={item.state}
            aria-pressed={sample.slot === item.slot}
            aria-label={`${utcTime.format(item.observedAt)} UTC · ${probeStateLabels[item.state]}`}
            onClick={() => setSelected(item.slot)}
          >
            <span className="pa-sample-light" aria-hidden="true" />
            {shortTime.format(item.observedAt)}
          </button>
        ))}
      </div>
      <output aria-live="polite">
        {utcTime.format(sample.observedAt)} UTC ·{" "}
        {probeStateLabels[sample.state]}
        {sample.status !== null && ` · HTTP ${sample.status}`} ·{" "}
        {sample.elapsedMs} ms
        {sample.revision && (
          <>
            {" "}
            · <code>{sample.revision}</code>
          </>
        )}
      </output>
    </div>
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
        <h2 id="pa-checks" tabIndex={-1}>
          Endpoint checks now
        </h2>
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
          {recent.length > 0 && <SampleStrip recent={recent} />}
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
  // The in-memory view survives navigation between these reports. Never put
  // a private search in a URL, storage, analytics request or downloaded file.
  const [view, setView] = useState<View>(() => {
    const params = new URLSearchParams(search);
    const filter = params.get("group");
    const series = params.get("feature") ?? "";
    return {
      filter:
        filter === "issues" || filter === "pending" || filter === "gaps"
          ? filter
          : "all",
      series: /^[a-z0-9-]{1,48}\/[a-z0-9_-]{1,100}$/.test(series) ? series : "",
      search: "",
      focus: "",
    };
  });
  return (
    <AnalyticsReport
      key={search}
      search={search}
      view={view}
      change={(patch) => setView((previous) => ({ ...previous, ...patch }))}
    />
  );
}

function AnalyticsReport({
  search,
  view,
  change,
}: { search: string } & Investigation) {
  const router = useRouter();
  const [reading, setReading] = useState<{ metric: string; day: string }>();
  function navigate(event: MouseEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a");
    if (
      !link ||
      link.origin !== location.origin ||
      link.pathname !== analyticsPath ||
      link.target
    )
      return;
    event.preventDefault();
    if (link.dataset.paReturn) change({ focus: link.dataset.paReturn });
    router.history.push(link.pathname + link.search + link.hash);
  }
  const [selection] = useState(() => {
    const params = new URLSearchParams(search);
    const project = params.get("project");
    const from = params.get("from");
    const to = params.get("to");
    const days = params.get("days") === "30" ? 30 : 7;
    const invalid =
      ["project", "days", "from", "to"].some(
        (key) => params.getAll(key).length > 1,
      ) ||
      (params.has("days") &&
        (!["7", "30"].includes(params.get("days")!) ||
          params.has("from") ||
          params.has("to"))) ||
      ((params.has("from") || params.has("to")) && (!from || !to)) ||
      (params.has("project") && !project);
    return {
      project,
      invalid,
      input: from && to ? { from, to } : { days },
      day: params.get("day"),
      metric: params.get("metric"),
    };
  });
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState("");
  const [openedSearch, openSearch] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(true);
  const [linkStatus, setLinkStatus] = useState("");
  useEffect(() => {
    if (selection.invalid) {
      setBusy(false);
      setError("Choose a project and one complete 7 or 30 day period.");
      return;
    }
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
      .then((response) => {
        if (!controller.signal.aborted && [401, 403].includes(response.status))
          setReport(undefined);
        return parseApiResponse<Report>(
          response,
          "Analytics could not be loaded.",
        );
      })
      .then((result) => {
        if (controller.signal.aborted) return;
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

  useEffect(() => {
    if (!report || !("project" in report) || attempt > 0) return;
    const anchor =
      location.hash === "#pa-checks"
        ? "pa-checks"
        : location.hash === "#pa-usage"
          ? "pa-usage"
          : "";
    const node = document.getElementById(anchor || "pa-heading");
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: "start" });
  }, [report, attempt]);

  const carryMetric = (href: string) =>
    reading ? href + "&metric=" + encodeURIComponent(reading.metric) : href;
  function chooseDate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!report) return;
    const end = String(new FormData(event.currentTarget).get("end") ?? "");
    const endMs = Date.parse(end);
    if (!Number.isFinite(endMs)) return;
    const from = new Date(endMs - (report.period.days - 1) * dayMs)
      .toISOString()
      .slice(0, 10);
    router.history.push(
      carryMetric(
        adminLink(
          { from, to: end, days: report.period.days },
          selection.project ?? undefined,
        ),
      ),
    );
  }

  const detail = report && "project" in report ? report : undefined;
  const rangeLink = (days: 7 | 30) =>
    carryMetric(
      `${analyticsPath}?${new URLSearchParams({
        days: String(days),
        ...(selection.project && { project: selection.project }),
      })}`,
    );
  const featured =
    report && "projects" in report
      ? featuredSeries(report, view.series).selected?.id
      : undefined;
  const dated = report
    ? carryMetric(adminLink(report.period, detail?.project.id)) +
      (reading ? "&day=" + reading.day : "") +
      (detail
        ? ""
        : "&" +
          new URLSearchParams({
            group: view.filter,
            ...(featured && { feature: featured }),
          }))
    : "";
  return (
    <div className="project-analytics" onClick={navigate}>
      <header className="pa-header">
        {detail && (
          <a className="pa-back" href={adminLink(detail.period)}>
            All project analytics
          </a>
        )}
        <div className="pa-section-head">
          <h1 id="pa-heading" tabIndex={-1}>
            {detail?.project.name ?? "Project analytics"}
          </h1>
        </div>
      </header>
      <div className="pa-controls" aria-label="Report controls">
        <nav
          aria-label="Latest completed reporting periods"
          className="pa-range"
        >
          <a href={rangeLink(7)} aria-label="Latest 7 days">
            7 days
          </a>
          <a href={rangeLink(30)} aria-label="Latest 30 days">
            30 days
          </a>
        </nav>
        {report && (
          <>
            <details className="pa-dates">
              <summary>Change dates</summary>
              <div>
                <form onSubmit={chooseDate}>
                  <label>
                    Period ends (UTC)
                    <input
                      name="end"
                      type="date"
                      required
                      defaultValue={report.period.to}
                      max={new Date(
                        Date.parse(new Date().toISOString().slice(0, 10)) -
                          dayMs,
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
                  href={carryMetric(
                    adminLink(
                      previousPeriod(report.period),
                      selection.project ?? undefined,
                    ),
                  )}
                >
                  Previous period
                </a>
              </div>
            </details>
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
      {!selection.project && report && !error && (
        <details className="sw-root" onToggle={e => {if(e.currentTarget.open)openSearch(true)}}>
          <summary>Search visibility · Check my site</summary>
          {openedSearch && <Suspense fallback={<p role="status">Opening public page checks…</p>}><SearchWorkbench /></Suspense>}
        </details>
      )}
      {error && (
        <p className="pa-error" role="alert">
          {error}{" "}
          {report ? (
            "The last completed report is still shown."
          ) : (
            <a href={analyticsPath}>Open latest overview</a>
          )}
        </p>
      )}
      {busy && (
        <p role="status" data-skeleton={!report ? "report" : undefined}>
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
                initialDay={selection.day}
                initialMetric={selection.metric}
                onReading={setReading}
              />
              <Checks report={detail} />
            </>
          ) : (
            "projects" in report && (
              <Overview report={report} view={view} change={change} />
            )
          )}
          <footer className="pa-footer">
            <a href={workspaceOutcomesPath}>Workspace outcomes</a>
            <Explain>
              <p>
                Usage measures activity a project’s provider recorded during the
                selected dates. A site check tells you whether its address
                responded at the time of the check. The two can change
                independently.
              </p>
              <p>
                The featured chart follows catalogue order. A dash marks a
                recorded zero. A cross marks a missing day. Open a chart to see
                its daily values and source.
              </p>
            </Explain>
            <p className="pa-muted">
              Read{" "}
              {new Intl.DateTimeFormat("en-AU", {
                dateStyle: "medium",
                timeStyle: "long",
                timeZone: "Australia/Melbourne",
              }).format(new Date(report.generatedAt))}{" "}
              in Melbourne · <code>{report.revision.slice(0, 10)}</code>
            </p>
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
                  const url = new URL(dated, location.origin);
                  if (!navigator.clipboard?.writeText) {
                    setLinkStatus("Clipboard unavailable. Use the dated link.");
                    return;
                  }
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
              <a href={dated}>Dated report</a>
              {detail?.links.repository && (
                <a href={detail.links.repository}>Repository</a>
              )}
              {!detail && (
                <a href="/activity/portfolio">Public portfolio reports</a>
              )}
            </div>
            {!detail && (
              <p className="pa-muted">
                The dated link keeps the featured measure and project group.
                Search text stays on this page.
              </p>
            )}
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

export const pages: PluginAdminExports["pages"] = withFinder({
  "/projects": AnalyticsPage,
});
