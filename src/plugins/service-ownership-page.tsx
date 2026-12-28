import { useEffect, useState, useRef, type CSSProperties } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  serviceDependencies,
  serviceCatalogue,
  serviceAssignment,
  type ServiceCatalogue,
} from "../lib/service-ownership-contract";
import { OwnershipIncident } from "./ownership-incident";
import { confirmWorkspace } from "./stacks/workspace-scope";

type Service = ServiceCatalogue["services"][number];
type Assignment = NonNullable<Service["assignment"]>;
const labels: Record<Service["status"], string> = {
  individual: "Individual owner",
  current: "Assigned",
  orphan: "Needs owner",
  conflict: "Needs review",
  disconnected: "Disconnected",
  retired: "Retired",
};
const names: Record<keyof Assignment, string> = {
  primary: "Accountable owner",
  deputy: "Deputy",
  team: "Maintaining team",
  escalation: "Escalation contact",
  purpose: "Purpose",
  criticality: "Criticality",
  costCentre: "Cost centre",
  sensitivity: "Data sensitivity",
  runbook: "Runbook URL",
  dependencies: "Depends on",
  uncertainty: "Unconfirmed dependencies",
  handover: "Contacts copied from",
  lifecycle: "Service status",
};
const field: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  minWidth: 0,
  minHeight: 44,
  padding: "8px 10px",
  border: "1px solid var(--ri-rule)",
  borderRadius: 5,
  fontSize: 16,
  color: "var(--ri-ink)",
  background: "var(--ri-surface)",
};
const grid: CSSProperties = {
  display: "grid",
  gap: 14,
  gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 210px),1fr))",
  margin: "16px 0",
};
const actions: CSSProperties = {
  display: "flex",
  gap: 10,
  alignItems: "center",
  flexWrap: "wrap",
};
const endpoint = "/_emdash/api/plugins/composer-stacks/serviceOwnership";
const sources = {
  resource: "Resource inventory",
  grant: "Agent grant",
  stack: "Stack publication",
  workflow: "Workflow settings",
};
const serviceName = (s: Service) =>
  s.source === "stack"
    ? ["Stack", s.app].join(" · ")
    : s.source === "resource"
      ? [s.app, s.bindings[0], s.environment, s.id.slice("resource:".length)]
          .filter(Boolean)
          .join(" · ")
      : [s.app, s.target, s.environment].join(" · ");
function member(c: ServiceCatalogue, id?: string | null) {
  if (!id) return "Not assigned";
  const found = c.members.find((m) => m.id === id);
  return found
    ? (found.id === c.viewerId ? "You" : found.name) + " (" + found.role + ")"
    : "Former or unavailable member";
}
function describe(c: ServiceCatalogue, a: Assignment, key: keyof Assignment) {
  if (key === "primary" || key === "deputy") return member(c, a[key]);
  if (key === "handover") {
    const from = a.handover;
    if (!from) return "Direct assignment";
    const origin = c.services.find((row) => row.id === from.id);
    return (
      (origin?.evidence === from.evidence
        ? serviceName(origin) + " · " + (origin.account || "Account unknown")
        : from.id + " · prior target") +
      " · revision " +
      from.version
    );
  }
  if (key === "dependencies")
    return (
      a.dependencies
        .map((id) => {
          const s = c.services.find((s) => s.id === id);
          return s ? serviceName(s) : "Unavailable service";
        })
        .join(", ") || "None recorded"
    );
  return a[key] || "Not recorded";
}
function safeLink(raw?: string) {
  if (!raw) return;
  try {
    const u = new URL(raw);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash
    )
      return u.href;
  } catch {
    /* Plain escalation references remain text. */
  }
}

type Draft = {
  workspace: string;
  viewerId: string;
  accessRevision: number;
  id: string;
  evidence: string;
  assignment: Assignment;
  reason: string;
};

