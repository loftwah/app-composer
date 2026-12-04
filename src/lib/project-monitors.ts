import type { D1Database } from "@cloudflare/workers-types";
import { boundedPortfolioJson } from "./portfolio-report.ts";
import type { probeStateLabels } from "./project-analytics-contract.ts";

export const probeInterval = 15 * 60_000;
export const probeRetentionDays = 35;
const dayMs = 86_400_000;

type HealthShape =
  "composer" | "bubbles" | "studio" | "protocol" | "ok" | "woodhouse" | "page";
type Monitor = {
  project: string;
  label: string;
  url: string;
  shape: HealthShape;
  app?: string;
};
export const projectMonitors: readonly Monitor[] = [
  {
    project: "app-composer",
    label: "Maestro liveness",
    url: "https://composer.loftwah.com/healthz",
    shape: "composer",
    app: "app-composer",
  },
  {
    project: "loftwahfm",
    label: "Public player page",
    url: "https://fm.loftwah.com/",
    shape: "page",
  },
  {
    project: "fighter",
    label: "Public game page",
    url: "https://fighter.loftwah.com/",
    shape: "page",
  },
  {
    project: "shoalshot",
    label: "Public game page",
    url: "https://shoalshot.loftwah.com/",
    shape: "page",
  },
  {
    project: "protocol-11",
    label: "Production API health",
    url: "https://protocol11.loftwah.com/api/health",
    shape: "protocol",
  },
  {
    project: "bubbles",
    label: "Bubbles Cloud API health",
    url: "https://api.bubbles.loftwah.com/healthz",
    shape: "bubbles",
  },
  {
    project: "foilbury",
    label: "Public Cabinet page",
    url: "https://foilbury.loftwah.com/",
    shape: "page",
  },
  {
    project: "max",
    label: "Simulator API health",
    url: "https://max.loftwah.com/api/health",
    shape: "ok",
  },
  {
    project: "woodhouse",
    label: "Production build manifest",
    url: "https://woodhouse.loftwah.com/build.json",
    shape: "woodhouse",
  },
  {
    project: "media-studio",
    label: "Media Studio API health",
    url: "https://media.loftwah.com/healthz",
    shape: "studio",
  },
  {
    project: "guestbook",
    label: "Standalone Guestbook liveness",
    url: "https://guestbook.loftwah.com/healthz",
    shape: "composer",
    app: "guestbook",
  },
  {
    project: "linkarooie",
    label: "Standalone Linkarooie liveness",
    url: "https://showcase.loftwah.com/healthz",
    shape: "composer",
    app: "showcase",
  },
  {
    project: "linkcheck",
    label: "Standalone Link Check liveness",
    url: "https://share.loftwah.com/healthz",
    shape: "composer",
    app: "linkcheck",
  },
  {
    project: "hello",
    label: "Standalone Hello World liveness",
    url: "https://ready.loftwah.com/healthz",
    shape: "composer",
    app: "hello",
  },
];

type ProbeState = keyof typeof probeStateLabels;
export type Probe = {
  slot: number;
  observedAt: number;
  state: ProbeState;
  status: number | null;
  elapsedMs: number;
  revision: string | null;
};
export type ProbeDay = {
  date: string;
  expected: number;
  passed: number;
  failed: number;
  p95Ms: number | null;
};

const revision = (value: unknown) =>
  typeof value === "string" && /^[a-f0-9]{7,64}$/.test(value) ? value : null;
function healthIdentity(target: Monitor, raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return { passed: false, revision: null };
  const value = raw as Record<string, unknown>;
  switch (target.shape) {
    case "composer": {
      const rev = revision(value.revision);
      return {
        passed:
          value.status === "up" &&
          value.check === "liveness" &&
          value.app === target.app &&
          rev !== null,
        revision: rev,
      };
    }
    case "bubbles":
      return {
        passed: value.ok === true && value.service === "bubbles-cloud",
        revision: revision(value.version),
      };
    case "studio":
      return {
        passed: value.ok === true && revision(value.revision) !== null,
        revision: revision(value.revision),
      };
    case "protocol":
      return {
        passed:
          value.status === "ok" &&
          value.app === "protocol-11" &&
          value.environment === "production",
        revision: null,
      };
    case "woodhouse": {
      const rev = revision(value.gitCommit);
      return {
        passed:
          value.schema === "loftwah.build-identity/1" &&
          value.name === "WOODHOUSE" &&
          value.environment === "production" &&
          rev !== null,
        revision: rev,
      };
    }
    default:
      return { passed: value.ok === true, revision: null };
  }
}

