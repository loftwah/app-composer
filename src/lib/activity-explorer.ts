import type { D1Database } from "@cloudflare/workers-types";
import { portfolioSummary } from "../../lib/usage/portfolio.mjs";
import { appLabels, type PublicHistory } from "./activity-view.ts";
import { portfolioProjects } from "./portfolio-projects.ts";
import {
  boundedPortfolioJson,
  comparePortfolioMetric,
  liferaftDownloads,
  parseProjectReport,
  previousPeriod,
  readProjectReport,
  reportAddress,
  sourceAddress,
  type Period,
  type PortfolioMetric,
  type ProjectReport,
} from "./portfolio-report.ts";

export type Track = {
  id: string;
  project: string;
  name: string;
  key: string;
  label: string;
  definition: string;
  quality: PortfolioMetric["quality"];
  unit: PortfolioMetric["unit"];
  total: number | null;
  values: (number | null)[];
  caps: number[];
  partial: number[];
  previous: number | null;
  prior: (number | null)[];
  href: string;
};

export function trackFor(
  project: string,
  name: string,
  metric: PortfolioMetric,
  current: ProjectReport,
  before: ProjectReport | null,
  period: Period,
): Track {
  const old = before?.metrics.find((m) => m.key === metric.key);
  const previous = comparePortfolioMetric(
    metric,
    old,
    previousPeriod(period),
    current.comparableFrom,
    before?.comparableFrom ?? null,
  );
  return {
    id: project + "." + metric.key,
    project,
    name,
    key: metric.key,
    label: metric.label,
    definition: metric.definition,
    quality: metric.quality,
    unit: metric.unit,
    total: metric.value,
    values: metric.days.map((d) => d.value),
    caps: metric.days.flatMap((d, i) => (d.capped ? [i] : [])),
    partial: metric.days.flatMap((d, i) => (d.partial ? [i] : [])),
    previous,
    prior: previous === null ? [] : old!.days.map((d) => d.value),
    href: reportAddress(project, period, metric.key),
  };
}