export function ServiceOwnership({ workspace }: { workspace: string }) {
  const [data, setData] = useState<ServiceCatalogue>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [environment, setEnvironment] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  // A failed save is recoverable only in this mounted workspace. Nothing is persisted.
  const [draft, setDraft] = useState<Draft>();
  const pending = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const admin = "/_emdash/admin/plugins/composer-stacks/";
  async function request(change?: {
    service: Service;
    assignment: Assignment;
    reason: string;
  }) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage("");
    setError("");
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await apiFetch(
        endpoint +
          (change
            ? "Change"
            : "Read?" + new URLSearchParams({ action: "list", workspace })),
        {
          cache: "no-store",
          signal: controller.signal,
          ...(change
            ? {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "assign",
                  workspace,
                  accessRevision: data?.accessRevision,
                  id: change.service.id,
                  version: change.service.version,
                  evidence: change.service.evidence,
                  assignment: change.assignment,
                  reason: change.reason,
                }),
              }
            : {}),
        },
      );
      const raw = await parseApiResponse<unknown>(
        response,
        "Service ownership is unavailable.",
      );
      if (pending.current !== controller) return;
      const result = serviceCatalogue.parse(raw);
      confirmWorkspace(workspace, result.workspace);
      if (
        change &&
        !result.services.some(
          (s) =>
            s.id === change.service.id &&
            s.version === change.service.version + 1 &&
            JSON.stringify(s.assignment) === JSON.stringify(change.assignment),
        )
      )
        throw Error();
      if (change) setDraft(undefined);
      else if (draft) {
        const same =
          result.role === "owner" &&
          result.workspace === draft.workspace &&
          result.viewerId === draft.viewerId &&
          result.accessRevision === draft.accessRevision &&
          result.services.some(
            (s) =>
              s.id === draft.id &&
              s.evidence === draft.evidence &&
              s.state !== "removed",
          );
        if (same) setSelected(draft.id);
        else setDraft(undefined);
      }
      setData(result);
      setEditing(false);
      if (change) {
        setMessage("Ownership saved. Access stays the same.");
        title.current?.focus();
      }
    } catch {
      if (pending.current === controller) {
        if (change && data?.role === "owner")
          setDraft({
            workspace,
            viewerId: data.viewerId,
            accessRevision: data.accessRevision,
            id: change.service.id,
            evidence: change.service.evidence,
            assignment: change.assignment,
            reason: change.reason,
          });
        setData(undefined);
        setEditing(false);
        setSelected("");
        setError(
          change
            ? "Could not confirm the assignment. Refresh ownership and check the latest record before trying again."
            : "Could not load service ownership. Check your workspace access and try again.",
        );
      }
    } finally {
      clearTimeout(timer);
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    void request();
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [workspace]);
  useEffect(() => {
    if (location.hash === "#service-ownership") {
      setExpanded(true);
      title.current?.focus({ preventScroll: true });
      title.current?.scrollIntoView({ block: "start" });
    }
  }, [workspace]);
  const rows = data?.services ?? [];
  const current = rows.find((s) => s.id === selected);
  const matches = rows.filter(
    (s) =>
      (!status || s.status === status) &&
      (!source || s.source === source) &&
      (!environment || s.environment === environment) &&
      (!query.trim() ||
        [
          serviceName(s),
          s.account,
          s.kind,
          s.assignment?.team,
          member(data!, s.assignment?.primary),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase())),
  );
  const needs = rows.filter(
    (s) =>
      s.status === "orphan" ||
      s.status === "conflict" ||
      s.status === "disconnected",
  ).length;
  function open(id: string) {
    setSelected(id);
    setExpanded(true);
    setMessage("");
    title.current?.focus();
  }
  return (
    <section
      id="service-ownership"
      aria-labelledby="service-title"
      style={{
        overflowWrap: "anywhere",
        paddingBottom: 20,
        borderBottom: "1px solid var(--ri-rule)",
      }}
    >
      <div className="ri-heading">
        <h2 ref={title} tabIndex={-1} id="service-title">
          Service ownership
        </h2>
        <button
          type="button"
          disabled={busy || editing}
          onClick={() => void request()}
        >
          Refresh ownership
        </button>
      </div>
      <div role="status" className="ri-muted">
        {busy
          ? editing
            ? "Saving assignment…"
            : "Checking service ownership…"
          : message}
      </div>
      {error && (
        <p role="alert" className="ri-error">
          {error}
        </p>
      )}
      {data &&
        (current ? (
          <>
            <button type="button" disabled={editing} onClick={() => open("")}>
              Back to services
            </button>
            <h3>{serviceName(current)}</h3>
            <p>
              <strong>{labels[current.status]}</strong> · {current.reason}
            </p>
            {draft &&
              !editing &&
              current.id === draft.id &&
              data.role === "owner" && (
                <div className="ri-callout">
                  <p>
                    Your previous edit is still in this tab. Check the latest
                    assignment below before restoring it.
                  </p>
                  <div style={actions}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setEditing(true)}
                    >
                      Restore unsaved edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDraft(undefined)}
                    >
                      Discard unsaved edit
                    </button>
                  </div>
                </div>
              )}
            {editing ? (
              <Editor
                service={current}
                catalogue={data}
                busy={busy}
                draft={draft?.id === current.id ? draft : undefined}
                cancel={() => {
                  setEditing(false);
                  setDraft(undefined);
                  title.current?.focus();
                }}
                save={(assignment, reason) =>
                  void request({ service: current, assignment, reason })
                }
              />
            ) : (
              <ServiceDetail
                service={current}
                catalogue={data}
                admin={admin}
                open={open}
                edit={() => {
                  setDraft(undefined);
                  setMessage("");
                  setEditing(true);
                }}
                busy={busy}
              />
            )}
          </>
        ) : (
          <details
            open={expanded}
            onToggle={(e) => setExpanded(e.currentTarget.open)}
          >
            <summary>
              {rows.length} {rows.length === 1 ? "service" : "services"} ·{" "}
              {needs} needing attention
            </summary>
            {rows.length === 0 ? (
              <p>No services recorded for this workspace.</p>
            ) : (
              <>
                <div style={grid}>
                  <label>
                    Service, team or owner
                    <input
                      type="search"
                      style={field}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  <label>
                    Ownership
                    <select
                      style={field}
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      <option value="">All statuses</option>
                      {Object.entries(labels).map(([k, value]) => (
                        <option key={k} value={k}>
                          {value}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Record source
                    <select
                      style={field}
                      value={source}
                      onChange={(e) => setSource(e.target.value)}
                    >
                      <option value="">All sources</option>
                      {Object.entries(sources).map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Environment
                    <select
                      style={field}
                      value={environment}
                      onChange={(e) => setEnvironment(e.target.value)}
                    >
                      <option value="">All environments</option>
                      {[...new Set(rows.map((s) => s.environment))].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div style={actions}>
                  <span role="status">
                    {matches.length} of {rows.length} services
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStatus("");
                      setQuery("");
                      setEnvironment("");
                      setSource("");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
                {matches.map((s) => (
                  <div
                    key={s.id}
                    style={{
                      ...grid,
                      borderTop: "1px solid var(--ri-rule)",
                      paddingTop: 14,
                      alignItems: "center",
                    }}
                  >
                    <button
                      type="button"
                      style={{
                        textAlign: "left",
                        overflowWrap: "anywhere",
                        whiteSpace: "normal",
                      }}
                      onClick={() => open(s.id)}
                    >
                      {serviceName(s)}
                    </button>
                    <span>
                      {s.assignment?.team || "No team recorded"}
                      <br />
                      {member(data, s.assignment?.primary)}
                    </span>
                    <span>
                      <strong>{labels[s.status]}</strong>
                      <br />
                      {s.kind} · {s.state}
                    </span>
                  </div>
                ))}
              </>
            )}
          </details>
        ))}
    </section>
  );
}

type Context = { service: Service; catalogue: ServiceCatalogue; busy: boolean };
function ServiceDetail({
  service: s,
  catalogue: c,
  admin,
  open,
  edit,
  busy,
}: Context & { admin: string; open: (id: string) => void; edit: () => void }) {
  const a = s.assignment;
  const confirmed = s.status === "current" || s.status === "individual";
  const contact = confirmed && safeLink(a?.escalation);
  const runbook = confirmed && safeLink(a?.runbook);
  const dependencies = serviceDependencies(s);
  const links = c.services.filter((row) => dependencies.includes(row.id));
  const downstream = c.services.filter((row) =>
    serviceDependencies(row).includes(s.id),
  );
  const workspace = "?workspace=" + encodeURIComponent(c.workspace);
  function neighbours(rows: Service[]) {
    return rows.length
      ? rows.map((row) => (
          <button type="button" key={row.id} onClick={() => open(row.id)}>
            {serviceName(row)}
          </button>
        ))
      : "None recorded";
  }
  return (
    <>
      <div style={actions}>
        {c.role === "owner" && s.state !== "removed" && (
          <button type="button" onClick={edit} disabled={busy}>
            {s.version ? "Edit assignment" : "Assign owner"}
          </button>
        )}
        {!confirmed ? (
          <details>
            <summary>Review recorded contacts</summary>
            <p>Confirm ownership before using these details.</p>
            <p>
              {member(c, a?.primary)} ·{" "}
              {a?.escalation || "No escalation contact recorded"}
            </p>
            <p>Recorded runbook · {a?.runbook || "Not recorded"}</p>
          </details>
        ) : contact ? (
          <a href={contact} target="_blank" rel="noopener noreferrer">
            Contact owner
          </a>
        ) : (
          <details>
            <summary>Contact owner</summary>
            {member(c, a?.primary)} ·{" "}
            {a?.escalation || "No escalation contact recorded"}
          </details>
        )}
        {runbook && (
          <a href={runbook} target="_blank" rel="noopener noreferrer">
            Open runbook
          </a>
        )}
        <a href={admin + "proposals" + workspace}>Review workspace changes</a>
        <a href={admin + "incidents" + workspace}>Open incidents</a>
      </div>
      <dl className="ri-facts">
        <dt>{confirmed ? "Accountable owner" : "Recorded owner"}</dt>
        <dd>{member(c, a?.primary)}</dd>
        <dt>Team</dt>
        <dd>{a?.team || "Not recorded"}</dd>
        <dt>Deputy</dt>
        <dd>{member(c, a?.deputy)}</dd>
        <dt>Escalation</dt>
        <dd>{a?.escalation || "Not recorded"}</dd>
        <dt>Source</dt>
        <dd>
          {sources[s.source]} · <code>{s.id}</code>
        </dd>
        <dt>Target</dt>
        <dd>{s.target || "Unknown"}</dd>
        <dt>Account</dt>
        <dd>{s.account || "Unknown"}</dd>
        <dt>Recorded state</dt>
        <dd>
          {s.kind} · {s.state}
        </dd>
        <dt>Editor bindings</dt>
        <dd>{s.bindings.join(", ") || "None recorded"}</dd>
        {s.observedRevision != null && (
          <>
            <dt>
              {s.source === "stack"
                ? "Last publication"
                : s.source === "workflow"
                  ? "Saved recipe"
                  : "Resource configuration"}
            </dt>
            <dd>
              Revision {s.observedRevision}
              {s.observedAt && " · " + s.observedAt}
            </dd>
          </>
        )}
        {a?.handover && (
          <>
            <dt>Contacts copied from</dt>
            <dd>{describe(c, a, "handover")}</dd>
          </>
        )}
        <dt>Live health and deployment</dt>
        <dd>Unverified here</dd>
        <dt>Your access</dt>
        <dd>
          Workspace {c.role}.{" "}
          {c.role === "owner"
            ? "You can assign responsibility."
            : "Only workspace owners can assign responsibility."}{" "}
          Ownership grants no deployment or approval rights.
        </dd>
        <dt>Agent role</dt>
        <dd>{s.rolePack || "None recorded"}</dd>
        {s.grantRoles && (
          <>
            <dt>Grant contacts</dt>
            <dd>
              {member(c, s.grantRoles.primary)} ·{" "}
              {member(c, s.grantRoles.deputy)}
            </dd>
          </>
        )}
        <dt>Depends on</dt>
        <dd style={actions}>
          {neighbours(links)}
          {!!s.bound?.length && (
            <span>
              Includes published resources. Check the running release before
              acting.
            </span>
          )}
          {links.length !== dependencies.length &&
            "Some dependencies are unavailable."}
        </dd>
        <dt>Used by</dt>
        <dd style={actions}>{neighbours(downstream)}</dd>
        <dt>Unconfirmed links</dt>
        <dd>{a?.uncertainty || "None recorded"}</dd>
        <dt>Purpose</dt>
        <dd>{a?.purpose || "Not recorded"}</dd>
        <dt>Criticality</dt>
        <dd>{a?.criticality || "Unknown"}</dd>
        <dt>Data sensitivity</dt>
        <dd>{a?.sensitivity || "Unknown"}</dd>
        <dt>Cost centre</dt>
        <dd>{a?.costCentre || "Not recorded"}</dd>
      </dl>
      <OwnershipIncident catalogue={c} service={s} />
      <details>
        <summary>Assignment history · revision {s.version}</summary>
        {!s.history.length && <p>No recorded handovers.</p>}
        {s.history.map((row) => (
          <details key={row.version}>
            <summary>
              Revision {row.version} · {row.at} · {member(c, row.actor)}
            </summary>
            <p>{row.reason}</p>
            <AssignmentFacts catalogue={c} value={row.assignment} />
            {row.evidence && <code>{row.evidence}</code>}
          </details>
        ))}
      </details>
    </>
  );
}

function AssignmentFacts({
  catalogue,
  value,
  before,
}: {
  catalogue: ServiceCatalogue;
  value: Assignment;
  before?: Assignment | null;
}) {
  return (
    <dl className="ri-facts">
      {(Object.keys(names) as (keyof Assignment)[]).map((key) => {
        const changed =
          before && JSON.stringify(before[key]) !== JSON.stringify(value[key]);
        return (
          <div key={key} style={{ display: "contents" }}>
            <dt>{names[key]}</dt>
            <dd>
              {changed && (
                <>
                  <del>{describe(catalogue, before, key)}</del> →{" "}
                </>
              )}
              {describe(catalogue, value, key)}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Editor({
  service: s,
  catalogue: c,
  busy,
  cancel,
  save,
  draft,
}: Context & {
  draft?: Draft;
  cancel: () => void;
  save: (value: Assignment, reason: string) => void;
}) {
  const [a, set] = useState<Assignment>(
    draft?.assignment ??
      (s.assignment
        ? { ...s.assignment, handover: undefined }
        : {
            primary: s.grantRoles?.primary ?? "",
            deputy: s.grantRoles?.deputy || null,
            team: "",
            escalation: "",
            runbook: "",
            purpose: "",
            criticality: "",
            sensitivity: "",
            costCentre: "",
            dependencies: [],
            uncertainty: "",
            lifecycle: "active",
          }),
  );
  const [reason, setReason] = useState(draft?.reason ?? "");
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [review]);
  const origins = c.services.filter(
    (row) =>
      row.id !== s.id &&
      row.version > 0 &&
      row.status === "current" &&
      row.assignment &&
      (!s.grantRoles ||
        (s.grantRoles.primary === row.assignment.primary &&
          (!row.assignment.deputy ||
            row.assignment.deputy === s.grantRoles.deputy))),
  );
  const staleSource =
    a.handover &&
    !origins.some(
      (row) =>
        row.id === a.handover?.id &&
        row.version === a.handover.version &&
        row.evidence === a.handover.evidence,
    );
  function choices(key: "primary" | "deputy") {
    return (
      <label>
        {names[key]}
        <select
          style={field}
          disabled={!!a.handover}
          required={key === "primary" || c.members.length > 1}
          value={a[key] ?? ""}
          onChange={(e) => set({ ...a, [key]: e.target.value || null })}
        >
          <option value="">
            {key === "primary" ? "Choose an owner" : "No deputy selected"}
          </option>
          {c.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.id === c.viewerId ? "You" : m.name} · {m.role}
              {m.name !== m.id ? " · " + m.id : ""}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function validate() {
    if (staleSource)
      return setError(
        "Choose the contacts again. The previous source changed.",
      );
    const parsed = serviceAssignment.safeParse(a);
    if (!parsed.success || !reason.trim())
      return setError(
        "Check the owner, team, contact and reason. Use a plain HTTPS runbook URL without credentials, query or fragment.",
      );
    if (
      !c.members.some((m) => m.id === a.primary) ||
      (a.deputy && !c.members.some((m) => m.id === a.deputy))
    )
      return setError("Choose current workspace members for this assignment.");
    if (a.primary === a.deputy || (c.members.length > 1 && !a.deputy))
      return setError("Choose a different member as deputy.");
    if (
      s.grantRoles &&
      a.lifecycle === "active" &&
      (a.primary !== s.grantRoles.primary ||
        (a.deputy && a.deputy !== s.grantRoles.deputy))
    )
      return setError(
        "Match the grant owner and deputy for an active service. Record a conflict if the contacts disagree.",
      );
    if (
      a.dependencies.some(
        (id) =>
          !c.services.some((row) => row.id === id && row.state !== "removed"),
      )
    )
      return setError("Remove unavailable dependencies before continuing.");
    set(parsed.data);
    setReason(reason.trim());
    setError("");
    setReview(true);
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !review) validate();
      }}
    >
      <h3 tabIndex={-1} ref={heading}>
        {review ? "Review assignment" : "Assign responsibility"}
      </h3>
      {review ? (
        <>
          <p>
            {serviceName(s)} · {s.account || "Account unknown"} · revision{" "}
            {s.version}
          </p>
          <AssignmentFacts catalogue={c} value={a} before={s.assignment} />
          <p>Reason · {reason}</p>
          <p>
            This records responsibility and a reason in the workspace history.
            Access and infrastructure stay unchanged.
          </p>
        </>
      ) : (
        <>
          <p>
            Enter an owner, team, escalation contact and reason.{" "}
            {c.members.length > 1 && "Choose a different member as deputy."}{" "}
            Keep credentials and private links out of this record.
          </p>
          {s.grantRoles && (
            <p>
              Grant contacts · {member(c, s.grantRoles.primary)} and{" "}
              {member(c, s.grantRoles.deputy)}
            </p>
          )}
          {(origins.length > 0 || a.handover) && (
            <>
              <label>
                Copy contacts from
                <select
                  style={field}
                  value={staleSource ? "stale" : (a.handover?.id ?? "")}
                  onChange={(event) => {
                    const prior = origins.find(
                      (row) => row.id === event.target.value,
                    );
                    if (!prior?.assignment)
                      return set({ ...a, handover: undefined });
                    set({
                      ...a,
                      primary: prior.assignment.primary,
                      deputy: prior.assignment.deputy,
                      handover: {
                        id: prior.id,
                        version: prior.version,
                        evidence: prior.evidence,
                      },
                    });
                  }}
                >
                  {staleSource && (
                    <option value="stale" disabled>
                      Source changed. Choose again.
                    </option>
                  )}
                  <option value="">Choose contacts directly</option>
                  {origins.map((row) => (
                    <option key={row.id} value={row.id}>
                      {serviceName(row)} · {row.account || "Account unknown"} ·
                      revision {row.version}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                Copy the owner and deputy once. Review the target account and
                escalation contact. Later changes stay separate.
              </p>
            </>
          )}
          <div style={grid}>
            {choices("primary")}
            {choices("deputy")}
            <label>
              Service status
              <select
                style={field}
                value={a.lifecycle}
                onChange={(e) =>
                  set({
                    ...a,
                    lifecycle: e.target.value as Assignment["lifecycle"],
                  })
                }
              >
                <option value="active">Active</option>
                <option value="conflict">Conflicting ownership</option>
                <option value="disconnected">Disconnected</option>
                <option value="retired">Retired</option>
              </select>
            </label>
          </div>
          <div style={grid}>
            {(
              [
                "team",
                "escalation",
                "runbook",
                "purpose",
                "criticality",
                "costCentre",
                "sensitivity",
                "uncertainty",
              ] as const
            ).map((key) => (
              <label key={key}>
                {names[key]}
                <input
                  style={field}
                  type={key === "runbook" ? "url" : "text"}
                  maxLength={
                    key === "team" ? 80 : key === "runbook" ? 300 : 180
                  }
                  required={key === "team" || key === "escalation"}
                  value={a[key]}
                  onChange={(e) => set({ ...a, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <fieldset
            style={{
              minWidth: 0,
              padding: 16,
              border: "1px solid var(--ri-rule)",
            }}
          >
            <legend>Depends on · up to eight services</legend>
            {c.services.length === 1 && "No other services in this workspace."}
            {c.services
              .filter((row) => row.id !== s.id && row.state !== "removed")
              .map((row) => {
                const checked = a.dependencies.includes(row.id);
                return (
                  <label key={row.id} style={{ ...actions, minHeight: 44 }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!checked && a.dependencies.length >= 8}
                      onChange={() =>
                        set({
                          ...a,
                          dependencies: checked
                            ? a.dependencies.filter((id) => id !== row.id)
                            : [...a.dependencies, row.id],
                        })
                      }
                    />
                    {serviceName(row)} · {row.account}
                  </label>
                );
              })}
            {a.dependencies.some(
              (id) =>
                !c.services.some(
                  (row) => row.id === id && row.state !== "removed",
                ),
            ) && (
              <button
                type="button"
                onClick={() =>
                  set({
                    ...a,
                    dependencies: a.dependencies.filter((id) =>
                      c.services.some(
                        (row) => row.id === id && row.state !== "removed",
                      ),
                    ),
                  })
                }
              >
                Remove unavailable dependencies
              </button>
            )}
          </fieldset>
          <label>
            Reason for this assignment
            <input
              style={field}
              required
              maxLength={240}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </>
      )}
      {error && (
        <p role="alert" className="ri-error">
          {error}
        </p>
      )}
      <div style={{ ...actions, marginTop: 16 }}>
        {review ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => save(a, reason)}
            >
              Save assignment
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setReview(false)}
            >
              Edit details
            </button>
          </>
        ) : (
          <button type="submit">Review assignment</button>
        )}
        <button type="button" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
