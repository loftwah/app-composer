import { z } from "zod";
import type { D1Database } from "@cloudflare/workers-types";
import { portfolioProjects } from "./portfolio-projects.ts";
import {
  parsePortfolioPeriod, previousPeriod, readProjectReport, recentPeriod, reportAddress,
  sourceAddress, type Period,
} from "./portfolio-report.ts";

export { signalRoomPath } from "./signal-reading.mjs";
export const signalRoomApi = "/api/signal-room";

export const signalProjects = [
  { id: "app-composer", name: "Maestro", keys: ["app_opens", "inspection_completed"] },
  { id: "loftwahfm", name: "LoftwahFM", keys: ["listening_starts", "listening_seconds"] },
  { id: "bubbles", name: "Bubbles", keys: ["game_starts"] },
  { id: "protocol-11", name: "Protocol 11", keys: ["game_starts", "game_completions", "active_seconds"] },
  { id: "fighter", name: "Fighter", keys: ["game_starts", "game_completions", "active_seconds"] },
  { id: "shoalshot", name: "SHOALSHOT", keys: ["game_starts", "game_completions", "active_seconds"] },
  { id: "foilbury", name: "Foilbury", keys: ["cabinet_views"] },
] as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const signalRoomInput = z.object({
  project: z.enum(signalProjects.map(({ id }) => id)).default("app-composer"),
  from: day.optional(),
  to: day.optional(),
}).strict();

type SignalSelection = { project: z.infer<typeof signalRoomInput>["project"]; period: Period };

export function signalSelection(input: unknown, now = Date.now()): SignalSelection | null {
  const parsed = signalRoomInput.safeParse(input);
  if (!parsed.success) return null;
  const { project, from, to } = parsed.data;
  if (from === undefined && to === undefined) return { project, period: recentPeriod(7, now) };
  if (!from || !to) return null;
  const period = parsePortfolioPeriod(new URLSearchParams({ from, to }), now);
  return period?.days === 7 ? { project, period } : null;
}

export function signalQuery(params: URLSearchParams) {
  if (new Set(params.keys()).size !== params.size) return null;
  return signalSelection(Object.fromEntries(params));
}

export const signalReadingInput = signalRoomInput.extend({
  metric: z.string().min(1).max(48),
  date: day,
});

export function signalReadingSelection(input: unknown, now = Date.now()) {
  const parsed = signalReadingInput.safeParse(input);
  if (!parsed.success) return null;
  const { metric, date, ...range } = parsed.data;
  const selection = signalSelection(range, now);
  const validDate = new Date(date + "T00:00:00Z");
  if (!selection || !Number.isFinite(validDate.valueOf()) ||
      validDate.toISOString().slice(0, 10) !== date ||
      date < selection.period.from || date > selection.period.to ||
      !signalProjects.some((channel) => channel.id === selection.project && channel.keys.some((key) => key === metric))) return null;
  return { ...selection, metric, date };
}

export function signalPageQuery(params: URLSearchParams, now = Date.now()) {
  if (new Set(params.keys()).size !== params.size) return null;
  const query = Object.fromEntries(params);
  if ("metric" in query || "date" in query) return signalReadingSelection(query, now);
  const selection = signalSelection(query, now);
  return selection ? { ...selection, metric: undefined, date: undefined } : null;
}

const deliveryNotes = [
  { project: "app-composer", date: "2026-12-02", label: "Native Dashboard and sidebar verified", url: "https://github.com/loftwah/app-composer/issues/11#issuecomment-7347634274" },
  { project: "loftwahfm", date: "2026-12-02", label: "Player and widget delivery checkpoint", url: "https://github.com/loftwah/loftwahfm/issues/207#issuecomment-7337181236" },
];

export function signalRoomOptions(now = Date.now()) {
  const latest = recentPeriod(7, now);
  return [latest, previousPeriod(latest)];
}

export async function readSignalRoom(
  selection: SignalSelection,
  runtime: { DB?: D1Database },
  revision: string | undefined,
  read = readProjectReport,
) {
  const { project, period } = selection;
  const channel = signalProjects.find(({ id }) => id === project)!;
  const config = portfolioProjects.find(({ id }) => id === project)!;
  const report = await read({ ...config, measures: channel.keys }, period, runtime.DB, revision);
  return {
    version: "maestro.signal-room/1" as const,
    project: channel.id,
    name: channel.name,
    period,
    timezone: "UTC" as const,
    observedAt: new Date().toISOString(),
    status: report?.metrics.length ? "reported" as const : "unavailable" as const,
    metrics: report?.metrics ?? [],
    limitations: report?.limitations ?? [],
    source: {
      url: sourceAddress(config, period)?.href,
      revision: report?.revision ?? null,
      report: reportAddress(project, period),
    },
    deliveryNotes: deliveryNotes.filter((item) => item.project === project && item.date >= period.from && item.date <= period.to),
  };
}

export type SignalSnapshot = Awaited<ReturnType<typeof readSignalRoom>>;
