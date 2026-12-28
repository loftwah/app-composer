import { call } from "./stacks/api";
import { reviewSelection } from "../lib/maintenance-review";
import { Review } from "./maintenance/review";
import "../styles/loading.css";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { maintenanceCall } from "./maintenance/api";
import type {
  MaintenanceWorkspace,
  MaintenanceStack,
  MaintenanceCheck,
  PortableGuestbook,
} from "./maintenance/protocol";
import { workspaceSelection } from "./stacks/workspace-scope";
import "./maintenance-page.css";

export function MaintenancePage() {
  const search = useLocation({ select: (location) => location.searchStr });
  return <Maintenance key={search} search={search} />;
}
const labels = {
  matched: "Matched at check",
  stale: "Saved confirmation differs",
  unavailable: "Not verified",
  pending: "App change needs checking",
};
const fiveMinutes = 300000;
export function Maintenance({ search }: { search: string }) {
  const [workspace, setWorkspace] = useState<MaintenanceWorkspace>();
  const [stacks, setStacks] = useState<MaintenanceStack[]>([]);
  const [stackId, setStackId] = useState("");
  const [instanceId, setInstanceId] = useState("");
  const [check, setCheck] = useState<MaintenanceCheck>();
  const [file, setFile] = useState<PortableGuestbook>();
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [invalidScope, setInvalidScope] = useState(false);
  const [recovery, setRecovery] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const request = useRef(0),
    pending = useRef(false),
    live = useRef(true);
  const [linked, setLinked] = useState<ReturnType<typeof reviewSelection>>();
  const selection = useRef<string | undefined>(undefined);
  const stack = stacks.find((value) => value.id === stackId);
  const instance = stack?.instances.find((value) => value.id === instanceId);
  const stale = check
    ? now - Date.parse(check.checkedAt) >= fiveMinutes
    : false;
  const canRefresh =
    workspace &&
    workspace.role !== "viewer" &&
    stack &&
    stack.status !== "archived" &&
    instance?.resource &&
    !instance.shared &&
    stack.instances.filter((i) => i.app === "guestbook").length === 1 &&
    check &&
    check.resource === instance.resource &&
    check.stack === stack.id &&
    check.revision === stack.revision &&
    check.instance === instance.id &&
    !stale &&
    (check.outcome === "pending" || check.outcome === "stale");
  const run = async (
    action: "list" | "check" | "export" | "reconcile",
    fields: Record<string, string> = {},
  ) => {
    if (pending.current || invalidScope) return;
    pending.current = true;
    const epoch = ++request.current;
    setBusy(true);
    setError("");
    if (action !== "export") {
      setRecovery("");
      setCheck(undefined);
      setFile(undefined);
    }
    try {
      if (action === "reconcile") {
        if (
          !canRefresh ||
          Date.now() - Date.parse(check.checkedAt) >= fiveMinutes
        )
          throw Error(
            "Check the connection again before refreshing the saved confirmation.",
          );
        const reply = await call("reconcileResources", {
          workspace: workspace.id,
          stack: stack.id,
          expectedRevision: stack.revision,
        });
        if (!live.current || request.current !== epoch) return;
        if (
          reply.stack?.id !== stack.id ||
          !reply.publicationUnchanged ||
          !reply.resources?.some(
            (b) =>
              !b.shared &&
              b.instance === instance.id &&
              b.resource === instance.resource,
          ) ||
          !["applied", "unchanged"].includes(reply.outcome ?? "") ||
          reply.problems?.length
        )
          throw Error(
            "The app did not confirm every step. Check the operation in Creator stacks.",
          );
        const revision = reply.stack.revision;
        fields = { ...fields, expectedRevision: String(revision) };
        setStacks((prev) =>
          prev.map((s) => (s.id === stack.id ? { ...s, revision } : s)),
        );
      }
      const result = await maintenanceCall(
        action === "reconcile" ? "check" : action,
        {
          ...(selection.current ? { workspace: selection.current } : {}),
          ...fields,
        },
      );
      if (!live.current || request.current !== epoch) return;
      selection.current = result.workspace!.id;
      setWorkspace(result.workspace);
      if (action === "list") {
        const next = result.stacks ?? [];
        const requested = reviewSelection(search);
        if (requested) {
          const picked = next.find(
            (s) => s.id === requested.stack && s.status !== "archived",
          );
          const child = picked?.instances.find(
            (i) =>
              i.id === requested.instance &&
              i.app === "guestbook" &&
              i.resource === requested.resource,
          );
          if (!picked || !child)
            throw Error(
              "This Guestbook is no longer attached to that stack. Return to Workspace home to check the saved records.",
            );
          setLinked(requested);
          setStacks([picked]);
          setStackId(picked.id);
          setInstanceId(child.id);
          setLoaded(true);
          return;
        }
        setStacks(next);
        setLoaded(true);
        const chosen =
          next.find((value) => value.id === stackId) ??
          next.find(
            (value) =>
              value.status !== "archived" &&
              value.instances.some(
                (item) => item.app === "guestbook" && item.resource,
              ),
          ) ??
          next[0];
        setStackId(chosen?.id ?? "");
        setInstanceId(
          chosen?.instances.find((value) => value.id === instanceId)?.id ??
            chosen?.instances.find(
              (item) => item.app === "guestbook" && item.resource,
            )?.id ??
            chosen?.instances[0]?.id ??
            "",
        );
      } else if (action !== "export") {
        setCheck(result.check);
        if (action === "reconcile")
          setRecovery(
            result.check?.outcome === "matched"
              ? "Saved confirmation checked against Guestbook. The draft and publication stayed unchanged."
              : "The app and saved confirmation still need checking.",
          );
      } else setFile(result.portable);
      setNow(Date.now());
    } catch (cause) {
      if (live.current && request.current === epoch) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Maintenance could not be confirmed.",
        );
        if (action === "list") {
          setStacks([]);
          setLoaded(false);
          setStackId("");
          setInstanceId("");
        }
        if (action !== "list") {
          setRecovery("");
          setCheck(undefined);
          setFile(undefined);
        }
      }
    } finally {
      if (live.current && request.current === epoch) {
        pending.current = false;
        setBusy(false);
      }
    }
  };
  useEffect(() => {
    live.current = true;
    try {
      selection.current = workspaceSelection(search);
      reviewSelection(search);
      void run("list");
    } catch (cause) {
      setInvalidScope(true);
      setError(
        cause instanceof Error
          ? cause.message
          : "This workspace selection is invalid.",
      );
    }
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => {
      live.current = false;
      pending.current = false;
      request.current++;
      window.clearInterval(timer);
    };
  }, []);
  const fields =
    stack && instance
      ? {
          ...(instance.resource ? { expectedResource: instance.resource } : {}),
          ...(linked ? { expectedEnvironment: linked.environment } : {}),
          stack: stack.id,
          instance: instance.id,
          expectedRevision: String(stack.revision),
        }
      : undefined;
  const selectStack = (value: string) => {
    setStackId(value);
    const options = stacks.find((entry) => entry.id === value)?.instances;
    setInstanceId(
      options?.find((item) => item.app === "guestbook" && item.resource)?.id ??
        options?.[0]?.id ??
        "",
    );
    setCheck(undefined);
    setFile(undefined);
    setError("");
  };
  const download = () => {
    if (
      !file ||
      !workspace ||
      file.source.workspace !== workspace.id ||
      file.source.resource !== instance?.resource
    )
      return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(file, null, 2) + "\n"], {
        type: "application/json",
      }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "guestbook-approved-" + file.source.resource + ".json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };
  return (
    <section className="composer-admin ca-maintenance">
      <header>
        <p className="ca-kicker">Workspace maintenance</p>
        <h1>Check a Guestbook connection</h1>
        <p>
          Compare saved settings with the running app before exporting approved
          contributions. The check leaves your draft and publication unchanged.
        </p>
      </header>
      <p
        role="status"
        aria-live="polite"
        data-skeleton={busy && !workspace ? "report" : undefined}
      >
        {busy
          ? "Checking the selected workspace…"
          : workspace
            ? `${workspace.name} · ${workspace.role}`
            : "Workspace has not been confirmed."}
      </p>
      {error && (
        <div className="ca-maintenance-error" role="alert">
          <p>{error}</p>
          <p>
            Refresh saved apps before retrying. A lost response can hide a
            completed change.
          </p>
        </div>
      )}
      <div className="ca-maintenance-actions">
        <button
          type="button"
          disabled={busy || invalidScope}
          onClick={() => void run("list")}
        >
          Refresh saved apps
        </button>
        {workspace && linked && (
          <a
            href={
              "/_emdash/admin/plugins/composer-stacks/overview?" +
              new URLSearchParams({
                workspace: workspace.id,
                app: "guestbook",
                environment: linked.environment,
                resource: linked.resource,
              })
            }
          >
            Back to Workspace home
          </a>
        )}
        {workspace && (
          <a
            href={`/_emdash/admin/plugins/composer-stacks/stacks?workspace=${workspace.id}${stack ? "&stack=" + stack.id : ""}`}
          >
            Open Creator stacks
          </a>
        )}
      </div>
      {loaded && stacks.length === 0 && (
        <p>
          No saved stacks in this workspace. Create one in Creator stacks, then
          apply its saved Guestbook configuration.
        </p>
      )}
      {stacks.length > 0 && (
        <div className="ca-form ca-maintenance-selection">
          <label>
            Saved stack
            <select
              value={stackId}
              disabled={busy || !!linked}
              onChange={(event) => selectStack(event.target.value)}
            >
              {stacks.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} · revision {entry.revision}
                  {entry.status === "archived" ? " · archived" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            App instance
            <select
              value={instanceId}
              disabled={busy || !!linked || !stack?.instances.length}
              onChange={(event) => {
                setInstanceId(event.target.value);
                setRecovery("");
                setCheck(undefined);
                setFile(undefined);
                setError("");
              }}
            >
              {stack?.instances.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={
              busy ||
              stack?.status === "archived" ||
              !fields ||
              instance?.app !== "guestbook" ||
              !instance.resource
            }
            onClick={() => fields && void run("check", fields)}
          >
            Check current connection
          </button>
        </div>
      )}
      {stack && !stack.instances.length && (
        <p>This stack has no app instances.</p>
      )}
      {stack?.status === "archived" ? (
        <p>
          This stack is archived. Choose an active stack to check its
          connection.
        </p>
      ) : (
        instance && (
          <p>
            {instance.app !== "guestbook" ? (
              "This export is available for Guestbook only."
            ) : !instance.resource ? (
              "This saved Guestbook has not had its app resource applied yet."
            ) : (
              <>
                {instance.label} ·{" "}
                {instance.shared
                  ? "Shared with another instance"
                  : "Owned by this instance"}{" "}
                ·{" "}
                {check
                  ? stale
                    ? "Check is out of date"
                    : labels[check.outcome]
                  : instance.state === "ready"
                    ? "Applied · not checked here"
                    : instance.state === "unknown" ||
                        instance.state === "reserved"
                      ? "Pending app confirmation"
                      : instance.state === "refused"
                        ? "App change refused"
                        : "Not applied"}
              </>
            )}
          </p>
        )
      )}
      {check && (
        <article className="ca-maintenance-check" aria-label="Connection check">
          <h2>
            {stale ? "Check is older than five minutes" : labels[check.outcome]}
          </h2>
          {check.actual && check.expected.version !== check.actual.version && (
            <p>
              Resource version <strong>{check.expected.version}</strong> in
              Composer · <strong>{check.actual.version}</strong> in Guestbook.
              {check.expected.configuration &&
                check.actual.configuration &&
                check.expected.configuration.digest ===
                  check.actual.configuration.digest &&
                " The settings match."}
            </p>
          )}
          {check.actual?.configuration &&
            check.actual.configuration.source !== check.actual.source && (
              <p>
                Guestbook runs <code>{check.actual.source.slice(0, 8)}</code>.
                Its active settings were confirmed on{" "}
                <code>{check.actual.configuration.source.slice(0, 8)}</code>.
                Checking the connection leaves that history intact.
              </p>
            )}
          <p>{check.message}</p>
          <p>
            Checked{" "}
            <time dateTime={check.checkedAt}>
              {new Date(check.checkedAt).toLocaleString()}
            </time>
            . This records what matched at that time; it does not guarantee the
            connection is still working.
          </p>
          {stale && (
            <p>
              Check again before relying on this result or preparing another
              export.
            </p>
          )}
          {recovery && <p role="status">{recovery}</p>}
          {canRefresh && fields && (
            <div>
              <p>
                Look up any outstanding operation and refresh Composer’s record
                of this visitor book. This can advance the stack revision. It
                leaves the draft, published page and contributions alone.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      "Refresh the saved confirmation for " +
                        stack.name +
                        " / " +
                        instance.label +
                        "? No submission will be repeated.",
                    )
                  )
                    void run("reconcile", fields);
                }}
              >
                Refresh saved confirmation
              </button>
            </div>
          )}
          {workspace?.role === "owner" && !stale && fields && !busy && (
            <Review
              key={check.checkedAt}
              workspace={workspace.id}
              check={check}
              recheck={async () => {
                const result = await maintenanceCall("check", {
                  workspace: workspace.id,
                  ...fields,
                });
                return result.workspace?.role === "owner"
                  ? result.check
                  : undefined;
              }}
            />
          )}
          <details className="ca-disclosure ca-maintenance-identity">
            <summary>Connection details and what was checked</summary>
            <p>
              Saved resource <code>{check.resource}</code>
            </p>
            <div className="ca-maintenance-table">
              <table>
                <caption>Exact connection identity at this check</caption>
                <thead>
                  <tr>
                    <th scope="col">Identity</th>
                    <th scope="col">Saved / expected</th>
                    <th scope="col">Observed</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      "source",
                      "account",
                      "environment",
                      "target",
                      "version",
                    ] as const
                  ).map((key) => (
                    <tr key={key}>
                      <th scope="row">
                        {key === "source"
                          ? "App source"
                          : key === "version"
                            ? "Resource version"
                            : key}
                      </th>
                      <td>
                        <code>{check.expected[key]}</code>
                      </td>
                      <td>
                        {check.actual ? (
                          <code>{check.actual[key]}</code>
                        ) : (
                          "Not verified"
                        )}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">Configuration revision</th>
                    <td>
                      {check.expected.configuration?.revision ??
                        "None confirmed"}
                    </td>
                    <td>
                      {check.actual?.configuration?.revision ?? "Not verified"}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Configuration digest</th>
                    <td>
                      <code>
                        {check.expected.configuration?.digest ??
                          "None confirmed"}
                      </code>
                    </td>
                    <td>
                      <code>
                        {check.actual?.configuration?.digest ?? "Not verified"}
                      </code>
                    </td>
                  </tr>
                  <tr>
                    <th scope="row">Configuration source</th>
                    <td>
                      <code>
                        {check.expected.configuration?.source ??
                          "None confirmed"}
                      </code>
                    </td>
                    <td>
                      <code>
                        {check.actual?.configuration?.source ?? "Not verified"}
                      </code>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            {check.actual && (
              <p>
                Current app controls:{" "}
                {check.actual.visible ? "visible" : "private"}, submissions{" "}
                {check.actual.paused ? "paused" : "not paused"}. Individual
                contribution approval still applies.
              </p>
            )}
            <dl className="ca-maintenance-coverage">
              <div>
                <dt>Worker deployment ID</dt>
                <dd>Not available from this app</dd>
              </div>
              <div>
                <dt>Media coverage</dt>
                <dd>Not checked by this connection check</dd>
              </div>
              <div>
                <dt>Metrics and costs</dt>
                <dd>
                  Not available here; this check does not guarantee budget or
                  capacity
                </dd>
              </div>
            </dl>
          </details>
        </article>
      )}
      <article
        className="ca-maintenance-portable"
        aria-label="Approved content portability"
      >
        <h2>Prepare your file</h2>
        <p>
          The file can include the active Guestbook settings and up to eight
          original approved contributions with verified PNGs. It lists what is
          included. Private items, global owner photos, other apps and
          credentials are excluded.
        </p>
        <p>
          To restore this file, the original source must still be live and new
          private identities are required. Revocations at the source still
          apply. This is not a complete backup or an offline recovery file.
          Rolling back code does not restore app data or media.
        </p>
        {workspace?.role === "viewer" && (
          <p>
            Private app exports require an owner or editor. Your viewer access
            can check connection metadata and export stack configuration from
            Creator stacks.
          </p>
        )}
        {check && !check.portabilitySupported && (
          <p>
            The saved app version has not confirmed support for this
            approved-content export.
          </p>
        )}
        <button
          type="button"
          disabled={
            busy ||
            !fields ||
            workspace?.role === "viewer" ||
            !check ||
            check.outcome !== "matched" ||
            stale ||
            !check.portabilitySupported
          }
          onClick={() => fields && void run("export", fields)}
        >
          Prepare approved-content file
        </button>
        {file && (
          <div role="status">
            <p>
              {file.coverage.included} of {file.coverage.approvedOriginals}{" "}
              eligible original approved contributions included.{" "}
              {file.coverage.complete
                ? "All eligible original approved contributions in this selection are included."
                : "Some contributions or media are not included."}
            </p>
            <p>
              Exported{" "}
              <time dateTime={file.exportedAt}>
                {new Date(file.exportedAt).toLocaleString()}
              </time>
              . {file.rights}
            </p>
            <button type="button" onClick={download}>
              Download approved-content JSON
            </button>
          </div>
        )}
      </article>
    </section>
  );
}
