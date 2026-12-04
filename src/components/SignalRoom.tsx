import { useEffect, useRef, useState } from "react";
import type { Period } from "../lib/portfolio-report";
import type { SignalSnapshot } from "../lib/signal-room";
import { signalReadingPath } from "../lib/signal-reading.mjs";
import { saveSignalChart } from "../browser/signal-chart";
import "./signal-room.css";

type Channel = { id: string; name: string };
type ReadingCopy = { message: string; download?: { href: string; fileName: string } };
const number = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 });
const dateLabel = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const chartWeekLabel = new Intl.DateTimeFormat("en-AU", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" });
const stamp = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Melbourne" });
const qualityLabel = {
  exact: "Accepted collector records",
  bounded: "Bounded count",
  sampled: "Sampled count",
  partial: "Partial data",
  unavailable: "Unavailable",
};
const audioInterval = 760;

function format(value: number | null | undefined, unit = "count") {
  if (value == null) return "—";
  if (unit === "seconds") {
    if (value >= 3600) return `${number.format(value / 3600)} h`;
    if (value >= 60) return `${number.format(value / 60)} min`;
    return `${number.format(value)} s`;
  }
  return number.format(value);
}

function weekLabel(period: Period) {
  return `${dateLabel.format(new Date(period.from))} – ${dateLabel.format(new Date(period.to))}`;
}

function peakIndex(snapshot: SignalSnapshot) {
  const points = snapshot.metrics[0]?.days ?? [];
  return points.reduce((best, point, index) => (point.value ?? -1) > (points[best]?.value ?? -1) ? index : best, 0);
}

function axisTop(value: number) {
  if (value <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 2.5, 5, 10].find((scale) => scale * power >= value) ?? 10) * power;
}

