import { reviewTarget, decision } from "../lib/plugin-review";
import { Review } from "./plugin-review";
import "../styles/loading.css";
import { useEffect, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import { z } from "zod";
import {
  evaluatePlugin,
  httpsLink,
  pluginTrustSnapshot,
  reviewAnchor,
  type TrustSnapshot,
  type TrustState,
} from "../lib/plugin-trust-contract";
import { compareInstalledPlugin } from "../lib/plugin-release-comparison";
import "./plugin-trust-page.css";

const reportSchema = z.object({
  ok: z.literal(true),
  history: decision.array().max(40).nullable().optional(),
  checkedAt: z.iso.datetime(),
  site: z.literal("https://composer.loftwah.com"),
  environment: z.literal("production"),
  snapshot: pluginTrustSnapshot,
  watch: z.object({
    automatic: z.boolean(),
    cadenceHours: z.number(),
    owner: z.string().max(80),
    network: z.string().max(300),
    escalation: z.string().max(300),
    retained: z.number().int(),
    latestAt: z.iso.datetime().nullable(),
    previousAt: z.iso.datetime().nullable(),
    stale: z.boolean(),
  }),
  changes: z
    .array(
      z.object({
        did: z.string().max(200),
        slug: z.string().max(120),
        name: z.string().max(120),
        state: z.enum(["added", "removed", "changed", "unchanged"]),
        from: z.string().max(80).nullable(),
        to: z.string().max(80).nullable(),
        changes: z
          .array(
            z.object({
              code: z.string().max(80),
              severity: z.enum(["info", "review", "block"]),
              detail: z.string().max(400),
            }),
          )
          .max(30),
      }),
    )
    .max(20),
  reviews: z
    .array(
      z.object({
        key: z.string().max(400),
        did: z.string().max(200),
        slug: z.string().max(120),
        version: z.string().max(80),
        severity: z.enum(["info", "review", "block"]),
        code: z.string().max(80),
        detail: z.string().max(400),
      }),
    )
    .max(60),
  watchState: z.object({
    available: z.boolean(),
    enabled: z.boolean(),
    lastRunAt: z.iso.datetime().nullable(),
    latestSnapshotAt: z.iso.datetime().nullable(),
    state: z.enum(["never", "ok", "partial", "failed"]),
    error: z.string().max(120),
    reviews: z
      .array(
        z.object({
          key: z.string().max(400),
          did: z.string().max(200),
          slug: z.string().max(120),
          version: z.string().max(80),
          severity: z.enum(["review", "block"]),
          code: z.string().max(80),
          detail: z.string().max(400),
          firstSeenAt: z.iso.datetime(),
          lastSeenAt: z.iso.datetime(),
        }),
      )
      .max(60),
  }),
  inventory: z.object({
    available: z.boolean(),
    atLimit: z.boolean(),
    rows: z
      .array(
        z.object({
          plugin_id: z.string().max(200),
          version: z.string().max(200),
          status: z.string().max(200),
          source: z.string().max(200),
          registry_publisher_did: z.string().max(200).nullable(),
          registry_slug: z.string().max(200).nullable(),
        }),
      )
      .max(100),
  }),
});
type Report = z.infer<typeof reportSchema>;
const labels: Record<TrustState, string> = {
  RED: "Policy blocked",
  AMBER: "Needs review",
  UNKNOWN: "Unknown",
  GREEN: "Checks passed",
};
const utc = (value: string) =>
  new Date(value).toLocaleString("en-AU", {
    timeZone: "UTC",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " UTC";

export function PluginTrustEvidence({
  snapshot,
  checkedAt,
  report,
  reload,
}: {
  snapshot: TrustSnapshot;
  report?: Report;
  reload?: () => void;
  checkedAt: string;
}) {
  const [query, search] = useState("");
  const [order, sort] = useState("name");
  const packages = snapshot.packages
    .map((p) => {
      const score = evaluatePlugin(p, snapshot, new Date(checkedAt));
      const installed = report?.inventory.rows.some(
        (r) => r.registry_publisher_did === p.did && r.registry_slug === p.slug,
      );
      const role: Record<string, string> = {
        freeform: "forms",
        "emdash-stripe-checkout": "payments",
        "cloudflare-analytics": "analytics",
        "emdash-smtp": "email",
        "seo-toolkit": "seo",
      };
      const status = installed
        ? "installed"
        : report?.inventory.available && !report.inventory.atLimit
          ? "available"
          : "inventory unknown";
      const index = [
        role[p.slug],
        p.name,
        p.slug,
        p.handle,
        p.version,
        p.did,
        p.requires,
        p.indexedAt,
        snapshot.host.emdash,
        snapshot.observedAt,
        score.state,
        score.maintenance,
        score.security,
        status,
        ...(score.allowedHosts ?? []),
        ...(score.capabilities ?? []),
      ]
        .join(" ")
        .toLowerCase();
      return { p, index, score, status };
    })
    .filter((row) =>
      query
        .trim()
        .toLowerCase()
        .split(/ +/)
        .every((token) => row.index.includes(token)),
    )
    .sort((a, b) =>
      order === "date"
        ? b.p.indexedAt.localeCompare(a.p.indexedAt)
        : order === "risk"
          ? ["RED", "AMBER", "UNKNOWN", "GREEN"].indexOf(a.score.state) -
            ["RED", "AMBER", "UNKNOWN", "GREEN"].indexOf(b.score.state)
          : a.p.name.localeCompare(b.p.name),
    );
  return (
    <div className="pt-evidence">
      <label className="pt-select">
        Find a release
        <input
          type="search"
          placeholder="Name, host, capability or status"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <label className="pt-select">
        Order by
        <select value={order} onChange={(e) => sort(e.target.value)}>
          <option value="name">Name</option>
          <option value="date">Recently indexed</option>
          <option value="risk">Review priority</option>
        </select>
      </label>
      <p role="status">
        {packages.length} of {snapshot.packages.length} releases
      </p>
      {!packages.length && (
        <button type="button" onClick={() => search("")}>
          Clear search
        </button>
      )}
      <p className="pt-scope">
        Registry evidence from{" "}
        <time dateTime={snapshot.observedAt}>{utc(snapshot.observedAt)}</time> ·
        Policy {snapshot.policy} · Checked against this build of EmDash{" "}
        {snapshot.host.emdash} / Cloudflare adapter {snapshot.host.cloudflare} /
        Astro {snapshot.host.astro}.
      </p>
      <p>
        These are dated checks on selected releases. “Policy blocked” describes
        this application's review policy, not a claim that a publisher is
        malicious. Missing evidence stays Unknown. No overall secure rating is
        available.
      </p>
      {packages.map(({ p: plugin, status }) => {
        const result = evaluatePlugin(plugin, snapshot, new Date(checkedAt));
        const upstream = `https://plugins.emdashcms.com/plugins/@${plugin.handle ?? plugin.did}/${plugin.slug}`;
        const repository = httpsLink(plugin.repository);
        return (
          <article key={plugin.did + plugin.slug} className="pt-package">
            <div className="pt-package-heading">
              <h2>
                {plugin.name} <span>{plugin.version}</span>
              </h2>
              <strong className={`pt-rating pt-${result.state.toLowerCase()}`}>
                {labels[result.state]}
              </strong>
            </div>
            <p className="pt-identity">
              <code>{plugin.did}</code> / <code>{plugin.slug}</code>
            </p>
            {report && <p>Inventory · {status}</p>}
            <dl className="pt-facts">
              <div>
                <dt>Security / trust</dt>
                <dd>
                  {labels[result.security]} ·{" "}
                  {plugin.advisory?.source === "checked"
                    ? "See the dated findings"
                    : "Advisory coverage unknown"}
                </dd>
              </div>
              <div>
                <dt>Maintenance / compatibility</dt>
                <dd>
                  {labels[result.maintenance]} ·{" "}
                  {result.freshness === "stale"
                    ? "refresh required"
                    : "dated evidence"}
                </dd>
              </div>
              <div>
                <dt>Exact release CID</dt>
                <dd>
                  <code>{plugin.releaseCid}</code>
                </dd>
              </div>
              <div>
                <dt>Profile CID</dt>
                <dd>
                  <code>{plugin.profileCid}</code>
                </dd>
              </div>
              <div>
                <dt>Artifact bytes</dt>
                <dd>
                  {result.digestMatches
                    ? "Inspected SHA-256 matches the observed release checksum"
                    : "Not verified"}
                  . Publisher signatures are verified by EmDash during
                  installation.
                </dd>
              </div>
              <div>
                <dt>Build provenance</dt>
                <dd>
                  {plugin.requireProvenance
                    ? "Required by publisher policy; attestation not independently verified"
                    : "Not required by publisher policy; not independently verified"}
                </dd>
              </div>
              <div>
                <dt>Compatibility</dt>
                <dd>
                  {result.compatible === true
                    ? "Declared range includes the evaluated host"
                    : result.compatible === false
                      ? "Declared range excludes the evaluated host"
                      : "Unknown"}{" "}
                  · <code>{plugin.requires ?? "No EmDash range declared"}</code>
                </dd>
              </div>
              <div>
                <dt>Manifest permissions</dt>
                <dd>
                  {result.capabilities?.join(", ") ??
                    "Unknown — exact release not inspected"}
                </dd>
              </div>
              <div>
                <dt>Outbound hosts</dt>
                <dd>
                  {result.allowedHosts
                    ? result.allowedHosts.length
                      ? result.allowedHosts.join(", ")
                      : "No allowlist in inspected manifest"
                    : "Unknown"}
                </dd>
              </div>
              <div>
                <dt>Record index time</dt>
                <dd>
                  <time dateTime={plugin.indexedAt}>
                    {utc(plugin.indexedAt)}
                  </time>{" "}
                  · not a publish date
                </dd>
              </div>
              <div>
                <dt>Licence and costs</dt>
                <dd>
                  {plugin.license ?? "Licence unknown"}. Current plugin price
                  and Pro terms are unknown. Check hosting and Worker Loader
                  eligibility first.{" "}
                  {plugin.slug === "freeform"
                    ? "Optional AI calls need a separate Anthropic key."
                    : plugin.slug === "emdash-stripe-checkout"
                      ? "Stripe transaction fees apply separately."
                      : "Check any provider charges with the operator."}
                </dd>
              </div>
            </dl>
            <details>
              <summary>
                Why {labels[result.state].toLowerCase()} — evidence and next
                action
              </summary>
              <ul className="pt-reasons">
                {result.reasons.map((reason) => (
                  <li key={reason.code}>
                    <strong>
                      {labels[reason.state]} · <code>{reason.code}</code>
                    </strong>
                    <p>{reason.detail}</p>
                  </li>
                ))}
              </ul>
            </details>
            <div className="pt-links">
              <a href={upstream}>View this package in the official registry</a>
              {repository && (
                <a href={repository}>Publisher's source repository</a>
              )}
            </div>
            <details>
              <summary>Advisories and recovery</summary>
              <p>
                {plugin.advisory?.note ??
                  "No licensed feed connected. Similar WordPress names cannot establish a match."}{" "}
                {plugin.advisory?.checkedAt}
              </p>
              {plugin.advisory?.findings.map((f) => (
                <p key={f.id}>
                  {f.id} · {f.severity} · {f.summary}{" "}
                  {httpsLink(f.url) && (
                    <a href={httpsLink(f.url)!}>View source</a>
                  )}
                </p>
              ))}
              <p>
                Before updating, compare permissions and test the affected pages
                in a separate installation. Disabling can remove features. Keep
                the last working build and its data backup. Use native EmDash
                controls for approved changes and verify the restored pages.
              </p>
              <a href="https://github.com/loftwah/app-composer/issues/1048">
                Security Desk
              </a>{" "}
              ·{" "}
              <a href="https://github.com/loftwah/app-composer/issues/369">
                Installation checks
              </a>
            </details>
            {report &&
              reload &&
              (report.history ? (
                <Review
                  key={reviewTarget(snapshot, plugin)}
                  history={report.history}
                  target={reviewTarget(snapshot, plugin)}
                  reload={reload}
                />
              ) : (
                <p>
                  Review history unavailable. Reload before recording a choice.
                </p>
              ))}
          </article>
        );
      })}
    </div>
  );
}

const comparisonLabels = {
  native: "Native / build-time",
  unknown: "Comparison unavailable",
  stale: "Refresh required",
  "newer-observed": "Newer version observed",
  "same-version": "Same version number",
  "installed-ahead": "Installed version is newer",
};

export function PluginWatch({
  watch,
  changes,
  reviews,
  watchState,
  onChanged,
}: {
  watch: Report["watch"];
  changes: Report["changes"];
  reviews: Report["reviews"];
  watchState: Report["watchState"];
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const moved = changes.filter((change) => change.state !== "unchanged");
  const persisted = watchState.reviews;
  const shown = persisted.length ? persisted : reviews;
  const label = (severity: string) =>
    severity === "block" ? "blocking" : "needs review";
  // The shared Needs attention view links straight to a review row. The row is
  // rendered after the first read, so scroll to it once it exists.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#plugin-trust-")) return;
    const target = document.getElementById(hash.slice(1));
    if (!(target instanceof HTMLElement)) return;
    target.scrollIntoView({ block: "center" });
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }, [shown.length, watchState.enabled, watchState.lastRunAt]);
  async function act(
    body:
      | { action: "watch"; enabled: boolean }
      | { action: "resolve"; key: string },
  ) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch(
        "/_emdash/api/plugins/composer-stacks/pluginTrustWatch",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        },
      );
      if (!response.ok) throw Error("The watch change was refused.");
      onChanged();
    } catch {
      setError(
        "The watch setting was not changed. Reload the current state before retrying; no installation or release action was taken.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="pt-watch" id="plugin-trust-watch">
      <h2>Which evidence informed this review?</h2>
      <p className="pt-scope">
        {watch.latestAt ? (
          <>
            Observed{" "}
            <time dateTime={watch.latestAt}>{utc(watch.latestAt)}</time>
          </>
        ) : (
          "No observation is available"
        )}
        {watch.previousAt ? (
          <>
            {" "}
            · previous{" "}
            <time dateTime={watch.previousAt}>{utc(watch.previousAt)}</time>
          </>
        ) : null}{" "}
        · {watch.retained} retained observation{watch.retained === 1 ? "" : "s"}
        {watch.stale ? " · evidence is stale" : ""} · automatic refresh{" "}
        {!watchState.available
          ? "status unavailable"
          : watch.automatic
            ? "is on"
            : "is off"}{" "}
        · when enabled, every {watch.cadenceHours} hours · owner {watch.owner}.
      </p>
      <p>
        {!watchState.available
          ? "Ratings use the saved baseline. The watch history is unavailable."
          : watchState.latestSnapshotAt
            ? "Ratings use the last complete watch result. Changes compare it with the saved baseline."
            : "Ratings use the saved baseline. There is no newer complete watch result for these plugins."}
        {watch.stale && " Recheck the releases before acting."}
      </p>
      <div className="pt-watch-controls">
        <p className="pt-scope">
          <strong>
            {!watchState.available
              ? "Watch status unavailable."
              : watchState.enabled
                ? "Daily watch is on."
                : "Daily watch is off."}
          </strong>{" "}
          {watchState.lastRunAt ? (
            <>
              Last run{" "}
              <time dateTime={watchState.lastRunAt}>
                {utc(watchState.lastRunAt)}
              </time>{" "}
              · {watchState.state}.
            </>
          ) : watchState.available ? (
            "No automatic run yet."
          ) : null}{" "}
          {watchState.latestSnapshotAt ? (
            <>
              Last successful observation{" "}
              <time dateTime={watchState.latestSnapshotAt}>
                {utc(watchState.latestSnapshotAt)}
              </time>
              .
            </>
          ) : null}{" "}
          {watchState.error ? (
            <>
              The last check failed (<code>{watchState.error}</code>). The
              earlier evidence is still available.
            </>
          ) : null}
        </p>
        <button
          type="button"
          className="pt-watch-action"
          disabled={busy || !watchState.available}
          onClick={() => act({ action: "watch", enabled: !watchState.enabled })}
        >
          {busy
            ? "Saving…"
            : watchState.enabled
              ? "Pause daily watch"
              : "Enable daily watch"}
        </button>
        <p className="small">
          One read-only registry observation per day at 00:00 UTC when enabled.
          It never installs, updates or executes a plugin, and a failure keeps
          the last good evidence while showing the failure state.
        </p>
        {error ? (
          <p className="pt-watch-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {shown.length ? (
        <>
          <p>
            {shown.length} review {shown.length === 1 ? "item" : "items"} raised
            by a real change. Repeated daily checks keep the same key until the
            release changes.
          </p>
          <ul className="pt-watch-review">
            {shown.map((item) => (
              <li
                key={item.key}
                id={"plugin-trust-review-" + reviewAnchor(item.key)}
                data-severity={item.severity}
              >
                <strong>
                  {item.slug} {item.version}
                </strong>{" "}
                · {label(item.severity)} · <code>{item.code}</code>
                <br />
                {item.detail}
                {persisted.length ? (
                  <button
                    type="button"
                    className="pt-review-action"
                    disabled={busy}
                    onClick={() => act({ action: "resolve", key: item.key })}
                  >
                    Mark reviewed
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>No review-worthy change since the previous observation.</p>
      )}
      {moved.length ? (
        <details>
          <summary>See the observed movement</summary>
          <ul>
            {moved.map((change) => (
              <li key={change.did + change.slug}>
                <strong>{change.name}</strong> · {change.state}
                {change.from && change.to && change.from !== change.to
                  ? ` · ${change.from} → ${change.to}`
                  : ""}
                {change.changes.length ? (
                  <ul>
                    {change.changes.map((item) => (
                      <li key={item.code}>
                        <code>{item.code}</code> · {item.detail}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <p className="pt-scope">
        {watch.network} {watch.escalation}
      </p>
    </section>
  );
}

export function PluginInstalledInventory({
  report,
  selectedId,
  onSelect,
}: {
  report: Report;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <section className="pt-inventory" aria-labelledby="plugin-inventory-title">
      <div className="pt-package-heading">
        <h2 id="plugin-inventory-title">All installed plugins</h2>
        <time dateTime={report.checkedAt}>{utc(report.checkedAt)}</time>
      </div>
      <p>
        Select one plugin to review its comparison above. Only a matching
        registry publisher DID and package slug can be compared. Native plugins
        retain their own source and release process.
      </p>
      {!report.inventory.available ? (
        <p role="status">
          Inventory unavailable. This is not evidence of an empty installation.
        </p>
      ) : report.inventory.rows.length ? (
        <>
          <div className="pt-installed-list">
            {report.inventory.rows.map((row) => {
              const comparison = compareInstalledPlugin(
                row,
                report.snapshot,
                new Date(report.checkedAt),
              );
              const current = row.plugin_id === selectedId;
              return (
                <article
                  key={row.plugin_id}
                  className={
                    "pt-installed-row" +
                    (current ? " pt-installed-current" : "")
                  }
                >
                  <div>
                    <h3>{row.plugin_id}</h3>
                    <p>
                      <strong>Installed {row.version}</strong> · {row.status}
                    </p>
                    <p className="pt-identity">
                      {comparisonLabels[comparison.state]}
                    </p>
                  </div>
                  <div>
                    {current ? (
                      <p>
                        <strong>Selected for review above.</strong>
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelect(row.plugin_id)}
                      >
                        Review {row.plugin_id}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {report.inventory.atLimit && (
            <p>Only the first 100 state records are shown.</p>
          )}
        </>
      ) : (
        <p>
          No plugin-state rows returned. Build-time configuration may still
          declare native plugins.
        </p>
      )}
    </section>
  );
}

export function PluginTrustPage() {
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState("");
  const [generation, setGeneration] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setError("");

    void (async () => {
      try {
        const response = await apiFetch(
          "/_emdash/api/plugins/composer-stacks/pluginTrustRead",
          { cache: "no-store", signal: controller.signal },
        );
        const raw = await parseApiResponse<unknown>(
          response,
          "The private Plugin Trust Centre is unavailable. Sign in as an administrator and try again.",
        );
        const parsed = reportSchema.parse(raw);
        if (!controller.signal.aborted) {
          setReport(parsed);
          const requested = new URLSearchParams(window.location.search).get(
            "plugin",
          );
          setSelectedId(
            requested &&
              parsed.inventory.rows.some((row) => row.plugin_id === requested)
              ? requested
              : (parsed.inventory.rows[0]?.plugin_id ?? ""),
          );
        }
      } catch {
        if (!controller.signal.aborted) setReport(undefined);
        if (!controller.signal.aborted)
          setError(
            "The private Plugin Trust Centre could not be loaded. No inventory or current rating is available. Try again or open the official registry.",
          );
      }
    })();
    return () => controller.abort();
  }, [generation]);
  useEffect(() => {
    function sync() {
      if (!report) return;
      const requested = new URLSearchParams(window.location.search).get(
        "plugin",
      );
      setSelectedId(
        requested &&
          report.inventory.rows.some((row) => row.plugin_id === requested)
          ? requested
          : (report.inventory.rows[0]?.plugin_id ?? ""),
      );
    }
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [report]);
  const rows = report?.inventory.available ? report.inventory.rows : [];
  const selected = rows.find((row) => row.plugin_id === selectedId) ?? rows[0];
  const comparison =
    selected && report
      ? compareInstalledPlugin(
          selected,
          report.snapshot,
          new Date(report.checkedAt),
        )
      : null;
  const tone =
    comparison?.state === "stale" || comparison?.state === "newer-observed"
      ? " pt-amber"
      : comparison?.state === "unknown" || comparison?.state === "native"
        ? " pt-unknown"
        : "";
  const owningRepository =
    selected?.source === "config"
      ? "https://github.com/loftwah/app-composer"
      : "/_emdash/admin/plugins-manager";
  const owningLabel =
    selected?.source === "config"
      ? "Review the owning repository"
      : "Open native EmDash records";
  function choosePlugin(id: string) {
    setSelectedId(id);
    const url = new URL(window.location.href);
    url.searchParams.set("plugin", id);
    window.history.pushState(null, "", url);
  }
  return (
    <section
      className="composer-plugin-trust"
      aria-labelledby="plugin-trust-title"
    >
      <header>
        <h1 id="plugin-trust-title">Plugin Trust Centre</h1>
        <p>
          Review an installed plugin, then inspect the dated registry evidence
          behind a decision.
        </p>
        <p>Composer production · administrator review · no installation controls</p>
      </header>
      {!report && !error && (
        <p role="status" data-skeleton="report">
          Loading this site's inventory and curated evidence…
        </p>
      )}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button onClick={() => setGeneration((value) => value + 1)}>
            Try again
          </button>
        </div>
      )}
      {report && selected && comparison && (
        <section className="pt-next" aria-labelledby="pt-next-title">
          <p className="pt-kicker">Installed plugin review</p>
          <div className="pt-package-heading">
            <h2 id="pt-next-title">{selected.plugin_id}</h2>
            <strong className={"pt-rating" + tone}>
              {comparisonLabels[comparison.state]}
            </strong>
          </div>
          <p>
            <strong>Installed {selected.version}</strong> · {selected.status}
          </p>
          <p>{comparison.action}</p>
          {comparison.candidate && (
            <p className="pt-identity">
              Observed registry release:{" "}
              <strong>
                {comparison.candidate.name} {comparison.candidate.version}
              </strong>{" "}
              · {labels[comparison.candidate.rating]}{" "}
              <code>
                {comparison.candidate.did} / {comparison.candidate.slug}
              </code>
            </p>
          )}
          <div className="pt-actions">
            <a className="pt-primary" href={owningRepository}>
              {owningLabel}
            </a>
            {comparison.candidate && (
              <a
                className="pt-secondary"
                href={`https://plugins.emdashcms.com/plugins/@${comparison.candidate.did}/${comparison.candidate.slug}`}
              >
                View the observed registry release
              </a>
            )}
          </div>
          {rows.length > 1 && (
            <label className="pt-select">
              <span>Review another installed plugin</span>
              <select
                value={selected.plugin_id}
                onChange={(event) => choosePlugin(event.target.value)}
              >
                {rows.map((row) => (
                  <option key={row.plugin_id} value={row.plugin_id}>
                    {row.plugin_id} · {row.version}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="pt-context">
            Composer production · read-only inventory · {rows.length}{" "}
            installed {rows.length === 1 ? "plugin" : "plugins"} · inventory
            read{" "}
            <time dateTime={report.checkedAt}>{utc(report.checkedAt)}</time>
          </p>
          <details>
            <summary>What this comparison can and cannot prove</summary>
            <p>
              Read from this site's EmDash state. Only a matching registry
              publisher DID and package slug can be compared. Native plugins
              retain their own source and release process.
            </p>
          </details>
        </section>
      )}
      {report && (
        <>
          <p className="pt-links">
            <a href="https://plugins.emdashcms.com/">
              Open the official EmDash registry
            </a>
            <a href="/plugin-trust">How these checks work</a>
          </p>
          <PluginWatch
            watch={report.watch}
            changes={report.changes}
            reviews={report.reviews}
            watchState={report.watchState}
            onChanged={() => setGeneration((value) => value + 1)}
          />
          <PluginInstalledInventory
            report={report}
            selectedId={selected?.plugin_id ?? ""}
            onSelect={choosePlugin}
          />
          <h2 className="pt-curated-title">Observed registry releases</h2>
          <p>
            These selected releases are dated observations, not a live
            latest-version feed or an upgrade recommendation.
          </p>
          <PluginTrustEvidence
            report={report}
            reload={() => setGeneration((v) => v + 1)}
            snapshot={report.snapshot}
            checkedAt={report.checkedAt}
          />
          <section className="pt-installation">
            <h2>Installation on this site remains unqualified</h2>
            <p>
              This Composer build has no registry configuration, sandbox runner
              or LOADER binding. Workers Paid / Dynamic Workers entitlement and
              Cloudflare lifecycle qualification remain required. This page
              cannot install, update, enable, disable or uninstall anything.
            </p>
            <p>
              Use{" "}
              <code>
                node scripts/plugin-readiness.mjs --environment production
                --json
              </code>{" "}
              in the selected source checkout for the offline configuration
              report. It makes no provider calls.
            </p>
            <p>
              A separate local Node/workerd run installed Publish Check, changed
              its settings, disabled/re-enabled it, updated it and recovered its
              settings after reinstall. That proves the local native API
              lifecycle; it does not qualify this Cloudflare installation.{" "}
              <a href="https://github.com/loftwah/app-composer/blob/main/docs/evidence/plugin-native-lifecycle-20261025.md">
                Read the local lifecycle receipt
              </a>
              .
            </p>
            <a href="https://docs.emdashcms.com/plugins/installing/">
              EmDash's installation guide
            </a>
          </section>
        </>
      )}
    </section>
  );
}
