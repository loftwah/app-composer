import type { D1Database } from "@cloudflare/workers-types";
import { portfolioSummary } from "../../lib/usage/portfolio.mjs";
import { appSignals, type PublicHistory } from "./activity-view.ts";
import { reportMetricView } from "./public-report.ts";
import {
  portfolioProjects,
  type PortfolioProject,
} from "./portfolio-projects.ts";
import {
  comparePortfolioMetric,
  parsePortfolioPeriod,
  parseProjectReport,
  previousPeriod,
  readProjectReport,
  reportAddress,
  sourceAddress,
  type Period,
  type ProjectReport,
} from "./portfolio-report.ts";
import {
  analyticsPath,
  analyticsProjectInput,
  analyticsWindowInput,
  dailyCoverage,
} from "./project-analytics-contract.ts";
import {
  checkDay,
  checkState,
  probeInterval,
  projectCheckHistory,
  projectMonitors,
  recentProjectChecks,
  type Probe,
} from "./project-monitors.ts";

const dayMs = 86_400_000;
type Runtime = { DB?: D1Database };
type Monitor = (typeof projectMonitors)[number];
const composerEndpoint = "https://composer.loftwah.com/api/portfolio-analytics";
type Project = PortfolioProject & { monitor?: Monitor; composerApp?: string };
const additionalProjects: Array<
  Omit<Project, "measures"> & { composerApp: string }
> = [
  {
    id: "guestbook",
    name: "Guestbook",
    category: "Publishing",
    github: "loftwah/app-composer-guestbook",
    tone: "amber",
    composerApp: "guestbook",
  },
  {
    id: "linkarooie",
    name: "Linkarooie",
    category: "Publishing",
    github: "loftwah/app-composer-showcase",
    tone: "amber",
    composerApp: "showcase",
  },
  {
    id: "linkcheck",
    name: "Link Check",
    category: "Utilities",
    github: "loftwah/app-composer-linkcheck",
    tone: "amber",
    composerApp: "linkcheck",
  },
  {
    id: "hello",
    name: "Hello World",
    category: "Building",
    github: "loftwah/app-composer-hello",
    tone: "amber",
    composerApp: "hello",
  },
];
const projects: Project[] = [
  ...portfolioProjects,
  ...additionalProjects.map((project) => ({
    ...project,
    endpoint: composerEndpoint,
    measures: appSignals[project.composerApp],
  })),
]
  .filter(
    (project) =>
      project.lifecycle !== "paused" && project.lifecycle !== "retired",
  )
  .map((project) => ({
    ...project,
    monitor: projectMonitors.find(({ project: id }) => id === project.id),
  }));

function asPeriod(
  input: { days?: number; from?: string; to?: string },
  now: number,
) {
  const query = new URLSearchParams();
  if (input.days !== undefined) query.set("days", String(input.days));
  if (input.from !== undefined) query.set("from", input.from);
  if (input.to !== undefined) query.set("to", input.to);
  return parsePortfolioPeriod(query, now);
}

export function analyticsWindow(input: unknown, now = Date.now()) {
  const parsed = analyticsWindowInput.safeParse(input);
  return parsed.success ? asPeriod(parsed.data, now) : null;
}

export function analyticsSelection(input: unknown, now = Date.now()) {
  const parsed = analyticsProjectInput.safeParse(input);
  if (!parsed.success) return null;
  const { project: id, ...window } = parsed.data;
  const project = projects.find(({ id: key }) => key === id);
  const period = asPeriod(window, now);
  return project && period ? { project, period } : null;
}

function projectLinks(project: Project, period: Period) {
  return {
    admin: reportAddress(project.id, period, undefined, analyticsPath),
    publicReport: project.composerApp
      ? `/activity/${project.composerApp}?days=${period.days}`
      : project.endpoint
        ? reportAddress(project.id, period)
        : null,
    source: sourceAddress(project, period)?.href ?? null,
    repository: project.github ? `https://github.com/${project.github}` : null,
  };
}

function usageState(
  project: Project,
  report: ProjectReport | null,
): "unconfigured" | "unavailable" | "no-observations" | "reported" {
  if (!project.endpoint) return "unconfigured";
  if (!report || report.metrics.length === 0) return "unavailable";
  if (report.metrics.every(({ value }) => value === null))
    return "no-observations";
  return "reported";
}

function monitorSummary(
  project: Project,
  readings: Probe[] | undefined,
  now: number,
) {
  const monitor = project.monitor;
  if (!monitor) return null;
  return {
    label: monitor.label,
    url: monitor.url,
    kind:
      monitor.shape === "page"
        ? ("page" as const)
        : monitor.shape === "woodhouse"
          ? ("build" as const)
          : ("health" as const),
    state: readings ? checkState(readings, now) : ("unavailable" as const),
    latest: readings?.[0] ?? null,
  };
}