const fmPaths = {
  Tracks: "rollup/top-tracks?limit=20",
  Albums: "rollup/albums?limit=50",
  Countries: "rollup/plays-by-country?distribution=complete",
  Hours: "active-hours?env=production",
  Sessions: "listener-mix?env=production",
};
type Breakdown = keyof typeof fmPaths;
const valid = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const clean = (value: unknown) =>
  typeof value === "string" && /^[\w .()'&+-]{1,150}$/.test(value) ? value : "";
export function parseMusic(key: Breakdown, raw: unknown, days: number) {
  if (!raw || typeof raw !== "object") return [];
  const data = raw as Record<string, unknown>;
  if (data.ok !== true || data.days !== days) return [];
  if (key === "Sessions") {
    const mix = data.mix as Record<string, unknown> | undefined;
    if (mix?.env !== "production") return [];
    return Object.entries({
      sessionsSeen: "Sessions seen",
      explorerOnlySessions: "Explorer only",
      listenerSessions: "Listening",
      engagedListenerSessions: "Engaged listening",
    }).flatMap(([field, label]) =>
      valid(mix[field])
        ? [
            {
              label,
              detail: "",
              value: mix[field],
              other: null as number | null,
            },
          ]
        : [],
    );
  }
  if (!Array.isArray(data.rows) || data.rows.length > 300) return [];
  return data.rows.flatMap((row: Record<string, unknown>) => {
    if (!row || typeof row !== "object") return [];
    const album = clean(row.mediaAlbumSlug);
    const label =
      key === "Countries"
        ? clean(row.country)
        : key === "Hours"
          ? row.env === "production" && valid(row.hour) && row.hour < 24
            ? String(row.hour).padStart(2, "0") + ":00"
            : ""
          : key === "Albums"
            ? album
            : clean(row.trackFile).replace(/\.mp3$/i, "");
    const value = key === "Hours" ? row.listenerSessions : row.starts;
    const other =
      key === "Hours"
        ? row.engagedSessions
        : key === "Albums"
          ? row.ends
          : row.likes;
    return label && valid(value)
      ? [
          {
            label,
            detail: key === "Tracks" ? album : "",
            value,
            other: valid(other) ? other : null,
          },
        ]
      : [];
  });
}

async function musicReports(days: number) {
  return Promise.all(
    (Object.keys(fmPaths) as Breakdown[]).map(async (key) => {
      const url =
        "https://fm.loftwah.com/api/analytics/" +
        fmPaths[key] +
        "&days=" +
        days;
      try {
        const raw = await boundedPortfolioJson(
          await fetch(url, {
            redirect: "manual",
            signal: AbortSignal.timeout(3000),
          }),
        );
        return { key, url, rows: parseMusic(key, raw, days) };
      } catch {
        return { key, url, rows: [] };
      }
    }),
  );
}

async function collectExplorer(
  period: Period,
  db: D1Database,
  revision: string,
  token?: string,
) {
  const prior = previousPeriod(period);
  const snapshot = portfolioSummary(db, period, new Date(), revision, "all")
    .then((raw) => raw as unknown as PublicHistory)
    .catch(() => null);
  const feeds = portfolioProjects.filter(
    (p) => p.endpoint && p.id !== "app-composer",
  );
  const results = new Map<string, (ProjectReport | null)[]>();
  const requests = feeds.flatMap((p) =>
    [period, prior].map((range, i) => async () => {
      const report = await readProjectReport(p, range, db, revision);
      const pair = results.get(p.id) ?? [null, null];
      pair[i] = report;
      results.set(p.id, pair);
    }),
  );
  const reports = Promise.all(
    Array.from({ length: 5 }, async () => {
      let next;
      while ((next = requests.shift())) await next();
    }),
  );
  const [composer, music, downloads] = await Promise.all([
    snapshot,
    musicReports(period.days),
    liferaftDownloads(token),
    reports,
  ]);
  const tracks: Track[] = [];
  const sources = portfolioProjects.map((project) => {
    const [current, before] =
      project.id === "app-composer"
        ? [parseProjectReport(composer, project, period), null]
        : (results.get(project.id) ?? [null, null]);
    if (current)
      for (const m of current.metrics)
        tracks.push(
          trackFor(project.id, project.name, m, current, before, period),
        );
    return {
      id: project.id,
      name: project.name,
      category: project.category,
      source: sourceAddress(project, period)?.href,
      href: reportAddress(project.id, period),
      status: current
        ? current.metrics.some((m) => m.value !== null)
          ? "Reporting"
          : "No observations"
        : project.endpoint
          ? "Feed unavailable"
          : project.id === "liferaft"
            ? "Release totals"
            : project.lifecycle === "retired"
              ? "Retired"
              : project.lifecycle === "paused"
                ? "Paused"
                : "No public feed",
      gallery: current?.gallery,
      notes: current?.limitations ?? [],
      revision: current?.revision,
    };
  });
  const opens = tracks.find((t) => t.id === "app-composer.app_opens");
  if (opens)
    for (const app of composer?.apps ?? []) {
      if (!app.connected || !appLabels[app.app]) continue;
      const days = new Map(app.signals.app_open.map((d) => [d.date, d]));
      const points = opens.values.map((_, i) =>
        days.get(
          new Date(Date.parse(period.from) + 86400000 * i)
            .toISOString()
            .slice(0, 10),
        ),
      );
      tracks.push({
        ...opens,
        id: app.app + ".app_opens",
        project: app.app,
        name: appLabels[app.app],
        total: points.some(Boolean) ? app.opens : null,
        values: points.map((p) => p?.value ?? null),
        caps: points.flatMap((p, i) => (p?.capped ? [i] : [])),
        href: sourceAddress(
          portfolioProjects.find((p) => p.id === "app-composer")!,
          period,
        )!.href,
      });
    }
  return {
    period,
    tracks,
    sources,
    music,
    downloads: downloads ?? [],
    generated: new Date().toISOString(),
  };
}
export type ExplorerData = Awaited<ReturnType<typeof collectExplorer>>;

export async function explore(
  period: Period,
  db: D1Database,
  revision: string,
  token?: string,
): Promise<ExplorerData> {
  const key = new Request(
    `https://composer.loftwah.com/activity/snapshots/${revision}/${period.from}/${period.to}`,
  );
  const cache = await caches.open("public-explorer-v1").catch(() => undefined);
  const saved = await cache?.match(key).catch(() => undefined);
  const snapshot = await saved?.json().catch(() => null);
  if (snapshot) return snapshot as ExplorerData;

  const data = await collectExplorer(period, db, revision, token);
  if (cache && !data.sources.some((source) => source.status === "Feed unavailable")) {
    await cache.put(key, Response.json(data, {
      headers: { "Cache-Control": "public, max-age=60" },
    })).catch(() => {});
  }
  return data;
}
