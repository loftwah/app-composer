import { useRef, useState } from "react";
import type { ExplorerData } from "../lib/activity-explorer";
import {
  parseStudioOutcomeReport,
  studioOutcomeSource,
  type StudioOutcomeReport,
} from "../lib/studio-outcome-report";
import { display } from "../lib/explorer-math";

export function StudioActivity({
  data,
  chart,
}: {
  data: ExplorerData;
  chart: () => void;
}) {
  const [report, setReport] = useState<StudioOutcomeReport | null>(null);
  const [notice, setNotice] = useState("");
  const request = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const film = data.tracks.find((t) => t.id === "media-studio.listed_films");
  const gallery = data.sources.find((s) => s.id === "media-studio")?.gallery;
  async function read(file: File) {
    const id = ++request.current;
    setReport(null);
    setNotice("Reading in this tab…");
    try {
      if (file.size > 65536) throw Error();
      const parsed = parseStudioOutcomeReport(JSON.parse(await file.text()));
      if (id !== request.current) return;
      if (!parsed) throw Error();
      setReport(parsed);
      setNotice("Private report loaded in this tab.");
    } catch {
      if (id === request.current)
        setNotice("Choose a Saved outcomes v1 JSON file up to 64 KiB.");
    }
  }
  function clear() {
    request.current++;
    setReport(null);
    setNotice("Private report cleared.");
    if (input.current) {
      input.current.value = "";
      input.current.focus();
    }
  }
  return (
    <section className="ex-studio">
      <h2>Media Studio</h2>
      {gallery ? (
        <>
          <p>
            The public gallery currently lists{" "}
            <b>{display(gallery.video)} videos</b>,{" "}
            <b>{display(gallery.image)} images</b> and{" "}
            <b>{display(gallery.audio)} audio works</b> across all dates.
          </p>
          <svg
            viewBox="0 0 600 14"
            preserveAspectRatio="none"
            width="100%"
            height="14"
            aria-hidden="true"
          >
            {[gallery.video, gallery.image, gallery.audio].map((n, i, all) => {
              const scale =
                600 /
                Math.max(
                  1,
                  all.reduce((a, b) => a + b, 0),
                );
              return (
                <rect
                  key={i}
                  x={scale * all.slice(0, i).reduce((a, b) => a + b, 0)}
                  width={n * scale}
                  height="14"
                  fill={["#ff721c", "#16bba8", "#bb97ff"][i]}
                />
              );
            })}
          </svg>
        </>
      ) : (
        <p>Current gallery totals are unavailable.</p>
      )}
      {film && (
        <p>
          {display(film.total)} currently listed films have public upload dates
          from {data.period.from} through {data.period.to} UTC. Unlisting a film
          changes this history.
        </p>
      )}
      <div className="ex-actions">
        {film && <button onClick={chart}>Chart listed films</button>}
        <a href="https://media.loftwah.com/gallery">Browse the gallery ↗</a>
      </div>
      <h3>Private saved outcomes</h3>
      <p>
        In <a href="/media-studio/studio">Studio</a>, select a project and
        download its JSON report from Library → Saved outcomes. Open it here to
        inspect saved outputs, exports and publication changes.
      </p>
      <p>
        The file stays in this tab. Changing sections clears it. View links,
        chart images and CSV files only include public data.
      </p>
      <div className="ex-actions">
        <input
          aria-label="Open private Studio report"
          ref={input}
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            if (file) void read(file);
          }}
        />
        <button disabled={!notice} onClick={clear}>
          Clear file
        </button>
      </div>
      <p role="status">{notice}</p>
      {report && (
        <>
          <p>
            From {report.fromInclusive} up to, but excluding,{" "}
            {report.toExclusive} UTC. Captured {report.generatedAt}.
          </p>
          <p style={{ overflowWrap: "anywhere" }}>{studioOutcomeSource(report)}</p>
          {report.metrics.map((m) => (
            <details key={m.key}>
              <summary>
                {m.label} ·{" "}
                {m.value === null
                  ? "Unavailable"
                  : display(m.value) +
                    " " +
                    m.unit.replaceAll("_", " ") +
                    " · Partial coverage"}
              </summary>
              <p>{m.coverage}</p>
              <p>{m.evidenceLevel}</p>
            </details>
          ))}
        </>
      )}
    </section>
  );
}
