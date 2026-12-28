import windows from "../../benchmarks/spin-windows/windows.json" with { type: "json" };
import paired from "../../benchmarks/spin-windows/paired.json" with { type: "json" };
import check from "../../benchmarks/spin-windows/check.json" with { type: "json" };
import status from "../../benchmarks/spin-windows/status.json" with { type: "json" };

export const series = paired.series[0];
export const replay = {
  issue: "https://github.com/loftwah/app-composer/issues/1569",
  method:
    "https://github.com/loftwah/app-composer/tree/main/benchmarks/spin-windows",
  decision:
    "https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=windows-perf-next",
  observed: "2026-12-28",
  revision: windows[0].rev,
  outcome: "inconclusive",
  windows: {
    host: "Windows 11 Home · Session 0 · headless · power unknown",
    installedAdapters: ["NVIDIA GeForce GTX 1070", "Intel UHD Graphics 630"],
    fixture: "https://spin.loftwah.com/?example=coin",
    scope:
      "Fresh profiles. Ready and response include driver overhead in ms. Heap is JS bytes. No visible frames, GPU selection, native app, admin session or private memory measurements.",
    runs: windows,
  },
  control: {
    scope:
      "macOS A/A, identical live Spin, alternating order. Background build overlapped. Whole command CPU work in ms. No speed claim.",
    status,
    check,
    paired,
  },
};

const metrics = [
  ["Replay ready", "ms", (r: (typeof windows)[number]) => r.ready],
  ["Enter to Heads", "ms", (r) => r.response],
  ["DOM loaded", "ms", (r) => r.stats.dom],
  ["Longest task", "ms", (r) => r.stats.maxTask],
  ["Long tasks", "", (r) => r.stats.longTasks],
  ["JS heap", "MB", (r) => r.stats.heap / 1e6],
  ["Idle callback p95", "ms", (r) => r.stats.idle95],
] as const satisfies readonly (readonly [
  string,
  string,
  (row: (typeof windows)[number]) => number,
])[];
export const browsers = ["msedge", "chrome"].map((channel, i) => {
  const rows = windows.filter((r) => r.channel === channel);
  return {
    name: i === 0 ? "Edge" : "Chrome",
    version: rows[0].version,
    measures: metrics.map(([label, unit, get]) => {
      const values = rows.map(get);
      const sorted = [...values].sort((a, b) => a - b);
      return {
        label,
        unit,
        values,
        median: sorted[1],
        range: [sorted[0], sorted[2]],
      };
    }),
  };
});
