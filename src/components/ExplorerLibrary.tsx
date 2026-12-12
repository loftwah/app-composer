import { useState } from "react";
import type { ExplorerData, Track } from "../lib/activity-explorer";
import { auditTracks, display } from "../lib/explorer-math";
import { Spark } from "./ExplorerPlot";

type MusicKey = ExplorerData["music"][number]["key"];
export function Music({
  data,
  section,
  setSection,
}: {
  data: ExplorerData;
  section: MusicKey;
  setSection: (key: MusicKey) => void;
}) {
  const [query, setQuery] = useState("");
  const [secondary, setSecondary] = useState(false);
  const report = data.music.find((item) => item.key === section)!;
  const pair =
    section === "Tracks"
      ? "Likes"
      : section === "Albums"
        ? "Ends"
        : section === "Hours"
          ? "Engaged sessions"
          : "";
  const primary =
    section === "Sessions"
      ? "Sessions"
      : section === "Hours"
        ? "Listening sessions"
        : "Starts";
  const list = report.rows.filter((row) =>
    (row.label + " " + row.detail).toLowerCase().includes(query.toLowerCase()),
  );
  const amount = (r: (typeof list)[number]) => (secondary ? r.other : r.value);
  if (section !== "Hours" && section !== "Sessions")
    list.sort((a, b) => (amount(b) ?? 0) - (amount(a) ?? 0));
  const max = Math.max(1, ...list.map((row) => amount(row) ?? 0));
  return (
    <section>
      <h2>LoftwahFM</h2>
      <p>
        Rolling {data.period.days} days including today. These reports follow
        the player’s clock, independently of the chart above.
      </p>
      <div className="ex-actions">
        {data.music.map(({ key }) => (
          <button
            key={key}
            aria-pressed={section === key}
            onClick={() => {
              setSection(key);
              setQuery("");
              setSecondary(false);
            }}
          >
            {key}
          </button>
        ))}
      </div>
      <div className="ex-actions">
        <input
          type="search"
          aria-label="Filter music results"
          placeholder={"Filter " + section.toLowerCase()}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {pair && (
          <select
            aria-label="Measure for ranking"
            value={secondary ? "other" : "value"}
            onChange={(e) => setSecondary(e.target.value === "other")}
          >
            <option value="value">{primary}</option>
            <option value="other">{pair}</option>
          </select>
        )}
        <a href={report.url}>Source data ↗</a>
        <a href="https://fm.loftwah.com/analytics">Open player analytics ↗</a>
      </div>
      <p>
        {section === "Hours"
          ? "Listener’s local hour. Sessions can appear in several hours."
          : section === "Sessions"
            ? "Session groups overlap. Each row has its own count."
            : section === "Albums"
              ? "Up to 50 albums by starts. Starts and ends are separate events."
              : section === "Tracks"
                ? "Top 20 tracks by starts. Select likes to re-rank this selection."
                : "Starts by country code."}
      </p>
      {list.length === 0 && (
        <p>
          {query
            ? "No matching results."
            : "No readings returned. Check the source data."}
        </p>
      )}
      {list.map((r, i) => (
        <div className="ex-rank" key={i}>
          <span>
            {r.label.replace(/-/g, " ")}
            <small>{r.detail.replace(/-/g, " ")}</small>
          </span>
          <svg
            viewBox="0 0 400 18"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect width="400" height="18" fill="currentColor" opacity=".08" />
            <rect
              width={(400 * (amount(r) ?? 0)) / max}
              height="18"
              fill="#ff6900"
            />
          </svg>
          <b>
            {display(amount(r))} <small>{secondary ? pair : primary}</small>
          </b>
          {pair && (
            <span>
              {display(secondary ? r.value : r.other)}{" "}
              <small>{secondary ? primary : pair}</small>
            </span>
          )}
        </div>
      ))}
    </section>
  );
}

