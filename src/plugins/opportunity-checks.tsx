import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import type { CheckAction, CheckReport } from "../lib/opportunity-checks";
const date = (at: number) =>
  new Date(at).toISOString().slice(0, 16).replace("T", " ") + " UTC";
const labels: Record<string, string> = {
  matched: "Reviewed phrases present",
  review: "Check missing phrases",
  unavailable: "Couldn’t verify",
  policy: "Review access rules",
  interrupted: "Check interrupted",
  unread: "No checks yet",
};
export function SourceChecks({ choose }: { choose?: (id: string) => void }) {
  const [report, setReport] = useState<CheckReport>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function load(command?: CheckAction) {
    if (busy) return;
    const request = ++generation.current;
    setBusy(true);
    setProblem(false);
    try {
      const response = await apiFetch(
        "/_emdash/api/plugins/composer-decisions/" +
          (command ? "opportunity-control" : "opportunity-checks"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(command ?? {}),
          cache: "no-store",
        },
      );
      const next = await parseApiResponse<CheckReport>(
        response,
        "Source checks unavailable.",
      );
      if (request === generation.current) setReport(next);
    } catch {
      if (request !== generation.current) return;
      setReport(undefined);
      setProblem(true);
    } finally {
      if (request === generation.current) setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !report) void load();
      }}
    >
      <summary>Official source checks</summary>
      <p>
        These two pages have reviewed access rules. Each check reads the site’s
        crawler rules first and stops if they change. The directory’s
        verification dates stay put until an editor reviews a correction.
      </p>
      <button type="button" disabled={busy} onClick={() => void load()}>
        Refresh receipts
      </button>
      {busy && <p role="status">Checking…</p>}
      {problem && (
        <p role="alert">
          Couldn’t confirm the current state. Refresh receipts before trying
          again.
        </p>
      )}
      {report && (
        <p>
          Shared across administrators. No model calls or token charges. One
          check per page every 24 hours. Failures wait at least six hours.
        </p>
      )}
      {report?.items.map((item) => {
        const command = (action: CheckAction["action"]) =>
          void load({
            action,
            id: item.id,
            policy: item.policy,
            version: item.version,
          });
        const latest = item.history[0];
        return (
          <section key={item.id} aria-label={item.title}>
            <h3>{item.title}</h3>
            <p>
              <strong>{labels[item.state]}</strong> ·{" "}
              {item.running
                ? "In progress"
                : item.stale
                  ? "No fresh receipt"
                  : "Recent receipt"}{" "}
              ·{" "}
              {item.enabled
                ? !item.scheduleBlocked
                  ? "Daily checks on"
                  : "Daily checks blocked"
                : "Daily checks paused"}
            </p>
            <p>
              <a href={item.source} target="_blank" rel="noreferrer">
                Open official page
              </a>{" "}
              ·{" "}
              <a href={item.terms} target="_blank" rel="noreferrer">
                Site terms
              </a>
            </p>
            <p>
              Listed as {item.status} · Source verified {item.verifiedOn}
              {item.publicNeedsRecheck ? " · Needs editorial recheck" : ""}
            </p>
            {item.scheduleBlocked && (
              <p>
                Pause this schedule. Review the access rules and your
                administrator permissions before enabling it again.
              </p>
            )}
            {item.readAt && (
              <p>
                Last successful read {date(item.readAt)}.{" "}
                {latest?.change === "changed" &&
                  "Page text changed. Check the wording before you propose a correction."}
              </p>
            )}
            {latest?.missing.length > 0 && (
              <p>
                Couldn’t find{" "}
                {latest.missing.map((v) => "“" + v + "”").join(", ")}. Check the
                full page before deciding what changed.
              </p>
            )}
            <p>
              {!item.allowed
                ? "Access or editorial rules need review. Checks cannot run."
                : item.canCheck
                  ? "Ready to check."
                  : "Next eligible check " + date(item.nextAt) + "."}{" "}
              Access review due {date(item.reviewBy)}.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <button
                type="button"
                disabled={busy || !item.canCheck}
                onClick={() => command("check")}
              >
                Check now
              </button>
              <button
                type="button"
                disabled={busy || (!item.enabled && !item.allowed)}
                onClick={() => {
                  if (item.enabled) command("pause");
                  else if (
                    confirm(
                      "Check " +
                        item.title +
                        " daily for all administrators until the access review? Each check can make two public requests. No publication or contact.",
                    )
                  )
                    command("enable");
                }}
              >
                {item.enabled ? "Pause daily checks" : "Enable daily checks"}
              </button>
              {choose && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    choose(item.id);
                    e.currentTarget.closest("details")?.removeAttribute("open");
                    document
                      .querySelector<HTMLSelectElement>(
                        ".decision-author form select",
                      )
                      ?.focus();
                  }}
                >
                  Review listing
                </button>
              )}
            </div>
            {!!item.history.length && (
              <details>
                <summary>Recent receipts ({item.history.length})</summary>
                {item.history.map((r) => (
                  <p key={r.at}>
                    {date(r.at)} · {r.mode} · {labels[r.state]}
                    {r.recovered ? " · Recovered" : ""}
                    <br />
                    Rules {r.robotsStatus || "unavailable"} · Page{" "}
                    {r.status || "unavailable"} · Text {r.change} · {r.requests}{" "}
                    requests · {r.bytes} bytes · {r.elapsedMs} ms
                    {r.savedBytes
                      ? " · About " + r.savedBytes + " bytes avoided"
                      : ""}
                    {r.missing.length
                      ? " · Missing " + r.missing.join(", ")
                      : ""}
                  </p>
                ))}
                {item.hash && (
                  <p>
                    Normalised text SHA-256{" "}
                    <code style={{ overflowWrap: "anywhere" }}>
                      {item.hash}
                    </code>
                  </p>
                )}
              </details>
            )}
          </section>
        );
      })}
    </details>
  );
}
