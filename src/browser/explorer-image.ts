import type { Track } from "../lib/activity-explorer";
import { inks } from "../components/ExplorerPlot";
import { display, summarize } from "../lib/explorer-math";

export function download(file: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export async function exportPlot(
  plot: SVGSVGElement,
  tracks: Track[],
  start: number,
  end: number,
  dates: string,
  scale: string,
  day: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 1000;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#11131b";
  ctx.fillRect(0, 0, 1600, 1000);
  const label = (
    text: string,
    x: number,
    y: number,
    size: number,
    color = "#fff",
    width = 1460,
  ) => {
    ctx.fillStyle = color;
    ctx.font = "bold " + size + "px sans-serif";
    ctx.fillText(text, x, y, width);
  };
  label("Maestro   /   Project analytics", 64, 76, 42, "#ff792c");
  label(dates, 64, 134, 32);
  label(scale + "    ·    Selected " + day, 64, 180, 24, "#c4c9d0");
  const svg = plot.cloneNode(true) as SVGSVGElement;
  svg.setAttribute("width", "1460");
  svg.setAttribute("height", "410");
  const image = new Image();
  image.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await image.decode();
  ctx.drawImage(image, 94, 216, 1430, 410);
  const peak = Math.max(
    1,
    ...tracks.flatMap((t) =>
      [
        ...t.values.slice(start, end + 1),
        ...(scale.includes("Dashed") ? t.prior.slice(start, end + 1) : []),
      ].map((n) => n ?? 0),
    ),
  );
  if (plot.dataset.mode !== "Heatmap") {
    for (const f of [0, 0.5, 1])
      label(
        scale.startsWith("Each")
          ? f * 100 + "%"
          : display(peak * f, tracks[0].unit),
        14,
        224 + (1 - f) * 410,
        18,
        "#c4c9d0",
        70,
      );
  }
  label(dates.slice(0, 10), 94, 654, 18, "#c4c9d0");
  label(dates.slice(13, 23), 1400, 654, 18, "#c4c9d0");
  tracks.forEach((t, i) => {
    const y = 696 + i * 53,
      s = summarize(t, start, end);
    label(t.name + "   /   " + t.label, 65, y, 28, inks[i], 940);
    label(
      display(s.total, t.unit) + (s.capped ? "+" : "") + "   ·   " + t.quality,
      1070,
      y,
      26,
      "#fff",
      470,
    );
  });
  label(
    "composer.loftwah.com/activity    ·    UTC    ·    Recorded activity can include repeats",
    65,
    966,
    20,
    "#c4c9d0",
  );
  canvas.toBlob((blob) => {
    if (blob) download("maestro-" + day + ".png", blob);
  });
}
