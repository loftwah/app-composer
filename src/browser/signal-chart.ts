import type { PortfolioMetric } from "../lib/portfolio-report";

type SignalChart = {
  project: string;
  metric: PortfolioMetric;
  week: string;
  selectedDate?: string;
  ceiling: number;
  coverage: string;
  source: string;
  valueLabel: (value: number) => string;
};

const dayLabel = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

export function saveSignalChart(chart: SignalChart, fileName: string): void {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Chart canvas unavailable");

  const ink = "#f1f3f5";
  const muted = "#bbc4cf";
  const accent = "#ffab6a";
  const rule = "#424b59";
  const write = (value: string, x: number, y: number, size: number, fill: string, weight = 500, maxWidth = 1064) => {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    ctx.fillStyle = fill;
    ctx.fillText(value, x, y, maxWidth);
  };

  ctx.fillStyle = "#171c24";
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = accent;
  ctx.fillRect(64, 62, 9, 28);
  write("SIGNAL ROOM · MAESTRO", 86, 84, 24, accent, 700);
  write(`${chart.project} · ${chart.metric.label}`, 64, 157, 55, ink, 720);
  write(chart.week + " · UTC", 66, 202, 26, muted);

  const left = 64;
  const right = 1136;
  const floor = 460;
  const band = 190;
  const slot = (right - left) / 7;
  ctx.fillStyle = "#1e2632";
  ctx.fillRect(left, 245, right - left, 263);
  ctx.fillStyle = rule;
  ctx.fillRect(left, floor, right - left, 2);

  ctx.textAlign = "center";
  for (const [index, day] of chart.metric.days.entries()) {
    const x = left + slot * (index + .5);
    const active = day.date === chart.selectedDate;
    const fill = active ? accent : muted;
    const height = day.value === null ? 0 : Math.min(band, band * day.value / chart.ceiling);
    if (day.value !== null && day.value > 0) {
      ctx.fillStyle = active ? accent : "#60728a";
      ctx.fillRect(x - 29, floor - height, 58, height);
    }
    const flags = day.capped || day.partial ? "*" : "";
    const value = day.value === null ? "—" : chart.valueLabel(day.value) + flags;
    write(value, x, floor - height - 9, 25, fill, 650, slot - 12);
    write(dayLabel.format(new Date(day.date)), x, 490, 22, fill, 550, slot - 10);
  }

  ctx.textAlign = "left";
  const flags = [
    chart.metric.days.some((day) => day.value === null) && "— unavailable",
    chart.metric.days.some((day) => day.capped || day.partial) && "* capped or partial day",
  ].filter(Boolean);
  write([chart.coverage, ...flags].join(" · "), 64, 552, 23, ink);
  write(chart.source, 64, 591, 20, muted);

  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
}