type ComposerSnapshot = Awaited<ReturnType<typeof portfolioSummary>>;
async function readComposerSnapshot(
  period: Period,
  runtime: Runtime,
  revision: string,
  now: number,
) {
  if (!runtime.DB) return null;
  return portfolioSummary(
    runtime.DB,
    period,
    new Date(now),
    revision,
    "all",
  ).catch(() => null);
}

function miniAppReport(
  project: Project,
  period: Period,
  snapshot: ComposerSnapshot | null,
) {
  const app = project.composerApp;
  if (
    !snapshot ||
    !app ||
    !snapshot.apps.find((entry) => entry.app === app)?.connected
  )
    return null;
  const metrics = (appSignals[app] ?? []).map((key) => {
    const view = reportMetricView(snapshot as PublicHistory, app, key);
    const daily = view.daily.filter(({ value }) => value !== null);
    return {
      ...view,
      key,
      daily,
      unit: "count",
      value: daily.length ? view.value : null,
      quality: !daily.length
        ? "unavailable"
        : daily.length < period.days
          ? "partial"
          : view.quality,
    };
  });
  const parsed = parseProjectReport(
    { ...snapshot, project: project.id, metrics },
    project,
    period,
  );
  return (
    parsed && {
      ...parsed,
      limitations: [
        "Recorded across this app’s connected standalone and composed routes.",
        ...parsed.limitations,
      ],
    }
  );
}

async function readLatest(runtime: Runtime, now: number) {
  if (runtime.DB) return recentProjectChecks(runtime.DB, now).catch(() => null);
  return null;
}

export async function readAnalyticsOverview(
  period: Period,
  runtime: Runtime,
  revision: string,
  now = Date.now(),
) {
  const latestRead = readLatest(runtime, now);
  const reports = new Map<string, ProjectReport | null>();
  const composerRead = readComposerSnapshot(period, runtime, revision, now);
  const configured = projects.filter(
    ({ id, endpoint, composerApp }) =>
      endpoint && !composerApp && (id !== "app-composer" || !runtime.DB),
  );
  for (let index = 0; index < configured.length; index += 4) {
    await Promise.all(
      configured.slice(index, index + 4).map(async (project) => {
        reports.set(
          project.id,
          await readProjectReport(project, period, runtime.DB, revision),
        );
      }),
    );
  }
  const [latest, composer] = await Promise.all([latestRead, composerRead]);
  const rows = projects.map((project) => {
    const report = project.composerApp
      ? miniAppReport(project, period, composer)
      : project.id === "app-composer" && composer
        ? parseProjectReport(composer, project, period)
        : (reports.get(project.id) ?? null);
    const metrics = report?.metrics ?? [];
    return {
      id: project.id,
      name: project.name,
      category: project.category,
      usage: usageState(project, report),
      producerRevision: report?.revision ?? null,
      metrics: metrics.map(({ key, label, value, unit, quality, days }) => ({
        key,
        label,
        value,
        unit,
        quality,
        readDays: days.filter(({ value }) => value !== null).length,
        // Index zero is period.from. Reuse the validated readings we already
        // fetched. Do not request the prior period for each project.
        daily: days.map(({ value }) => value),
        capped: days.flatMap((point, index) => (point.capped ? [index] : [])),
        partial: days.flatMap((point, index) => (point.partial ? [index] : [])),
        link: reportAddress(project.id, period, key, analyticsPath),
      })),
      missingMeasures: project.measures.filter(
        (key) => !metrics.some((metric) => metric.key === key),
      ),
      checks: monitorSummary(project, latest?.get(project.id), now),
      links: projectLinks(project, period),
    };
  });
  const filters = {
    issues: rows.filter(
      ({ checks }) =>
        checks && ["failing", "failed-once"].includes(checks.state),
    ),
    pending: rows.filter(
      ({ checks }) =>
        checks && ["waiting", "stale", "unavailable"].includes(checks.state),
    ),
    gaps: rows.filter(
      (row) =>
        row.usage !== "reported" ||
        row.missingMeasures.length > 0 ||
        row.metrics.some((metric) => dailyCoverage(metric) !== "exact"),
    ),
  };
  return {
    schema: "composer.analytics-overview/1" as const,
    period,
    timezone: "UTC" as const,
    generatedAt: new Date(now).toISOString(),
    revision,
    projects: rows,
    findings: {
      latestFailed: filters.issues.map(({ id }) => id),
      missingOrOverdue: filters.pending.map(({ id }) => id),
      usageLimits: filters.gaps.map(({ id }) => id),
    },
  };
}

