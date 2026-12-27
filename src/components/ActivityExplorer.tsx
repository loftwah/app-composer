import {
  CalendarRange as CalendarRangeIcon,
  ChartColumn as ChartColumnIcon,
  ChartLine as ChartLineIcon,
  ChevronDown as ChevronDownIcon,
  Compass as CompassIcon,
  Copy as CopyIcon,
  Download as DownloadIcon,
  Film as FilmIcon,
  Gamepad2 as Gamepad2Icon,
  Goal as GoalIcon,
  Grid3X3 as Grid3X3Icon,
  Headphones as HeadphonesIcon,
  LayoutGrid as LayoutGridIcon,
  Play as PlayIcon,
  RotateCcw as RotateCcwIcon,
  Scale as ScaleIcon,
  Sparkles as SparklesIcon,
  Square as SquareIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ExplorerData } from "../lib/activity-explorer";
import {
  auditTracks,
  dayAt,
  display,
  exportSeries,
  formatDay,
  summarize,
} from "../lib/explorer-math";
import { download, exportPlot } from "../browser/explorer-image";
import { playActivity } from "../browser/activity-audio";
import { ExplorerPlot, inks, type PlotStyle } from "./ExplorerPlot";
import { Library, Music, Sources } from "./ExplorerLibrary";
import { StudioActivity } from "./StudioActivity";
import "./activity-explorer.css";

const chartIcons: Record<string, typeof ChartLineIcon> = {
  Highlights: SparklesIcon,
  Apps: LayoutGridIcon,
  Listening: HeadphonesIcon,
  Games: Gamepad2Icon,
  Films: FilmIcon,
  Discovery: CompassIcon,
  Outcomes: GoalIcon,
  Lines: ChartLineIcon,
  Bars: ChartColumnIcon,
  Heatmap: Grid3X3Icon,
};

function ChartIcon({ name }: { name: string }) {
  const Icon = chartIcons[name];
  return Icon ? <Icon size={16} aria-hidden="true" /> : null;
}