export function SignalRoom({ initial, channels, windows, api, initialMetric, initialDate }: {
  initial: SignalSnapshot;
  channels: readonly Channel[];
  windows: readonly Period[];
  api: string;
  initialMetric?: string;
  initialDate?: string;
}) {
  const [snapshot, setSnapshot] = useState(initial);
  const [metricKey, setMetricKey] = useState(initialMetric ?? initial.metrics[0]?.key ?? "");
  const [dayIndex, setDayIndex] = useState(() => initialDate
    ? Math.max(0, initial.metrics.find(({ key }) => key === initialMetric)?.days.findIndex(({ date }) => date === initialDate) ?? 0)
    : peakIndex(initial));
  const [requestedDate, setRequestedDate] = useState(initialDate);
  const [ready, setReady] = useState(false);
  const [playback, setPlayback] = useState<"ready" | "playing" | "paused">("ready");
  const playing = playback === "playing";
  const [sound, setSound] = useState(false);
  const [soundMessage, setSoundMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<{ project: string; period: Period }>();
  const [copied, setCopied] = useState<ReadingCopy>();
  const copyAttempt = useRef(0);
  const request = useRef<AbortController>(null);
  const soundEngine = useRef<AudioContext>(null);

  const metric = snapshot.metrics.find(({ key }) => key === metricKey);
  const points = metric?.days ?? [];
  const point = points[dayIndex];
  const hasValues = points.some(({ value }) => value !== null);
  const canResume = playback === "paused" && dayIndex < points.length - 1;
  const playbackLabel = playing ? "Pause" : canResume ? "Resume" : "Play week";
  const ceiling = axisTop(Math.max(0, ...points.map(({ value }) => value ?? 0)));
  const selectedDate = point?.date ?? requestedDate;
  const measureName = metric?.label ?? (metricKey.replaceAll("_", " ") || "Usage");
  const dayHref = selectedDate && metricKey ? signalReadingPath(snapshot.project, snapshot.period, metricKey, selectedDate) : null;
  const release = snapshot.deliveryNotes.find(({ date }) => date === selectedDate);
  const activeProject = pending?.project ?? snapshot.project;
  const activePeriod = pending?.period ?? snapshot.period;
  const periods = windows.some(({ from }) => from === activePeriod.from) ? windows : [...windows, activePeriod];

  useEffect(() => {
    setReady(true);
    return () => {
      request.current?.abort();
      void soundEngine.current?.close().catch(() => {});
    };
  }, []);

  useEffect(() => {
    function pauseWhenHidden() {
      if (document.hidden) setPlayback((state) => state === "playing" ? "paused" : state);
    }
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (dayIndex >= points.length - 1) setPlayback("ready");
      else setDayIndex(dayIndex + 1);
    }, audioInterval);
    return () => window.clearTimeout(timer);
  }, [playing, dayIndex, points.length]);

  useEffect(() => {
    const context = soundEngine.current;
    if (!playing || !sound || !context || context.state !== "running" || !point?.value) return;
    const tone = context.createOscillator();
    const gain = context.createGain();
    const t = context.currentTime;
    tone.type = "sine";
    tone.frequency.value = 180 * 2 ** (1.8 * Math.sqrt(point.value / ceiling));
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.035, t + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    tone.connect(gain).connect(context.destination);
    tone.start(t);
    tone.stop(t + 0.23);
  }, [playing, sound, point?.date, point?.value, ceiling]);

  async function toggleSound() {
    if (sound) {
      setSound(false);
      return;
    }
    try {
      const context = soundEngine.current ?? new AudioContext();
      soundEngine.current = context;
      await context.resume();
      setSound(true);
      setSoundMessage("");
    } catch {
      setSoundMessage("This browser could not start audio. The visual replay is still available.");
    }
  }

  async function load(project: string, period: Period) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPending({ project, period });
    setPlayback("ready");
    setError("");
    clearReadingCopy();
    try {
      const query = new URLSearchParams({ project, from: period.from, to: period.to });
      const response = await fetch(api + "?" + query, { signal: controller.signal });
      const next = (await response.json()) as SignalSnapshot;
      if ((!response.ok && response.status !== 503) || next.version !== "maestro.signal-room/1" ||
          next.project !== project || next.period.from !== period.from || next.period.to !== period.to)
        throw new Error("Unexpected source response");
      if (controller.signal.aborted) return;
      setSnapshot(next);
      setMetricKey(next.metrics[0]?.key ?? "");
      setDayIndex(peakIndex(next));
      setRequestedDate(undefined);
      history.replaceState(history.state, "", signalReadingPath(project, period));
    } catch {
      if (!controller.signal.aborted) setError("Couldn’t load that selection. The last confirmed week is still shown.");
    } finally {
      if (!controller.signal.aborted) setPending(undefined);
    }
  }

  function selectReading(key: string | undefined, index: number) {
    setPlayback("paused");
    clearReadingCopy();
    if (key) setMetricKey(key);
    setDayIndex(index);
    const date = snapshot.metrics.find((entry) => entry.key === key)?.days[index]?.date;
    setRequestedDate(date);
    history.replaceState(history.state, "", signalReadingPath(snapshot.project, snapshot.period, key, date));
  }

  function clearReadingCopy() {
    copyAttempt.current++;
    setCopied(undefined);
  }

  async function copyReading() {
    const attempt = ++copyAttempt.current;
    setCopied(undefined);
    const value = point?.value == null ? "Unavailable" : format(point.value, metric?.unit);
    const dayLabel = selectedDate ? ` for ${dateLabel.format(new Date(selectedDate))} UTC` : "";
    const coverage = [
      metric ? qualityLabel[metric.quality] : "Source unavailable",
      point?.capped && "Daily cap reached",
      point?.partial && "Partial coverage",
    ].filter(Boolean).join(". ");
    const text = [
      `${snapshot.name} · ${measureName} · ${selectedDate ?? weekLabel(snapshot.period)} UTC`,
      `${value}. ${coverage}.`,
      metric?.definition,
      snapshot.source.url,
      dayHref && new URL(dayHref, location.origin).href,
    ].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      if (attempt === copyAttempt.current) setCopied({ message: `Reading${dayLabel} copied.` });
    } catch {
      if (attempt !== copyAttempt.current) return;
      setCopied({
        message: `Clipboard unavailable. Download the reading${dayLabel}.`,
        download: {
          href: `data:text/plain;charset=utf-8,${encodeURIComponent(text.toWellFormed())}`,
          fileName: `signal-room-${snapshot.project}-${selectedDate ?? snapshot.period.from}.txt`,
        },
      });
    }
  }

  function downloadChart() {
    if (!metric || !hasValues || pending) return;
    clearReadingCopy();
    try {
      saveSignalChart({
        project: snapshot.name,
        metric,
        week: chartWeekLabel.formatRange(new Date(snapshot.period.from), new Date(snapshot.period.to)),
        selectedDate,
        ceiling,
        coverage: qualityLabel[metric.quality],
        source: `Source ${snapshot.source.url ? new URL(snapshot.source.url).hostname : "Maestro"} · Read ${stamp.format(new Date(snapshot.observedAt))} Melbourne time`,
        valueLabel: (value) => format(value, metric.unit),
      }, `signal-room-${snapshot.project}-${metric.key}-${snapshot.period.from}.png`);
      setCopied({ message: "Chart PNG ready." });
    } catch {
      setCopied({ message: "The chart could not be saved. Copy the reading to keep the source and value." });
    }
  }

  return (
    <section className="signal-room" aria-labelledby="signal-room-title">
      <header className="signal-room-heading">
        <h1 id="signal-room-title">Signal Room<span>.</span></h1>
        <p>Play a recorded week of project activity.</p>
      </header>

      <div className="signal-console" aria-busy={!!pending}>
        <nav className="signal-channels" aria-label="Projects">
          {channels.map((channel) => (
            <button type="button" key={channel.id} disabled={!ready} aria-pressed={activeProject === channel.id}
              onClick={() => { if (activeProject !== channel.id) void load(channel.id, activePeriod); }}>
              <span className="signal-channel-dot" aria-hidden="true" />{channel.name}
            </button>
          ))}
        </nav>

        <div className="signal-instrument">
          <div className="signal-readout">
            <div className="signal-main-value">
              <h2>{snapshot.name}</h2>
              <output className="signal-value" aria-live="off" aria-label="Selected day value">{format(point?.value, metric?.unit)}</output>
              <p>{measureName} <span>· {selectedDate ? dateLabel.format(new Date(selectedDate)) + " UTC" : "Source unavailable"}</span></p>
            </div>
            <div className="signal-total">
              <span>{weekLabel(snapshot.period)} · UTC</span>
              <strong>{format(metric?.value, metric?.unit)}</strong>
              <span>{metric?.quality === "unavailable" || !metric ? "Week unavailable" : "Recorded this week"}</span>
            </div>
          </div>

          <div className="signal-plot" aria-label={metric ? `${metric.label} by day` : "Usage unavailable"}>
            <div className="signal-ticks" aria-hidden="true">
              {[1, 0.5, 0].map((fraction) => <span key={fraction}>{hasValues ? format(ceiling * fraction, metric?.unit) : "—"}</span>)}
            </div>
            {points.length > 0 ? (
              <div className="signal-bars">
                {points.map(({ date, value, capped, partial }, index) => {
                  const calendar = new Date(date);
                  const valueLabel = value === null ? "Unavailable" : `${format(value, metric?.unit)}${capped ? " capped" : partial ? " partial" : ""}`;
                  const height = value === null ? 0 : (value / ceiling) * 100;
                  return (
                    <button type="button" key={date} className="signal-day" disabled={!ready} aria-pressed={index === dayIndex}
                      aria-label={`${weekday.format(calendar)} ${dateLabel.format(calendar)}: ${valueLabel}`}
                      data-missing={value === null}
                      onClick={() => selectReading(metric?.key, index)}>
                      {value === null ? (
                        <span className="signal-gap" aria-hidden="true">—</span>
                      ) : (
                        <svg className="signal-band" viewBox="0 0 20 100" preserveAspectRatio="none" aria-hidden="true">
                          <rect className="signal-bar" x="0" y={100 - height} width="20" height={height} />
                        </svg>
                      )}
                      <span className="signal-day-label" aria-hidden="true">{weekday.format(calendar)} <span>{calendar.getUTCDate()}</span></span>
                    </button>
                  );
                })}
              </div>
            ) : <p className="signal-empty">The producer did not return this week. Choose another project or open the source.</p>}
          </div>

          <div className="signal-transport">
            <button className="signal-play" type="button" disabled={!ready || !hasValues || !!pending}
              onClick={() => {
                if (playing) {
                  setPlayback("paused");
                  return;
                }
                if (!canResume) setDayIndex(0);
                setPlayback("playing");
              }}>
              <span aria-hidden="true">{playing ? "Ⅱ" : "▶"}</span>{playbackLabel}
            </button>
            <label className="signal-control">
              <span>Week</span>
              <select disabled={!ready} value={activePeriod.from} onChange={(event) => {
                const period = periods.find(({ from }) => from === event.target.value);
                if (period) void load(activeProject, period);
              }}>
                {periods.map((period) => <option key={period.from} value={period.from}>{weekLabel(period)}</option>)}
              </select>
            </label>
            {(snapshot.metrics.length > 1 || (!metric && snapshot.metrics.length > 0)) && (
              <label className="signal-control">
                <span>Measure</span>
                <select disabled={!ready} value={metric?.key ?? ""} onChange={(event) => selectReading(event.target.value, dayIndex)}>
                  {!metric && <option value="" disabled>Measure unavailable</option>}
                  {snapshot.metrics.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
            )}
            <button type="button" className="signal-sound" disabled={!ready} aria-pressed={sound} onClick={() => void toggleSound()}>
              Sound {sound ? "on" : "off"}
            </button>
          </div>
          {pending && <p className="signal-status" role="status">Reading {channels.find(({ id }) => id === activeProject)?.name}…</p>}
          {error && <p className="signal-status" role="alert">{error}</p>}
          {soundMessage && <p className="signal-status" role="status">{soundMessage}</p>}
        </div>

        <footer className="signal-evidence">
          <div className="signal-evidence-line">
            <p>
              {metric ? qualityLabel[metric.quality] : "Source unavailable"}
              {point?.value === null && point && <> · No value for {dateLabel.format(new Date(point.date))}</>}
              {point?.capped && " · Daily cap reached"}
              {point?.partial && " · Partial coverage"}
            </p>
            <div className="signal-reading-actions">
              {dayHref && <a href={dayHref}>Open day link</a>}
              <button type="button" disabled={!ready} onClick={() => void copyReading()}>Copy reading</button>
              <button type="button" disabled={!ready || !!pending || !hasValues} onClick={downloadChart}>Save chart PNG</button>
              {copied?.download && <a href={copied.download.href} download={copied.download.fileName}>Download reading</a>}
            </div>
          </div>
          <span className="signal-copy-message" role="status">{copied?.message}</span>
          {release && <p className="signal-release"><a href={release.url}>{release.label}</a><span> · Same UTC day</span></p>}
          <details>
            <summary>Source &amp; coverage</summary>
            {metric && <p>{metric.definition}</p>}
            {snapshot.limitations[0] && <p>{snapshot.limitations[0]}</p>}
            <p>Read {stamp.format(new Date(snapshot.observedAt))} Melbourne time.
              {snapshot.source.revision && <> Producer revision <code>{snapshot.source.revision.slice(0, 12)}</code>.</>}
            </p>
            <div className="signal-source-links">
              {snapshot.source.url && <a href={snapshot.source.url}>Producer data</a>}
              <a href={snapshot.source.report}>Portfolio report</a>
              <a href="/activity/portfolio/room/agents">API &amp; MCP</a>
              <a href={api + "?" + new URLSearchParams({ project: snapshot.project, from: snapshot.period.from, to: snapshot.period.to })}>JSON for this week</a>
            </div>
          </details>
        </footer>
      </div>
    </section>
  );
}
