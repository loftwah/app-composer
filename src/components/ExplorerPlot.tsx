import { memo, useRef } from "react";
import type { Track } from "../lib/activity-explorer";
import { dayAt, display, formatDay } from "../lib/explorer-math";
export const inks = ["#ff721c", "#16dfc1", "#bb97ff", "#ff6599", "#51baff"];
export type PlotStyle = "Lines" | "Bars" | "Heatmap";
type Props = {
  tracks: Track[];
  from: string;
  start: number;
  end: number;
  cursor: number;
  style: PlotStyle;
  relative: boolean;
  previous: boolean;
  inspect: (index: number) => void;
  zoom: (a: number, b: number) => void;
};
export function line(
  values: (number | null)[],
  peak: number,
  w: number,
  h: number,
) {
  return values
    .map((v, i) =>
      v === null
        ? ""
        : (i === 0 || values[i - 1] === null ? "M" : "L") +
          (((i + 0.5) * w) / values.length).toFixed(2) +
          "," +
          (h - (h * v) / peak).toFixed(2),
    )
    .join(" ");
}
export const Spark = memo(function Spark({ track }: { track: Track }) {
  const top = Math.max(1, ...track.values.map((v) => v ?? 0));
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 30"
      preserveAspectRatio="none"
      className="ex-spark"
    >
      <path
        d={line(track.values, top, 120, 28)}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      {track.values.map((v, i) =>
        v === null ||
        track.values[i - 1] != null ||
        track.values[i + 1] != null ? null : (
          <circle
            key={i}
            cx={((i + 0.5) * 120) / track.values.length}
            cy={28 - (28 * v) / top}
            r="1.3"
            fill="currentColor"
          />
        ),
      )}
    </svg>
  );
});
export function ExplorerPlot({
  tracks,
  from,
  start,
  end,
  cursor,
  style,
  relative,
  previous,
  inspect,
  zoom,
}: Props) {
  const anchor = useRef<number | null>(null);
  const width = 1000,
    height = 290,
    n = end - start + 1,
    step = width / n;
  const per = tracks.map((t) =>
    Math.max(
      1,
      ...[
        ...t.values.slice(start, end + 1),
        ...(previous ? t.prior.slice(start, end + 1) : []),
      ].map((v) => v ?? 0),
    ),
  );
  const max = Math.max(1, ...per);
  const top = (i: number) => (relative ? per[i] : max);
  const x = (i: number) => (i + 0.5) * step;
  const pos = (el: SVGSVGElement, clientX: number) => {
    const rect = el.getBoundingClientRect();
    return (
      start +
      Math.min(
        n - 1,
        Math.max(0, Math.floor(((clientX - rect.left) * n) / rect.width)),
      )
    );
  };
  const heat = style === "Heatmap";
  return (
    <div className="ex-plot">
      {!heat && (
        <div className="ex-axis">
          {[1, 0.75, 0.5, 0.25, 0].map((f) => (
            <span key={f}>
              {relative ? f * 100 + "%" : display(max * f, tracks[0].unit)}
            </span>
          ))}
        </div>
      )}
      <svg
        className="ex-grid"
        data-mode={style}
        viewBox="0 0 1000 290"
        preserveAspectRatio="none"
        role="img"
        aria-label={
          tracks.map((t) => t.name + " " + t.label).join(", ") +
          ". Use the day slider to inspect readings."
        }
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          anchor.current = pos(e.currentTarget, e.clientX);
          inspect(anchor.current);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || anchor.current !== null)
            inspect(pos(e.currentTarget, e.clientX));
        }}
        onPointerCancel={() => {
          anchor.current = null;
        }}
        onPointerUp={(e) => {
          const i = pos(e.currentTarget, e.clientX);
          const a = anchor.current;
          anchor.current = null;
          if (a !== null && Math.abs(i - a) >= 2)
            zoom(Math.min(a, i), Math.max(a, i));
        }}
      >
        {!heat &&
          [0, 0.25, 0.5, 0.75, 1].map((f) => (
            <line
              key={f}
              x1={0}
              x2={width}
              y1={height * f}
              y2={height * f}
              stroke="#363944"
            />
          ))}
        {tracks.map((track, k) => {
          const color = inks[k],
            values = track.values.slice(start, end + 1),
            limit = top(k),
            row = height / tracks.length;
          const bw = (step * 0.8) / tracks.length;
          return (
            <g key={track.id}>
              {previous && !heat && track.prior.length > 0 && (
                <path
                  d={line(
                    track.prior.slice(start, end + 1),
                    limit,
                    width,
                    height,
                  )}
                  stroke={color}
                  opacity=".75"
                  fill="none"
                  strokeDasharray="6 5"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {style === "Lines" && (
                <path
                  d={line(values, limit, width, height)}
                  stroke={color}
                  strokeLinejoin="round"
                  fill="none"
                  strokeWidth={3}
                  vectorEffect="non-scaling-stroke"
                />
              )}
              {values.map((v, i) => {
                const h = v === null ? 0 : (v / limit) * height;
                if (heat)
                  return (
                    <g key={i}>
                      <rect
                        x={step * i + 2}
                        y={k * row + 3}
                        width={step - 4}
                        height={row - 6}
                        rx="4"
                        fill={v === null ? "#252733" : color}
                        opacity={v === null ? 1 : 0.09 + (0.91 * v) / limit}
                      />
                      {v === null && (
                        <path
                          d={`M${i * step + 3} ${(k + 1) * row - 4}l${step - 6} -${row - 8}`}
                          stroke="#999"
                        />
                      )}
                    </g>
                  );
                if (v === null) return null;
                if (style === "Bars")
                  return (
                    <rect
                      key={i}
                      x={step * i + step * 0.1 + k * bw}
                      y={height - Math.max(h, 2)}
                      width={bw * 0.92}
                      height={Math.max(2, h)}
                      fill={color}
                      rx={2}
                    />
                  );
                return (
                  <circle
                    key={i}
                    cx={x(i)}
                    cy={height - h}
                    r={i + start === cursor ? 6 : 3}
                    stroke={color}
                    strokeWidth={2}
                    fill={i + start === cursor ? color : "#11131b"}
                  />
                );
              })}
            </g>
          );
        })}
        <rect
          x={step * (Math.min(anchor.current ?? cursor, cursor) - start)}
          y="0"
          height={height}
          width={step * (1 + Math.abs((anchor.current ?? cursor) - cursor))}
          fill="#ffffff"
          opacity=".08"
        />
        <line
          x1={x(cursor - start)}
          x2={x(cursor - start)}
          y1={0}
          y2={height}
          stroke="white"
          strokeDasharray="4 4"
        />
      </svg>
      <div className="ex-dates">
        {[start, Math.floor((start + end) / 2), end].map((i) => (
          <span key={i}>{formatDay(dayAt(from, i))}</span>
        ))}
      </div>
    </div>
  );
}
