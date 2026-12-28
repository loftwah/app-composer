import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  invitationCapture,
  currentCapture,
  supportReport,
  reportDigest,
  type SupportReport,
} from "../lib/invitation-report";
import type { InventoryResource } from "../lib/resource-inventory-contract";

export function InvitationCheck({
  workspace,
  resource,
  source,
}: {
  workspace: string;
  resource: InventoryResource;
  source: string;
}) {
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ report: SupportReport; hash: string }>();
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timeout = window.setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(saved.report.observedAt) + 600000 - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [saved]);
  async function check() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setSaved(undefined);
    setExpired(false);
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({
        action: "diagnose",
        workspace,
        resource: resource.id,
      });
      const response = await apiFetch(
        "/_emdash/api/plugins/composer-stacks/resourcesRead?" + params,
        {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(20000),
          ]),
        },
      );
      const raw = await parseApiResponse<{ ok: boolean; report: unknown }>(
        response,
        "Invitation check unavailable.",
      );
      if (!raw.ok) throw Error();
      const report = supportReport(invitationCapture.parse(raw.report));
      const scope = report.scope;
      if (
        !currentCapture(report) ||
        scope.resource !== resource.id ||
        scope.workspace !== workspace ||
        scope.source !== source ||
        scope.target !== resource.target ||
        scope.account !== resource.account ||
        scope.environment !== resource.environment
      )
        throw Error();
      if (report.resourceVersion !== resource.version) {
        setError(
          "This invitation could not be checked. Composer has version " +
            resource.version +
            " and Guestbook reports " +
            report.resourceVersion +
            ". In Creator stacks, choose Check app operation, then refresh App resources.",
        );
        return;
      }
      const hash = await reportDigest(report);
      if (!controller.signal.aborted) setSaved({ report, hash });
    } catch {
      if (controller.signal.aborted) return;
      setError(
        "This invitation could not be checked. Refresh App resources and confirm your owner access and the connected app version.",
      );
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  const report = saved?.report;
  return (
    <div className="ri-callout">
      <button
        type="button"
        disabled={busy}
        onClick={check}
        aria-label={"Check invitation for Guestbook " + resource.id.slice(0, 8)}
      >
        {busy ? "Checking…" : "Check invitation"}
      </button>
      <p role="status">
        {error ||
          (report
            ? report.finding
            : "Read the current invitation and queue without opening messages or photos.")}
      </p>
      {report && saved && (
        <>
          <p>
            Pending review {report.pending} of {report.limits.pending} · Stored{" "}
            {report.stored} of {report.limits.stored}
          </p>
          <p>{report.limitsOfCheck}</p>
          <p>
            Checked {new Date(report.observedAt).toUTCString()} · App{" "}
            <code>{report.scope.source.slice(0, 8)}</code> · Active
            configuration {report.configuration ?? "none"}
          </p>
          <p>
            Check ID <code>{report.capture}</code>
          </p>
          {expired ? (
            <p role="status">
              This report is over ten minutes old. Check again before sharing
              it.
            </p>
          ) : (
            <>
              <p>
                Keep this file private. It includes workspace and account IDs,
                counts and the steps to repeat the check.
              </p>
              <a
                href={
                  "data:application/json;charset=utf-8," +
                  encodeURIComponent(JSON.stringify(report))
                }
                download={"guestbook-" + report.capture + ".json"}
                onClick={(e) => {
                  if (!currentCapture(report)) {
                    e.preventDefault();
                    setExpired(true);
                  }
                }}
              >
                Download support report
              </a>
              <details>
                <summary>Check the file with a local agent</summary>
                <p>
                  Run the Guestbook support reader in your Composer checkout
                  with the downloaded file and this SHA-256. It can only read
                  that saved check.
                </p>
                <code>
                  node scripts/guestbook-support-mcp.mjs guestbook-
                  {report.capture}.json {saved.hash}
                </code>
              </details>
            </>
          )}
        </>
      )}
    </div>
  );
}