export async function readAnalyticsUsage(
  { project, period }: NonNullable<ReturnType<typeof analyticsSelection>>,
  runtime: Runtime,
  revision: string,
  now = Date.now(),
) {
  const prior = previousPeriod(period);
  const read = async (window: Period) =>
    project.composerApp
      ? miniAppReport(
          project,
          window,
          await readComposerSnapshot(window, runtime, revision, now),
        )
      : readProjectReport(project, window, runtime.DB, revision);
  // Composer’s app counters are bounded and have no comparable baseline.
  const [report, comparison] = await Promise.all([
    read(period),
    project.composerApp ? null : read(prior),
  ]);
  const metrics = report?.metrics ?? [];
  return {
    schema: "composer.project-usage/1" as const,
    project: { id: project.id, name: project.name },
    period,
    previous: prior,
    timezone: "UTC" as const,
    generatedAt: new Date(now).toISOString(),
    status: usageState(project, report),
    metrics: metrics.map((metric) => {
      const priorMetric = comparison?.metrics.find(
        ({ key }) => key === metric.key,
      );
      const baseline = comparePortfolioMetric(
        metric,
        priorMetric,
        prior,
        report?.comparableFrom ?? null,
        comparison?.comparableFrom ?? null,
      );
      return {
        ...metric,
        readDays: metric.days.filter(({ value }) => value !== null).length,
        comparison:
          baseline === null || metric.value === null
            ? null
            : {
                value: baseline,
                delta: metric.value - baseline,
                percent:
                  baseline === 0
                    ? null
                    : ((metric.value - baseline) / baseline) * 100,
                days: priorMetric!.days,
              },
      };
    }),
    missingMeasures: project.measures.filter(
      (key) => !metrics.some((metric) => metric.key === key),
    ),
    coverage: report?.comparableFrom ?? null,
    limitations: report?.limitations ?? [],
    source: {
      current: sourceAddress(project, period)?.href ?? null,
      previous: sourceAddress(project, prior)?.href ?? null,
      revision: report?.revision ?? null,
    },
    publicReport: projectLinks(project, period).publicReport,
  };
}

function summarizeHistory(
  period: Period,
  readings: Probe[],
  repository: string | null,
) {
  const byDay = new Map<string, Probe[]>();
  const changes: Array<{
    at: number;
    revision: string;
    previous: string;
    url: string | null;
  }> = [];
  let priorRevision: string | null = null;
  for (const sample of readings) {
    const date = new Date(sample.slot).toISOString().slice(0, 10);
    const day = byDay.get(date);
    if (day) day.push(sample);
    else byDay.set(date, [sample]);
    if (sample.revision && sample.revision !== priorRevision) {
      if (priorRevision)
        changes.push({
          at: sample.observedAt,
          revision: sample.revision,
          previous: priorRevision,
          url: repository ? `${repository}/commit/${sample.revision}` : null,
        });
      priorRevision = sample.revision;
    }
  }
  const start = Date.parse(period.from);
  const days = Array.from({ length: period.days }, (_, index) => {
    const date = new Date(start + index * dayMs).toISOString().slice(0, 10);
    return checkDay(date, byDay.get(date) ?? []);
  });
  return {
    days,
    expected: days.reduce((sum, day) => sum + day.expected, 0),
    passed: days.reduce((sum, day) => sum + day.passed, 0),
    failed: days.reduce((sum, day) => sum + day.failed, 0),
    failedSamples: readings
      .filter(({ state }) => state !== "passed")
      .slice(-24)
      .reverse(),
    revisionChanges: changes.slice(-24).reverse(),
  };
}

export async function readProjectAnalytics(
  selection: NonNullable<ReturnType<typeof analyticsSelection>>,
  runtime: Runtime,
  revision: string,
  now = Date.now(),
) {
  const { project, period } = selection;
  const db = runtime.DB;
  const [usage, latest, history] = await Promise.all([
    readAnalyticsUsage(selection, runtime, revision, now),
    db && project.monitor
      ? db
          .prepare(
            `SELECT slot, observed_at AS observedAt, state, status, elapsed_ms AS elapsedMs, revision
          FROM composer_project_checks WHERE project = ? AND slot <= ? ORDER BY slot DESC LIMIT 8`,
          )
          .bind(project.id, now)
          .all<Probe>()
          .then(({ results }) => results)
          .catch(() => null)
      : null,
    db && project.monitor
      ? projectCheckHistory(
          db,
          project.id,
          Date.parse(period.from),
          Date.parse(period.to) + dayMs,
        ).catch(() => null)
      : null,
  ]);
  const links = projectLinks(project, period);
  return {
    schema: "composer.project-analytics/1" as const,
    period,
    timezone: "UTC" as const,
    generatedAt: new Date(now).toISOString(),
    revision,
    project: { id: project.id, name: project.name, category: project.category },
    usage,
    checks: monitorSummary(project, latest ?? undefined, now),
    monitoring: {
      intervalMinutes: probeInterval / 60_000,
      recent: latest ?? [],
      history: history
        ? summarizeHistory(period, history, links.repository)
        : null,
    },
    links,
  };
}

export type AnalyticsOverview = Awaited<
  ReturnType<typeof readAnalyticsOverview>
>;
export type ProjectAnalytics = Awaited<ReturnType<typeof readProjectAnalytics>>;