export async function probeProject(
  target: Monitor,
  slot: number,
  send = fetch,
): Promise<Probe> {
  const observedAt = Date.now();
  const start = performance.now();
  const signal = AbortSignal.timeout(3500);
  let status: number | null = null;
  const result = (
    state: ProbeState,
    observedRevision: string | null = null,
  ): Probe => ({
    slot,
    observedAt,
    state,
    status,
    elapsedMs: Math.max(0, Math.round(performance.now() - start)),
    revision: state === "passed" ? observedRevision : null,
  });
  try {
    const response = await send(target.url, {
      redirect: "manual",
      headers: { "X-Composer-Verification": "1", "Cache-Control": "no-cache" },
      signal,
    });
    status = response.status;
    if (!response.ok || target.shape === "page") {
      await response.body?.cancel();
      if (!response.ok) return result("http");
      const type = response.headers
        .get("content-type")
        ?.split(";")[0]
        .toLowerCase();
      return result(type === "text/html" ? "passed" : "contract");
    }
    let raw: unknown;
    try {
      raw = await boundedPortfolioJson(response, 8192);
    } catch (error) {
      if (error instanceof SyntaxError) return result("contract");
      throw error;
    }
    const identity = healthIdentity(target, raw);
    return result(identity.passed ? "passed" : "contract", identity.revision);
  } catch {
    return result(signal.aborted ? "timeout" : "network");
  }
}

export async function collectProjectChecks(
  db: D1Database,
  scheduledTime: number,
) {
  const slot = Math.floor(scheduledTime / probeInterval) * probeInterval;
  const checks: Array<{ target: Monitor; reading: Probe }> = [];
  // A Worker can have only a limited number of outbound connections open simultaneously.
  // Complete or cancel each response body before starting the next group.
  for (let index = 0; index < projectMonitors.length; index += 4) {
    const group = projectMonitors.slice(index, index + 4);
    checks.push(
      ...(await Promise.all(
        group.map(async (target) => ({
          target,
          reading: await probeProject(target, slot),
        })),
      )),
    );
  }
  await db.batch(
    checks.map(({ target, reading }) =>
      db
        .prepare(
          `
    INSERT INTO composer_project_checks
      (project, slot, observed_at, state, status, elapsed_ms, revision)
    VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(project, slot) DO NOTHING`,
        )
        .bind(
          target.project,
          reading.slot,
          reading.observedAt,
          reading.state,
          reading.status,
          reading.elapsedMs,
          reading.revision,
        ),
    ),
  );
}

export async function purgeProjectChecks(db: D1Database, now: number) {
  await db
    .prepare("DELETE FROM composer_project_checks WHERE slot < ?")
    .bind(now - probeRetentionDays * dayMs)
    .run();
}

const projection =
  "slot, observed_at AS observedAt, state, status, elapsed_ms AS elapsedMs, revision";

export async function recentProjectChecks(db: D1Database, now: number) {
  const results = await db.batch<Probe>(
    projectMonitors.map(({ project }) =>
      db
        .prepare(
          `
    SELECT ${projection} FROM composer_project_checks
    WHERE project = ? AND slot <= ? ORDER BY slot DESC LIMIT 3`,
        )
        .bind(project, now),
    ),
  );
  return new Map(
    projectMonitors.map(({ project }, index) => [
      project,
      results[index].results,
    ]),
  );
}

export async function projectCheckHistory(
  db: D1Database,
  project: string,
  from: number,
  to: number,
) {
  const response = await db
    .prepare(
      `
    SELECT ${projection} FROM composer_project_checks
    WHERE project = ? AND slot >= ? AND slot < ? ORDER BY slot`,
    )
    .bind(project, from, to)
    .all<Probe>();
  return response.results;
}

export function checkDay(date: string, readings: Probe[]): ProbeDay {
  const passes = readings.filter((entry) => entry.state === "passed");
  const times = passes.map(({ elapsedMs }) => elapsedMs).sort((a, b) => a - b);
  return {
    date,
    expected: dayMs / probeInterval,
    passed: passes.length,
    failed: readings.length - passes.length,
    p95Ms:
      times.length >= 20 ? times[Math.ceil(times.length * 0.95) - 1] : null,
  };
}

export function checkState(
  recent: Probe[],
  now: number,
): "waiting" | "stale" | "recovered" | "passing" | "failing" | "failed-once" {
  const [latest, before] = recent;
  if (!latest) return "waiting";
  if (now - latest.slot >= 2 * probeInterval) return "stale";
  if (latest.state === "passed")
    return before &&
      latest.slot - before.slot === probeInterval &&
      before.state !== "passed"
      ? "recovered"
      : "passing";
  return before &&
    latest.slot - before.slot === probeInterval &&
    before.state !== "passed"
    ? "failing"
    : "failed-once";
}
