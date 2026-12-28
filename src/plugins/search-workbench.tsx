import { useState, useRef, useEffect } from "react";
import { adminTime } from "../lib/admin-time";
import { auditSite } from "../lib/seo-pilot.mjs";
import { composerOrigin, maestroPublicOrigin } from "../lib/public-pages.mjs";
import {
  readAudit,
  queueFor,
  compareChecks,
  readSearch,
  compareSearch,
  readCrawl,
  reviewRequest,
} from "../lib/seo-workbench.mjs";
import "./search-workbench.css";

type Audit = ReturnType<typeof readAudit>;
type Search = ReturnType<typeof readSearch>;
type Mode = "current" | "baseline" | "search" | "prior" | "crawl";
type Observation = { report: Audit; local: boolean };
const sites = [composerOrigin, maestroPublicOrigin];
const docs =
  "https://github.com/loftwah/app-composer/blob/main/docs/seo-pilot.md";
function save(name: string, value: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2) + "\n"], {
      type: "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function PublicPage({ url }: { url: string }) {
  return (
    <a target="_blank" rel="noopener noreferrer" href={url}>
      {new URL(url).pathname}
    </a>
  );
}
function SearchDifference({
  before,
  after,
}: {
  before: Search;
  after: Search;
}) {
  const diff = compareSearch(before, after);
  if (!diff)
    return (
      <p role="alert">
        These exports cannot be compared. Use separate, complete periods with
        the same property, device, country and pagination.
      </p>
    );
  return (
    <details open>
      <summary>
        {diff.pairs.length} matching pairs since {before.startDate} to{" "}
        {before.endDate}
      </summary>
      <p>
        {diff.missing} earlier pairs absent · {diff.added} other pairs in the
        later export. Missing rows have unknown performance. These observations
        can’t establish why performance changed.
      </p>
      <ol>
        {diff.pairs.slice(0, 20).map(({ query, url, old, row }) => (
          <li key={JSON.stringify(row.keys)}>
            {query} · <PublicPage url={url} />
            <br />
            Clicks {old.clicks} → {row.clicks} · impressions {old.impressions} →{" "}
            {row.impressions} · CTR {(old.ctr * 100).toFixed(2)}% →{" "}
            {(row.ctr * 100).toFixed(2)}% · position {old.position.toFixed(1)} →{" "}
            {row.position.toFixed(1)}
          </li>
        ))}
      </ol>
      {diff.pairs.length > 20 && (
        <p>First 20 matching pairs by latest impressions.</p>
      )}
    </details>
  );
}
function QueryEvidence({ data }: { data: Search }) {
  const [view, set] = useState("questions");
  const rows = data.rows.filter(
    (r) =>
      view === "all" ||
      (view === "questions" && r.question) ||
      (view === "near" && r.position >= 5 && r.position <= 20) ||
      (view === "shared" && r.shared) ||
      (view === "missed" && r.impressions >= 50 && r.ctr < 0.02),
  );
  return (
    <section>
      <h3>Chosen export · {data.property}</h3>
      <p>
        {data.startDate} to {data.endDate} Pacific time · Web · country{" "}
        {data.country} · device {data.device}. Retrieved{" "}
        {adminTime(data.retrieved)}.
      </p>
      <p>
        {data.partial ? "Partial period. " : ""}
        {data.rows.length} supplied {data.rows.length === 1 ? "pair" : "pairs"}{" "}
        from row {data.startRow}, request limit {data.rowLimit}. Top rows may
        omit queries or days. Dates and property are supplied by the file. No
        live account has been verified.
      </p>
      <label>
        Review query and page pairs{" "}
        <select value={view} onChange={(e) => set(e.target.value)}>
          <option value="questions">Questions</option>
          <option value="all">All rows</option>
          <option value="near">Average position 5–20</option>
          <option value="shared">Several destinations</option>
          <option value="missed">50+ impressions, below 2% CTR</option>
        </select>
      </label>
      <p role="status">
        {rows.length
          ? `First ${Math.min(20, rows.length)} of ${rows.length}, sorted here by impressions. Review the first three for relevance before proposing a change.`
          : "No matching rows in this export. Search demand is unknown."}
      </p>
      {rows.length > 0 && (
        <ol>
          {rows.slice(0, 20).map((row) => (
            <li key={JSON.stringify(row.keys)}>
              <strong>{row.query}</strong> · <PublicPage url={row.url} />
              <br />
              {row.impressions}{" "}
              {row.impressions === 1 ? "impression" : "impressions"} ·{" "}
              {row.clicks} {row.clicks === 1 ? "click" : "clicks"} ·{" "}
              {(100 * row.ctr).toFixed(2)}% CTR · average position{" "}
              {row.position.toFixed(1)}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
function Difference({ before, after }: { before: Audit; after: Audit }) {
  let diff;
  try {
    diff = compareChecks(before, after);
  } catch {
    return (
      <p role="alert">
        Comparison needs two complete checks for this host, with the baseline
        finished before this run. A partial recheck can’t clear a finding.
      </p>
    );
  }
  return (
    <section>
      <h3>Since {adminTime(before.checkedAt)}</h3>
      <p>
        {diff.cleared.length} findings no longer seen ·{" "}
        {diff.newFindings.length} new on common pages · {diff.added.length} URLs
        added · {diff.removed.length} absent. A missing page doesn’t count as a
        fix.
      </p>
      <details>
        <summary>
          Compare page evidence ({diff.changed.length} field changes)
        </summary>
        <ul>
          {diff.cleared.map((f) => (
            <li key={f.url + f.code}>
              No longer seen · {f.code} · <PublicPage url={f.url} />
            </li>
          ))}
          {diff.newFindings.map((f) => (
            <li key={f.url + f.code}>
              New · {f.code} · <PublicPage url={f.url} />
            </li>
          ))}
          {diff.added.map((url) => (
            <li key={url}>
              Added · <PublicPage url={url} />
            </li>
          ))}
          {diff.removed.map((url) => (
            <li key={url}>Absent from this check · {new URL(url).pathname}</li>
          ))}
          {diff.changed.slice(0, 50).map((c) => (
            <li key={c.url + c.key}>
              <PublicPage url={c.url} /> · {c.key}
              <br />
              <del>{c.before ?? "Unavailable"}</del> →{" "}
              <ins>{c.after ?? "Unavailable"}</ins>
            </li>
          ))}
        </ul>
        {diff.changed.length > 50 && <p>First 50 fields shown.</p>}
        <button
          type="button"
          onClick={() =>
            save("page-changes.json", {
              profile: after.profile,
              origin: after.origin,
              from: before.checkedAt,
              to: after.checkedAt,
              ...diff,
            })
          }
        >
          Save comparison
        </button>
      </details>
    </section>
  );
}
function Findings({ result }: { result: Observation }) {
  const { report: r } = result;
  const q = queueFor(r);
  const [all, setAll] = useState(""),
    [filter, setFilter] = useState("");
  const pages = r.pages.filter((p) =>
    p.url.toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <>
      <h3>
        {r.complete ? "All eligible URLs checked" : "Incomplete check"} ·{" "}
        {r.checkedPages}/{r.advertisedPages} attempted
      </h3>
      <p>
        {result.local
          ? "Chosen report · source unverified"
          : "Public requests from this browser"}{" "}
        · {adminTime(r.checkedAt)}.{" "}
        {r.stable
          ? "Sitemap and crawl rules matched on recheck."
          : "Sitemap stability unconfirmed."}{" "}
        {r.rejected > 0 && `${r.rejected} excluded entries.`}
      </p>
      <div className="sw-strip">
        {[
          [q.failed, "Failed"],
          [q.warned, "Warnings"],
          [q.passed, "Passed"],
          [q.unmeasured, "HTML unknown"],
        ].map(([count, label]) => (
          <div key={label}>
            <b>{count}</b>
            {label}
          </div>
        ))}
      </div>
      <p>
        Counts describe pages. A failed request also leaves the HTML unknown.
        Rendered content, search position, index status and visits weren’t
        checked.
      </p>
      {q.groups.length === 0 && (
        <p role="status">
          {r.complete
            ? "No markup change recommended from these checks. Keep this report for the next release."
            : "Wait for a complete check before deciding whether to edit."}
        </p>
      )}
      {q.groups.map((g, i) => (
        <details key={g.key} open={i === 0}>
          <summary>
            {g.severity === "error" ? "Fix" : "Review"} · {g.category} ·{" "}
            {g.urls.length} {g.urls.length === 1 ? "URL" : "URLs"}
          </summary>
          <p>
            <strong>{g.code}</strong> · {g.count} observations. {g.action}
          </p>
          <ul>
            {g.urls
              .slice(0, all === g.key ? undefined : 5)
              .map((url: string) => (
                <li key={url}>
                  <PublicPage url={url} />{" "}
                  {r.pages.find((p) => p.url === url)?.title}
                </li>
              ))}
          </ul>
          {g.urls.length > 5 && (
            <button
              type="button"
              onClick={() => setAll(all === g.key ? "" : g.key)}
            >
              {all === g.key
                ? "Show first five"
                : "Show " + (g.urls.length - 5) + " more"}
            </button>
          )}
          <details>
            <summary>Prepare an agent review</summary>
            <p>
              Review these public addresses before sharing. An agent can suggest
              a source change. Release and rollback still need owner review.
            </p>
            <textarea
              aria-label="Agent review request"
              rows={8}
              readOnly
              value={reviewRequest(r, g)}
            />
            <button
              type="button"
              onClick={() =>
                save(
                  "review-" + g.code + ".json",
                  JSON.parse(reviewRequest(r, g)),
                )
              }
            >
              Save review request
            </button>
          </details>
        </details>
      ))}
      <details>
        <summary>Find a checked page</summary>
        <label>
          Address contains{" "}
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            type="search"
            maxLength={128}
          />
        </label>
        <p>
          {pages.length} matches. {pages.length > 20 && "Showing the first 20."}
        </p>
        <ul>
          {pages.slice(0, 20).map((p) => (
            <li key={p.url}>
              <PublicPage url={p.url} /> · {p.status ?? "No response"}
              <br />
              <strong>{p.title}</strong>
              {p.kind === "html" && (
                <>
                  <p>{p.description}</p>
                  <p>
                    Canonical {p.canonical ?? "missing or outside scope"} ·{" "}
                    {p.headings} main headings · {p.internal} internal links ·{" "}
                    {p.alternates} language alternatives · {p.structured}{" "}
                    JSON-LD blocks in server HTML.
                  </p>
                </>
              )}
            </li>
          ))}
        </ul>
      </details>
      <p>
        For a closer look, paste one public URL into{" "}
        <a href="https://share.loftwah.com/" target="_blank" rel="noreferrer">
          Link Check
        </a>
        . Compare the preview before editing. Repeat the site check after
        release.
      </p>
      <button
        type="button"
        onClick={() =>
          save("public-pages-" + r.checkedAt.slice(0, 10) + ".json", r)
        }
      >
        Save public page report
      </button>
    </>
  );
}
export function SearchWorkbench() {
  const [prior, setPrior] = useState<Search>(),
    [crawl, setCrawl] = useState<ReturnType<typeof readCrawl>>();
  const [origin, setOrigin] = useState(composerOrigin);
  const [current, setCurrent] = useState<Observation>(),
    [baseline, setBaseline] = useState<Audit>(),
    [search, setSearch] = useState<Search>();
  const [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  const local = location.origin !== origin;
  function clear() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setCurrent(undefined);
    setBaseline(undefined);
    setSearch(undefined);
    setCrawl(undefined);
    setPrior(undefined);
    setError("");
    setStatus("");
  }
  async function run(mode: Mode, file?: File) {
    if (active.current || (!file && local)) return;
    const job = new AbortController();
    active.current = job;
    setError("");
    setBusy(true);
    setStatus(
      file ? "Checking the selected file…" : "Reading public crawl rules…",
    );
    try {
      if (file && file.size > 2 * 1024 * 1024) throw Error();
      const data = file
        ? JSON.parse(await file.text())
        : await auditSite({
            signal: job.signal,
            maestro: origin === maestroPublicOrigin,
            onProgress: (n: number, total: number) =>
              !job.signal.aborted &&
              setStatus(`Checked ${n} of ${total} public pages…`),
          });
      if (job.signal.aborted) return;
      if (mode === "crawl") setCrawl(readCrawl(data, origin));
      else if (mode === "prior") setPrior(readSearch(data, origin));
      else if (mode === "search") setSearch(readSearch(data, origin));
      else {
        const report = readAudit(data, origin);
        if (mode === "baseline") setBaseline(report);
        else setCurrent({ report, local: !!file });
      }
      setStatus(
        file
          ? "Opened locally. Nothing was uploaded."
          : "Public check finished.",
      );
    } catch {
      if (!job.signal.aborted) {
        setError(
          file
            ? "Couldn’t open this file. Check the selected site, file format and 2 MiB limit. Earlier results are unchanged."
            : "The check could not finish. Earlier results are unchanged.",
        );
        setStatus("");
      }
    } finally {
      if (active.current === job) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  function picker(label: string, mode: Mode) {
    return (
      <label>
        {label}{" "}
        <input
          type="file"
          disabled={busy}
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void run(mode, f);
          }}
        />
      </label>
    );
  }
  return (
    <div className="search-workbench">
      <p>
        Check the public sitemap and page source without signing in to the site.
        Each run reads up to 256 pages in groups of 64. It does not run page
        scripts or submit anything to Google.
      </p>
      <label>
        Public site{" "}
        <select
          disabled={busy}
          value={origin}
          onChange={(e) => {
            if (
              (current || baseline || search || crawl || prior) &&
              !confirm("Clear the reports in this tab and switch sites?")
            )
              return;
            clear();
            setOrigin(e.target.value);
          }}
        >
          {sites.map((url) => (
            <option key={url} value={url}>
              {new URL(url).hostname}
            </option>
          ))}
        </select>
      </label>
      <div className="sw-actions">
        {!local && (
          <button
            type="button"
            className="sw-go"
            disabled={busy}
            onClick={() => void run("current")}
          >
            Check my site
          </button>
        )}
        {busy && (
          <button
            type="button"
            onClick={() => {
              active.current?.abort();
              setStatus("Stopped. Earlier results are unchanged.");
            }}
          >
            Stop check
          </button>
        )}
        {current && (
          <button
            type="button"
            disabled={busy || !current.report.complete}
            onClick={() => setBaseline(current.report)}
          >
            Use as baseline
          </button>
        )}
        {(current || baseline || search || crawl || prior) && (
          <button type="button" disabled={busy} onClick={clear}>
            Clear this tab
          </button>
        )}
      </div>
      <p role="status">{status}</p>
      {error && <p role="alert">{error}</p>}
      <details open={local} key={origin}>
        <summary>Open or compare reports</summary>
        <p>
          {local &&
            "For this host, run the public checker from the App Composer checkout. "}
          <code>
            node scripts/seo-pilot.mjs{" "}
            {origin === maestroPublicOrigin ? "--maestro " : ""}--json &gt;
            pages.json
          </code>
        </p>
        {picker("Open page report", "current")}
        {picker("Open earlier baseline", "baseline")}
        <p>
          Leaving this view clears the reports. Save a copy to reopen it later.
          Files don’t trigger requests to the addresses inside them.
        </p>
      </details>
      {baseline && (
        <p>
          Baseline · {adminTime(baseline.checkedAt)}{" "}
          <button
            disabled={busy}
            type="button"
            onClick={() => setBaseline(undefined)}
          >
            Remove baseline
          </button>
        </p>
      )}
      {current && <Findings key={current.report.checkedAt} result={current} />}
      {current && baseline && current.report !== baseline && (
        <Difference before={baseline} after={current.report} />
      )}
      <details>
        <summary>
          Search Console · {search ? "Local export" : "No data connected"}
        </summary>
        <p>
          Clicks and queries are unknown without a chosen export. This site
          check has no Google credentials. Import an authorised 28-day Web query
          and page report using the{" "}
          <a href={docs + "#search-console"} target="_blank" rel="noreferrer">
            local format
          </a>
          . Keep raw queries private.
        </p>
        {picker("Open a query and page export", "search")}
        {search && (
          <>
            <QueryEvidence data={search} />
            {picker("Compare an earlier query and page export", "prior")}
            {prior && <SearchDifference before={prior} after={search} />}
            <button
              type="button"
              onClick={() => {
                setSearch(undefined);
                setPrior(undefined);
              }}
            >
              Forget search rows
            </button>
          </>
        )}
        <p>
          For a specific URL, inspect its indexed snapshot in Search Console.
          Crawl Stats measures Google’s fetches separately. Neither replaces a
          live page check.
        </p>
        {picker("Optional manual Crawl Stats observations", "crawl")}
        {crawl && (
          <>
            <p>
              Owner-entered Crawl Stats · {crawl.property} ·{" "}
              {adminTime(crawl.retrieved)}. Average response times can vary with
              file types, redirects, cache state and the URLs Google chose to
              fetch. They do not measure Worker latency or ranking.
            </p>
            {[crawl.before, crawl.after].map((w) => (
              <details key={w.from}>
                <summary>
                  {w.from} to {w.to} · {w.requests} requests ·{" "}
                  {w.averageMs === null
                    ? "time unknown"
                    : w.averageMs + " ms average"}
                </summary>
                <dl>
                  {Object.entries({
                    Responses: w.status,
                    Types: w.types,
                    Purpose: w.purpose,
                    Examples: w.examples,
                    Errors: w.errors,
                    Capacity: w.capacity,
                  }).map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{value ?? "Unknown"}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
            <button type="button" onClick={() => setCrawl(undefined)}>
              Forget Crawl Stats
            </button>
          </>
        )}
      </details>
      <a href={docs} target="_blank" rel="noreferrer">
        Method and limits
      </a>
    </div>
  );
}