export function Library({
  data,
  selected,
  pick,
  pin,
}: {
  data: ExplorerData;
  selected: Track[];
  pick: (t: Track) => void;
  pin: (t: Track) => void;
}) {
  const [search, setSearch] = useState("");
  const [project, setProject] = useState("");
  const [filter, setFilter] = useState("All readings");
  const [sort, setSort] = useState("Activity first");
  const names = new Map(data.tracks.map((t) => [t.project, t.name]));
  const visible = data.tracks.filter(
    (t) =>
      (!project || project === t.project) &&
      [t.name, t.label, t.key.replaceAll("_", " ")]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      (filter === "All readings" ||
        (filter === "With activity" && t.total) ||
        (filter === "Comparable" && t.previous !== null) ||
        (filter === "Unavailable" && t.total === null)),
  );
  if (sort === "Activity first")
    visible.sort((a, b) => Number(!!b.total) - Number(!!a.total));
  if (sort === "Most active days")
    visible.sort(
      (a, b) =>
        b.values.filter(Boolean).length - a.values.filter(Boolean).length,
    );
  if (sort === "Project name")
    visible.sort((a, b) => a.name.localeCompare(b.name, "en"));
  return (
    <section>
      <h2>All measures</h2>
      <p>
        Choose a row to chart it alone. Add up to five to compare daily
        patterns. Each preview uses its own scale.
      </p>
      <div className="ex-actions">
        <input
          type="search"
          placeholder="Find a project or measure"
          aria-label="Search measures"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Project"
          value={project}
          onChange={(e) => setProject(e.target.value)}
        >
          <option value="">All projects</option>
          {Array.from(names).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Coverage"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {["All readings", "With activity", "Comparable", "Unavailable"].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
        <select
          aria-label="Order"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {["Activity first", "Most active days", "Project name"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <small role="status">
          {visible.length} of {data.tracks.length}
        </small>
      </div>
      {visible.length === 0 && (
        <p>
          Nothing matches those filters.{" "}
          <button
            onClick={() => {
              setProject("");
              setSearch("");
              setFilter("All readings");
            }}
          >
            Clear filters
          </button>
        </p>
      )}
      {visible.map((t) => {
        const chosen = selected.some((row) => row.id === t.id);
        const change =
          t.previous !== null && t.total !== null ? t.total - t.previous : null;
        return (
          <div className="ex-lib" key={t.id}>
            <button className="ex-open" onClick={() => pick(t)}>
              <span>
                <b>{t.name}</b>
                <small>{t.label}</small>
              </span>
              <Spark track={t} />
              <span>
                <b>
                  {display(t.total, t.unit)}
                  {t.caps.length ? "+" : ""}
                </b>
                <small>{t.quality}</small>
              </span>
              <span>
                {change === null
                  ? "—"
                  : (change > 0 ? "+" : "") + display(change, t.unit)}
                <small>vs prior</small>
              </span>
            </button>
            <button
              aria-pressed={chosen}
              aria-label={
                (chosen ? "Remove " : "Add ") + t.name + " " + t.label
              }
              disabled={chosen ? selected.length === 1 : selected.length >= 5}
              onClick={() => pin(t)}
            >
              {chosen ? "✓" : "+"}
            </button>
          </div>
        );
      })}
    </section>
  );
}

export function Sources({ data }: { data: ExplorerData }) {
  const audit = auditTracks(data.tracks);
  const failed = data.sources.filter((s) => s.status === "Feed unavailable");
  const quiet = data.sources.filter((s) => s.status === "No observations");
  return (
    <section>
      <h2>Project coverage</h2>
      <p>
        Read on {data.generated.slice(0, 16).replace("T", " ")} UTC. A zero is a
        reported count. A dash means there’s no value for that measure.
      </p>
      <p>
        <strong>{audit.checked} daily series match their totals.</strong>{" "}
        {audit.unavailable} measures have no value, {audit.missing} have missing
        days and {audit.distinctTotals} use distinct counts that can’t be added
        across days.
      </p>
      {audit.issues.length > 0 && (
        <p role="alert">Totals differ for {audit.issues.join(", ")}.</p>
      )}
      {failed.length > 0 && (
        <p role="alert">
          Couldn’t read {failed.map((s) => s.name).join(", ")}.{" "}
          <a href="">Retry these dates</a>
        </p>
      )}
      {quiet.length > 0 && (
        <p>
          Connected with no observations · {quiet.map((s) => s.name).join(", ")}
        </p>
      )}
      {data.sources.map((s) => {
        const own = data.tracks.filter((t) => t.project === s.id);
        const check = auditTracks(own);
        return (
          <details key={s.id}>
            <summary>
              {s.name} · {s.status}{" "}
              {own.length > 0 &&
                `· ${own.filter((t) => t.total !== null).length} of ${own.length} measures returned values`}
            </summary>
            {own.length > 0 && (
              <p>
                {check.checked} daily series reconcile.{" "}
                {own.filter((t) => t.total === 0).length} reported zero.{" "}
                {check.unavailable} have no value.
              </p>
            )}
            {s.id === "bubbles" && (
              <p>
                Gameplay reporting is opt-in. Zero recorded starts doesn’t
                establish that nobody played.
              </p>
            )}
            {s.notes.map((note, i) => (
              <p key={i}>{note}</p>
            ))}
            {s.id === "liferaft" && (
              <>
                <p>Installer downloads across each release’s lifetime.</p>
                {data.downloads.map((r) => (
                  <p key={r.tag}>
                    <a href={r.url}>{r.tag}</a> · {display(r.downloads)}
                  </p>
                ))}
                {!data.downloads.length && <p>Release totals unavailable.</p>}
              </>
            )}
            {s.id === "media-studio" && (
              <p>
                Saved Studio outcomes stay private. Open the project report to
                inspect your own export locally.
              </p>
            )}
            <div className="ex-actions">
              <a href={s.href}>Project report ↗</a>
              {s.source && <a href={s.source}>Source data ↗</a>}
              {s.revision && <small>Revision {s.revision.slice(0, 10)}</small>}
            </div>
          </details>
        );
      })}
    </section>
  );
}