const sections = [
  "Measures",
  "Daily data",
  "Music",
  "Studio",
  "Coverage",
] as const;
const styles: PlotStyle[] = ["Lines", "Bars", "Heatmap"];
const summaryColumns = {
  measure: "Measure",
  total: "Total",
  mean: "Daily mean",
  median: "Median",
  peak: "Peak",
  active: "Active / read",
  prior: "Prior",
  change: "Change",
  coverage: "Coverage",
};
const presets = {
  Highlights: [
    "app-composer.app_opens",
    "loftwahfm.listening_starts",
    "woodhouse.visits",
  ],
  Apps: [
    "showcase.app_opens",
    "guestbook.app_opens",
    "linkcheck.app_opens",
    "hello.app_opens",
    "state.app_opens",
  ],
  Listening: [
    "loftwahfm.listening_starts",
    "loftwahfm.listening_seconds",
    "loftwahfm.game_listening_starts",
  ],
  Games: ["fighter", "protocol-11", "shoalshot", "bubbles"].map(
    (id) => id + ".game_starts",
  ),
  Films: ["media-studio.listed_films"],
  Discovery: [
    "woodhouse.visits",
    "woodhouse.engaged_sessions",
    "woodhouse.project_opens",
  ],
  Outcomes: [
    "app-composer.inspection_completed",
    "app-composer.photo_opens",
    "app-composer.guest_postcards_received",
  ],
};
const numberIn = (
  p: URLSearchParams,
  k: string,
  min: number,
  max: number,
  fallback: number,
) => {
  const value = Number(p.get(k));
  return p.has(k) && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
};
export function ActivityExplorer({
  data,
  initial,
}: {
  data: ExplorerData;
  initial: string;
}) {
  const query = new URLSearchParams(initial);
  const { tracks, period } = data;
  const last = period.days - 1;
  const available = (ids: string[]) =>
    [...new Set(ids)]
      .filter((id) => tracks.some((t) => t.id === id))
      .slice(0, 5);
  const supplied = available((query.get("series") ?? "").split(","));
  const defaults = available(presets.Highlights);
  const [ids, setIds] = useState(
    supplied.length
      ? supplied
      : defaults.length
        ? defaults
        : tracks.slice(0, 1).map((t) => t.id),
  );
  const selected = ids.map((id) => tracks.find((t) => t.id === id)!);
  const mismatch = auditTracks(selected).issues;
  const [start, setStart] = useState(numberIn(query, "lo", 0, last - 2, 0));
  const [end, setEnd] = useState(numberIn(query, "hi", start + 2, last, last));
  const [cursor, setCursor] = useState(numberIn(query, "at", start, end, end));
  const [style, setStyle] = useState(
    styles.find((s) => s === query.get("plot")) ?? "Lines",
  );
  const [relative, setRelative] = useState(
    query.get("scale") !== "raw" && ids.length > 1,
  );
  const [previous, setPrevious] = useState(query.get("prior") === "1");
  const [tab, setTab] = useState(
    sections.find((s) => s === query.get("tab")) ?? "Measures",
  );
  const [music, setMusic] = useState(
    data.music.find((r) => r.key === query.get("music"))?.key ?? "Tracks",
  );
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const [linksOpen, setLinksOpen] = useState(false);
  const [message, setMessage] = useState("");
  const stage = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLButtonElement>(null);
  const stop = useRef<(() => void) | undefined>(undefined);
  const primary = selected[0];
  const mixed = selected.some((t) => t.unit !== primary.unit);
  const normalized = mixed || relative;
  const summary = selected.map((t) => summarize(t, start, end));
  const anyPrior = summary.some((s) => s.prior !== null);
  const compare = anyPrior && previous && style !== "Heatmap";
  const focus = summary[0];
  const date = (i: number) => dayAt(period.from, i);
  const dates = date(start) + " – " + date(end) + " UTC";
  const scale = normalized
    ? "Each series as % of its peak"
    : "Recorded " + (primary?.unit === "seconds" ? "time" : "counts");
  const state = new URLSearchParams({
    range: String(period.days),
    until: period.to,
    series: ids.join(","),
    lo: String(start),
    hi: String(end),
    at: String(cursor),
    plot: style,
    scale: relative ? "peak" : "raw",
    prior: previous ? "1" : "0",
    tab,
    music,
  });
  const href = "/activity?" + state;
  const openSection = (next: typeof tab) => {
    setTab(next);
    requestAnimationFrame(() =>
      document
        .querySelector(".ex-sections")
        ?.scrollIntoView({ block: "start" }),
    );
  };
  useEffect(() => {
    const id = window.setTimeout(
      () => window.history.replaceState(window.history.state, "", href),
      160,
    );
    return () => window.clearTimeout(id);
  }, [href]);
  useEffect(() => {
    const button = audio.current;
    if (!button || !primary || typeof AudioContext === "undefined") return;
    const controller = new AbortController();
    stop.current = playActivity(
      button,
      primary.values.slice(start, end + 1),
      (i) => setCursor(start + i),
      controller.signal,
    );
    return () => {
      stop.current?.();
      controller.abort();
    };
  }, [primary, start, end]);
  function inspect(index: number) {
    stop.current?.();
    setCursor(index);
  }
  function zoom(a: number, b: number) {
    setStart(a);
    setEnd(b);
    inspect(Math.min(b, Math.max(a, cursor)));
  }
  function select(next: string[], scroll = false) {
    if (!next.length) return;
    stop.current?.();
    setIds(next);
    setRelative(next.length > 1);
    setPrevious(false);
    setMessage("");
    if (scroll) stage.current?.scrollIntoView({ block: "start" });
  }
  function periodHref(days: number, to?: string) {
    const next = new URLSearchParams(state);
    ["lo", "hi", "at", "until"].forEach((k) => next.delete(k));
    next.set("range", String(days));
    if (to) next.set("until", to);
    return "/activity?" + next;
  }
  const latest = dayAt(data.generated.slice(0, 10), -1);
  const partial = start !== 0 || end !== last;
  const chartTitle =
    Object.entries(presets).find(
      ([, values]) => available(values).join() === ids.join(),
    )?.[0] ?? "Custom";
  function choosePreset(name: string) {
    const keys = presets[name as keyof typeof presets];
    select(available(keys));
    if (name === "Films") setTab("Studio");
  }
  const changeLabel = (i: number) => {
    const { change, prior } = summary[i];
    if (change === null || prior === null) return "No comparison";
    return (
      (change > 0 ? "+" : "") +
      display(change, selected[i].unit) +
      (prior
        ? " (" +
          (change > 0 ? "+" : "") +
          ((change * 100) / prior).toFixed(1) +
          "%)"
        : "")
    );
  };
  return (
    <article className="ex">
      <header>
        <h1>Project analytics</h1>
        <button
          className="ex-links-toggle"
          disabled={!interactive}
          aria-expanded={linksOpen}
          aria-controls="analytics-links"
          onClick={() => setLinksOpen(!linksOpen)}
        >
          Links <ChevronDownIcon size={16} aria-hidden="true" />
        </button>
        <div className="ex-actions" id="analytics-links">
          <button onClick={() => openSection("Music")}>Music detail <ChevronDownIcon size={16} aria-hidden="true" /></button>
          <button onClick={() => openSection("Studio")}>Studio detail <ChevronDownIcon size={16} aria-hidden="true" /></button>
          <button onClick={() => openSection("Coverage")}>Coverage <ChevronDownIcon size={16} aria-hidden="true" /></button>
          <a href="/activity?days=7">App activity ↗</a>
          <a href="/activity/portfolio">Reports ↗</a>
          <a href="/activity/portfolio/room">Signal Room ↗</a>
        </div>
      </header>
      <div className="ex-top">
        <div className="ex-actions">
          {[7, 30].map((n) => (
            <a
              key={n}
              className="ex-window"
              aria-current={period.days === n ? "page" : undefined}
              href={periodHref(n, period.to)}
            >
              {n} days
            </a>
          ))}
          {date(-1) >= "2026-10-01" && (
            <a
              className="ex-window"
              aria-label="Previous period"
              href={periodHref(period.days, date(-1))}
            >
              ←
            </a>
          )}
          <label>
            Through{" "}
            <input
              aria-label="Last complete UTC day"
              type="date"
              max={latest}
              defaultValue={period.to}
              onChange={(e) => {
                if (
                  e.target.value &&
                  e.target.validity.valid &&
                  e.target.value >= "2026-10-01"
                )
                  window.location.assign(
                    periodHref(period.days, e.target.value),
                  );
              }}
              min="2026-10-01"
            />
          </label>
          {period.to < latest && (
            <>
              <a
                className="ex-window"
                aria-label="Next period"
                href={periodHref(
                  period.days,
                  date(last + period.days) > latest
                    ? latest
                    : date(last + period.days),
                )}
              >
                →
              </a>
              <a href={periodHref(period.days)}>Latest</a>
            </>
          )}
        </div>
        <div className="ex-actions">
          <button
            onClick={() =>
              download(
                "activity-" + date(start) + ".csv",
                new Blob([exportSeries(selected, period.from, start, end)], {
                  type: "text/csv",
                }),
              )
            }
          >
            <DownloadIcon size={16} aria-hidden="true" /> CSV
          </button>
          <button
            disabled={!primary}
            onClick={async () => {
              try {
                await exportPlot(
                  stage.current!.querySelector("svg.ex-grid")!,
                  selected,
                  start,
                  end,
                  dates,
                  scale + (compare ? " · Dashed prior period" : ""),
                  date(cursor),
                );
              } catch {
                setMessage("Image unavailable. Try the CSV export.");
              }
            }}
          >
            <DownloadIcon size={16} aria-hidden="true" /> Save chart
          </button>
          <button
            className="ex-copy"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  new URL(href, location.href).href,
                );
                setMessage("View link copied");
              } catch {
                setMessage("Copy the address from your browser.");
              }
              setTimeout(() => setMessage(""), 3500);
            }}
          >
            <CopyIcon size={16} aria-hidden="true" /> Copy view
          </button>
          {message && <span role="status">{message}</span>}
        </div>
      </div>
      {query.has("series") &&
        query
          .get("series")!
          .split(",")
          .some((id) => !tracks.some((t) => t.id === id)) && (
          <p role="status">
            Some requested measures weren’t returned for these dates. Check
            coverage before using the chart.
          </p>
        )}
      {mismatch.length > 0 && (
        <p role="alert">
          Daily counts differ from the source total for {mismatch.join(", ")}.
          Check the source report before sharing.
        </p>
      )}
      {primary ? (
        <div ref={stage} className="ex-stage">
          <label className="ex-preset-picker">
            Chart
            <select disabled={!interactive} value={chartTitle} onChange={(e) => choosePreset(e.target.value)}>
              {chartTitle === "Custom" && <option disabled>Custom</option>}
              {Object.entries(presets).map(([name, keys]) => (
                <option key={name} disabled={!available(keys).length}>{name}</option>
              ))}
            </select>
          </label>
          <div className="ex-actions ex-presets">
            {Object.entries(presets).map(([name, keys]) => (
              <button
                key={name}
                disabled={!available(keys).length}
                aria-pressed={chartTitle === name}
                onClick={() => choosePreset(name)}
              >
                <ChartIcon name={name} /> {name}
              </button>
            ))}
          </div>
          <div className="ex-layout">
            <div className="ex-visual">
              <div className="ex-tools">
                <div className="ex-actions">
                  {styles.map((s) => (
                    <button
                      key={s}
                      aria-pressed={s === style}
                      onClick={() => setStyle(s)}
                    >
                      <ChartIcon name={s} /> {s}
                    </button>
                  ))}
                </div>
                <div className="ex-actions">
                  <button
                    aria-pressed={normalized}
                    disabled={mixed}
                    onClick={() => setRelative(!relative)}
                  >
                    <ScaleIcon size={16} aria-hidden="true" /> Relative
                  </button>
                  {!anyPrior && period.days === 30 ? (
                    <a
                      href={periodHref(7, period.to).replace(
                        "prior=0",
                        "prior=1",
                      )}
                    >
                      Compare weeks ↗
                    </a>
                  ) : (
                    <button
                      disabled={!anyPrior || style === "Heatmap"}
                      aria-pressed={compare}
                      onClick={() => setPrevious(!previous)}
                    >
                      <CalendarRangeIcon size={16} aria-hidden="true" /> Prior period
                    </button>
                  )}
                </div>
              </div>
              <div className="ex-note">
                {scale}
                {mixed ? " · Different units" : ""}
                {compare ? " · Dashed lines show comparable prior days" : ""}
                {style === "Heatmap" ? " · Rows follow the legend" : ""}
              </div>
              <ExplorerPlot
                {...{
                  tracks: selected,
                  from: period.from,
                  start,
                  end,
                  cursor,
                  style,
                  relative: normalized,
                  previous: compare,
                  inspect,
                  zoom,
                }}
              />
              <div className="ex-player">
                <button type="button" ref={audio} hidden>
                  <PlayIcon size={16} aria-hidden="true" /><SquareIcon size={16} aria-hidden="true" /> <span>Play chart</span>
                </button>
                <input
                  type="range"
                  aria-label="Inspect day"
                  min={start}
                  max={end}
                  value={cursor}
                  aria-valuetext={date(cursor)}
                  onChange={(e) => inspect(Number(e.target.value))}
                />
                <strong>{formatDay(date(cursor))}</strong>
              </div>
              <div className="ex-note">
                Drag across at least three days to zoom. Play the first series
                to hear higher notes for larger values. Clicks mark zero. Gaps
                are silent.
              </div>
            </div>
            <aside>
              <div className="ex-stamp">
                <b>{date(cursor)} UTC</b>
                <small>Day / range total</small>
              </div>
              {selected.map((t, i) => (
                <div className="ex-lane" key={t.id}>
                  <button
                    className="ex-lane-name"
                    onClick={() =>
                      select([t.id, ...ids.filter((id) => id !== t.id)])
                    }
                    title="Move to first series"
                  >
                    <svg width="14" height="14" aria-hidden="true">
                      <rect width="14" height="14" rx="3" fill={inks[i]} />
                    </svg>
                    <span>
                      {t.name}
                      <small>{t.label}</small>
                    </span>
                  </button>
                  <div>
                    <strong>
                      {display(t.values[cursor], t.unit)}
                      {t.caps.includes(cursor) ? "+" : ""}
                    </strong>
                    <small>
                      / {display(summary[i].total, t.unit)}
                      {summary[i].capped ? "+" : ""}
                    </small>
                    {compare && t.previous !== null && (
                      <small>Prior {display(t.prior[cursor], t.unit)}</small>
                    )}
                  </div>
                  {ids.length > 1 && (
                    <button
                      className="ex-remove"
                      aria-label={
                        "Remove " + t.name + " " + t.label + " from chart"
                      }
                      onClick={() => select(ids.filter((id) => id !== t.id))}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <select
                value=""
                aria-label="Add a measure"
                disabled={ids.length >= 5}
                onChange={(e) => {
                  if (e.target.value) select([...ids, e.target.value]);
                }}
              >
                <option value="">
                  {ids.length >= 5
                    ? "Five measures selected"
                    : "+ Add a measure"}
                </option>
                {tracks
                  .filter((t) => !ids.includes(t.id))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} · {t.label}
                      {t.total === null ? " (unavailable)" : ""}
                    </option>
                  ))}
              </select>
              <div className="ex-note">
                {dates}{" "}
                {partial && (
                  <button onClick={() => zoom(0, last)}><RotateCcwIcon size={16} aria-hidden="true" /> Reset zoom</button>
                )}
              </div>
              <details>
                <summary>Adjust date range <ChevronDownIcon size={16} aria-hidden="true" /></summary>
                <label>
                  From
                  <select
                    value={start}
                    onChange={(e) => zoom(+e.target.value, end)}
                  >
                    {Array.from({ length: end - 1 }, (_, i) => (
                      <option key={i} value={i}>
                        {date(i)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  To
                  <select
                    value={end}
                    onChange={(e) => zoom(start, +e.target.value)}
                  >
                    {Array.from({ length: last - start - 1 }, (_, i) => (
                      <option key={i} value={i + start + 2}>
                        {date(i + start + 2)}
                      </option>
                    ))}
                  </select>
                </label>
              </details>
            </aside>
          </div>
        </div>
      ) : (
        <p role="alert">
          No daily reports returned. <a href="/activity">Retry latest period</a>{" "}
          or inspect coverage below.
        </p>
      )}
      {primary && (
        <>
          <div className="ex-story">
            <h2>
              {primary.name} · {primary.label}
            </h2>
            {focus.peak !== null && focus.peak > 0 ? (
              <p>
                <button onClick={() => inspect(focus.peakIndex)}>
                  {formatDay(date(focus.peakIndex))}
                </button>{" "}
                had the highest recorded value at{" "}
                <b>
                  {display(focus.peak, primary.unit)}
                  {primary.caps.includes(focus.peakIndex) ? "+" : ""}
                </b>
                . The daily median was{" "}
                <b>{display(focus.median, primary.unit)}</b> across{" "}
                {focus.count} reported days.
              </p>
            ) : (
              <p>
                {focus.count
                  ? "No activity recorded on the reported days."
                  : "No daily observations for this selection."}
              </p>
            )}
            <p>{primary.definition}</p>
            {selected.some((t) => t.project === "bubbles") && (
              <p>
                Bubbles records gameplay only when players opt in. A zero can
                mean no eligible reports.
              </p>
            )}
            {primary.project === "foilbury" && primary.total === null && (
              <p>
                Foilbury starts counting after an eligible interaction with the
                public cabinet. No visit is available for this window.
              </p>
            )}
            {primary.project === "media-studio" && (
              <p>
                Only currently listed films count. Unlisting a film can change
                earlier totals.
              </p>
            )}
            {focus.prior !== null && (
              <p>
                Compared with {date(start - period.days)} –{" "}
                {date(end - period.days)} UTC · <b>{changeLabel(0)}</b>
              </p>
            )}
          </div>
          <div
            className="ex-table ex-summary"
            tabIndex={0}
            role="region"
            aria-label="Summary statistics"
          >
            <table>
              <thead>
                <tr>
                  {Object.values(summaryColumns).map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selected.map((t, i) => {
                  const s = summary[i];
                  return (
                    <tr key={t.id}>
                      <th>
                        <a href={t.href}>
                          {t.name} · {t.label} ↗
                        </a>
                      </th>
                      <td data-label={summaryColumns.total}>
                        {display(s.total, t.unit)}
                        {s.capped ? "+" : ""}
                      </td>
                      <td data-label={summaryColumns.mean}>{display(s.mean, t.unit)}</td>
                      <td data-label={summaryColumns.median}>{display(s.median, t.unit)}</td>
                      <td data-label={summaryColumns.peak}>
                        {s.peakIndex < 0 ? (
                          "—"
                        ) : (
                          <button onClick={() => inspect(s.peakIndex)}>
                            {display(s.peak, t.unit)} ·{" "}
                            {formatDay(date(s.peakIndex))}
                          </button>
                        )}
                      </td>
                      <td data-label={summaryColumns.active}>
                        {s.active} / {s.count}
                      </td>
                      <td data-label={summaryColumns.prior}>{display(s.prior, t.unit)}</td>
                      <td data-label={summaryColumns.change}>{changeLabel(i)}</td>
                      <td data-label={summaryColumns.coverage}>
                        {t.quality}
                        {s.capped ? " · capped" : ""}
                        {s.partial ? " · partial day" : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="ex-sub">
            Prior values require comparable, exact reports. Daily averages use
            reported days. A dash means unavailable. Opens can include bots and
            reloads. Distinct browser totals only apply to the full window.
          </p>
        </>
      )}
      <nav className="ex-actions ex-sections" aria-label="Explore analytics">
        {sections.map((s) => (
          <button key={s} aria-pressed={tab === s} onClick={() => setTab(s)}>
            {s}
          </button>
        ))}
      </nav>
      {tab === "Measures" && (
        <Library
          data={data}
          selected={selected}
          pick={(t) => select([t.id], true)}
          pin={(t) =>
            select(
              ids.includes(t.id)
                ? ids.filter((id) => id !== t.id)
                : [...ids, t.id],
            )
          }
        />
      )}
      {tab === "Music" && (
        <Music data={data} section={music} setSection={setMusic} />
      )}
      {tab === "Studio" && (
        <StudioActivity
          data={data}
          chart={() => {
            zoom(0, last);
            select(["media-studio.listed_films"], true);
          }}
        />
      )}
      {tab === "Coverage" && <Sources data={data} />}
      {tab === "Daily data" && (
        <section>
          <h2>Daily readings</h2>
          {selected.map((t) => (
            <details key={t.id}>
              <summary>
                {t.name} · {t.label} · {t.quality}
              </summary>
              <p>{t.definition}</p>
              <a href={t.href}>Inspect source report ↗</a>
            </details>
          ))}
          <div
            className="ex-table"
            tabIndex={0}
            role="region"
            aria-label="Readings by date"
          >
            <table>
              <thead>
                <tr>
                  <th>UTC date</th>
                  {selected.map((t) => (
                    <th key={t.id}>
                      {t.name} · {t.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from(
                  { length: end - start + 1 },
                  (_, j) => j + start,
                ).map((i) => (
                  <tr key={i} aria-current={i === cursor ? "true" : undefined}>
                    <th>
                      <button
                        onClick={() => {
                          inspect(i);
                          stage.current?.scrollIntoView();
                        }}
                      >
                        {date(i)}
                      </button>
                    </th>
                    {selected.map((t) => (
                      <td key={t.id}>
                        {display(t.values[i], t.unit)}
                        {t.caps.includes(i) ? "+" : ""}
                        {t.partial.includes(i) ? " · partial" : ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <noscript>
        Enable JavaScript to change the chart or{" "}
        <a href="/activity/portfolio">open the project reports</a>.
      </noscript>
    </article>
  );
}
