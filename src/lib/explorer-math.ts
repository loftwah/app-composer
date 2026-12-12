import type { Track } from "./activity-explorer.ts";

export const dayAt = (from: string, index: number) =>
  new Date(Date.parse(from) + 86400000 * index).toISOString().slice(0, 10);
export const formatDay = (date: string) =>
  new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(Date.parse(date));
const number = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 });
export function display(value: number | null, unit = "count") {
  if (value === null) return "—";
  if (unit !== "seconds") return number.format(value);
  if (value >= 3600) return number.format(value / 3600) + " h";
  return value >= 60
    ? number.format(value / 60) + " min"
    : number.format(value) + " s";
}
export const distinct = (track: Track) =>
  ["browsers", "returning_browsers"].includes(track.key);
export function summarize(track: Track, start: number, end: number) {
  const daily = track.values.slice(start, end + 1);
  const observed = daily
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  const n = observed.length;
  const complete = n === daily.length;
  const whole = start === 0 && end === track.values.length - 1;
  const sum = observed.reduce((a, b) => a + b, 0);
  const total = whole ? track.total : distinct(track) || !complete ? null : sum;
  const prior =
    track.previous === null
      ? null
      : whole
        ? track.previous
        : track.prior
            .slice(start, end + 1)
            .reduce<number>((a, b) => a + (b ?? 0), 0);
  const change = total === null || prior === null ? null : total - prior;
  const peak = n ? observed[n - 1] : null;
  const median = n
    ? (observed[Math.floor(n / 2)] + observed[Math.floor((n - 1) / 2)]) / 2
    : null;
  return {
    daily,
    total,
    change,
    prior,
    peak,
    median,
    mean: n ? sum / n : null,
    active: observed.filter(Boolean).length,
    count: n,
    peakIndex: peak === null ? -1 : start + daily.indexOf(peak),
    capped: track.caps.some((i) => i >= start && i <= end),
    partial: track.partial.some((i) => i >= start && i <= end),
  };
}

export function exportSeries(
  tracks: Track[],
  from: string,
  start: number,
  end: number,
) {
  const rows = [
    "date,project,metric,unit,value,quality,capped,partial,prior_date,comparable_prior_value",
  ];
  for (const t of tracks)
    for (let i = start; i <= end; i++) {
      rows.push(
        [
          dayAt(from, i),
          t.project,
          t.key,
          t.unit,
          t.values[i] ?? "",
          t.quality,
          t.caps.includes(i),
          t.partial.includes(i),
          t.previous === null ? "" : dayAt(from, i - t.values.length),
          t.prior[i] ?? "",
        ].join(","),
      );
    }
  return rows.join("\r\n") + "\r\n";
}

export function auditTracks(tracks: Track[]) {
  const issues: string[] = [];
  let checked = 0;
  let missing = 0;
  let unavailable = 0;
  let distinctTotals = 0;
  for (const t of tracks) {
    if (t.total === null) unavailable++;
    else if (distinct(t)) distinctTotals++;
    else if (t.values.includes(null)) missing++;
    else {
      const sum = t.values.reduce<number>(
        (total, value) => total + (value ?? 0),
        0,
      );
      if (sum === t.total) checked++;
      else issues.push(t.label);
    }
  }
  return { checked, missing, unavailable, distinctTotals, issues };
}
