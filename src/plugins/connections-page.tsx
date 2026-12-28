import "../styles/loading.css";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  connectionSnapshot,
  encryptionHealthResult,
  type EncryptionHealthResult,
  type ConnectionSnapshot,
} from "../lib/connection-contract";
import { workspaceSelection, confirmWorkspace } from "./stacks/workspace-scope";
import { DeploymentReview } from "./deployment-review";
import "./connections-page.css";

const labels = {
  "not-configured": "Setup incomplete",
  "metadata-only": "Not verified",
  "read-verified": "One visitor book read verified",
  "needs-attention": "Needs attention",
  unknown: "Check outcome unknown",
};
export function ConnectionsPage() {
  const search = useLocation({ select: (location) => location.searchStr });
  return <Connections key={search} search={search} />;
}
export function Connections({ search }: { search: string }) {
  const [snapshot, setSnapshot] = useState<ConnectionSnapshot>();
  const [encryption, setEncryption] = useState<EncryptionHealthResult>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const active = useRef(true),
    pending = useRef(false),
    invalid = useRef(false),
    generation = useRef(0);
  const selection = useRef<string | undefined>(undefined);
  async function load(check = false) {
    if (pending.current || invalid.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    const epoch = ++generation.current;
    try {
      const params = new URLSearchParams({
        action: check ? "check" : "list",
        ...(selection.current ? { workspace: selection.current } : {}),
        ...(check ? { connection: "guestbook-owner" } : {}),
      });
      const response = await apiFetch(
        "/_emdash/api/plugins/composer-stacks/connectionsRead?" + params,
        { cache: "no-store", signal: AbortSignal.timeout(20000) },
      );
      const raw = await parseApiResponse<unknown>(
        response,
        "Connection metadata could not be loaded. Refresh before another check.",
      );
      if (raw && typeof raw === "object" && "ok" in raw && raw.ok === false)
        throw Error(
          "message" in raw && typeof raw.message === "string"
            ? raw.message
            : "Connection metadata is unavailable.",
        );
      const result = connectionSnapshot.parse(raw);
      confirmWorkspace(selection.current, result.workspace.id);
      if (!active.current || generation.current !== epoch) return;
      selection.current = result.workspace.id;
      setSnapshot(result);
    } catch (cause) {
      if (active.current && generation.current === epoch) {
        setSnapshot(undefined);
        setError(
          cause instanceof Error
            ? cause.message
            : "Connection metadata is unavailable.",
        );
      }
    } finally {
      if (active.current && generation.current === epoch) {
        pending.current = false;
        setBusy(false);
      }
    }
  }
  async function verifyEncryption() {
    if (
      pending.current ||
      invalid.current ||
      !snapshot?.encryptionCheckAvailable ||
      !selection.current
    )
      return;
    pending.current = true;
    setBusy(true);
    setError("");
    setEncryption(undefined);
    const epoch = ++generation.current;
    try {
      const response = await apiFetch(
        "/_emdash/api/plugins/composer-stacks/connectionsEncryptionCheck",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workspace: selection.current }),
          cache: "no-store",
        },
      );
      if (response.status === 409) {
        if (active.current && generation.current === epoch)
          setError(
            "A previous or independently owned verification value exists. It was preserved; ask the owner operator to inspect it before another check.",
          );
        return;
      }
      if (!response.ok) throw Error("Native encrypted-storage check refused.");
      const result = encryptionHealthResult.parse(await response.json());
      confirmWorkspace(selection.current, result.workspace);
      if (active.current && generation.current === epoch) setEncryption(result);
    } catch {
      if (active.current && generation.current === epoch)
        setError(
          "Encrypted storage could not be confirmed. Check current owner administrator access and retry deliberately; provider checks remain unchanged.",
        );
    } finally {
      if (active.current && generation.current === epoch) {
        pending.current = false;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    active.current = true;
    try {
      selection.current = workspaceSelection(search);
      void load();
    } catch (cause) {
      invalid.current = true;
      setError(
        cause instanceof Error
          ? cause.message
          : "Choose a workspace from Workspace access.",
      );
    }
    return () => {
      active.current = false;
      generation.current++;
      pending.current = false;
    };
  }, []);
  const lead =
    snapshot?.connections.find(
      (connection) => connection.id === "guestbook-owner",
    ) ?? snapshot?.connections[0];
  return (
    <div className="composer-connections" aria-busy={busy}>
      <header className="cn-heading cn-page-heading">
        <div>
          <h1>Connections</h1>
          <p>
            See which connections are set up and check the supported visitor-book read.
          </p>
        </div>
        <button
          type="button"
          className="cn-secondary"
          disabled={busy || invalid.current}
          onClick={() => void load()}
        >
          {busy ? "Reading…" : "Refresh details"}
        </button>
      </header>
      {!snapshot && !error && (
        <p className="cn-status" role="status" data-skeleton="rows">
          Loading this workspace’s connections…
        </p>
      )}
      {error && (
        <p className="cn-error" role="alert">
          {error}
        </p>
      )}
      {snapshot && lead && (
        <section className="cn-next" aria-labelledby="cn-next-title">
          <p className="cn-kicker">Selected connection</p>
          <div className="cn-heading">
            <h2 id="cn-next-title">{lead.name}</h2>
            <strong>{labels[lead.status]}</strong>
          </div>
          <p>{lead.note}</p>
          <div className="cn-actions">
            {lead.id === "guestbook-owner" && (
              <button
                type="button"
                className="cn-primary"
                disabled={busy}
                onClick={() => void load(true)}
              >
                {busy ? "Checking…" : "Check visitor book access"}
              </button>
            )}
          </div>
          <p className="cn-meta">
            Workspace <strong>{snapshot.workspace.name}</strong> ·{" "}
            {snapshot.workspace.role} ·{" "}
            <strong>{snapshot.installation.environment}</strong> · Account{" "}
            <code>{snapshot.installation.account}</code>
          </p>
          <details className="cn-context-detail">
            <summary>When were these details read?</summary>
            <p>
              Details read{" "}
              {new Date(snapshot.metadataReadAt).toLocaleString("en-AU", {
                timeZone: "UTC",
              })}{" "}
              UTC. This does not check the provider’s health.
            </p>
          </details>
          <p className="cn-status" role="status">
            {busy ? "Reading this workspace’s supported connection…" : ""}
          </p>
        </section>
      )}
      <p className="cn-boundary">
        Your hosting setup manages these connections. This screen cannot show or
        change keys, change access, rotate credentials or disconnect a provider.
        It does not know when a key expires or all the permissions it has.
      </p>
      {snapshot?.encryptionCheckAvailable && (
        <section
          className="cn-connection"
          aria-labelledby="connection-encryption-title"
        >
          <div className="cn-heading">
            <h2 id="connection-encryption-title">Encrypted settings storage</h2>
            <strong>
              {encryption?.state === "verified"
                ? "Test setting saved and read"
                : "Not verified"}
            </strong>
          </div>
          <p>
            This checks whether EmDash can encrypt and read a temporary test
            setting. It then removes the test value if it has not changed. It
            does not check provider credentials, permissions or delivery.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void verifyEncryption()}
          >
            Verify encrypted storage
          </button>
          {encryption && (
            <div role={encryption.ok ? "status" : "alert"}>
              <p>{encryption.message}</p>
              <p>
                Checked{" "}
                <time dateTime={encryption.checkedAt}>
                  {new Date(encryption.checkedAt).toLocaleString("en-AU", {
                    timeZone: "UTC",
                  })}{" "}
                  UTC
                </time>{" "}
                · temporary value{" "}
                {encryption.cleaned ? "removed" : "cleanup unverified"}.
              </p>
            </div>
          )}
        </section>
      )}
      {snapshot && (
        <>
          <h2 className="cn-records-title">Connection detail</h2>
          <p className="cn-muted">
            See what is set up, what was checked and what is still unknown.
          </p>
          {snapshot.connections.map((connection) => (
            <section
              className="cn-connection"
              key={connection.id}
              aria-labelledby={`connection-${connection.id}`}
            >
              <div className="cn-heading">
                <h3 id={`connection-${connection.id}`}>{connection.name}</h3>
                <strong>{labels[connection.status]}</strong>
              </div>
              {connection.id !== lead?.id && <p>{connection.note}</p>}
              <dl className="cn-facts">
                <dt>Server references</dt>
                <dd>
                  {connection.credentialReferences.map((reference) => (
                    <code key={reference}>{reference}</code>
                  ))}
                </dd>
                <dt>Availability</dt>
                <dd>
                  {connection.bindingAvailable
                    ? "Adapter available"
                    : "Service binding missing"}{" "}
                  ·{" "}
                  {connection.credentialPresent
                    ? "Key reference present"
                    : "Key reference missing"}
                </dd>
                <dt>Fixed destination</dt>
                <dd>
                  <code>{connection.target}</code>
                </dd>
                <dt>Verified capability</dt>
                <dd>
                  {connection.verifiedCapabilities.length
                    ? "Read one owned resource from the reviewed app source"
                    : "None verified by this view"}
                </dd>
                <dt>Last read check</dt>
                <dd>
                  {connection.checkedAt
                    ? `${new Date(connection.checkedAt).toLocaleString("en-AU", { timeZone: "UTC" })} UTC · ${connection.checkOutcome}`
                    : "Not checked"}
                  {connection.source && (
                    <p>
                      Matched source <code>{connection.source}</code>
                    </p>
                  )}
                </dd>
                <dt>Credential expiry</dt>
                <dd>Unknown</dd>
              </dl>
              <details>
                <summary>What uses this connection?</summary>
                <ul>
                  {connection.declaredUse.map((use) => (
                    <li key={use}>{use}</li>
                  ))}
                </ul>
                {!connection.dependencies.available ? (
                  <p>
                    We could not read the saved dependencies, so we cannot say what
                    uses this connection yet.
                  </p>
                ) : connection.dependencies.items.length ? (
                  <ul>
                    {connection.dependencies.items.map((item, index) => (
                      <li key={`${item.href}:${index}`}>
                        <a href={item.href}>{item.label}</a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>
                    No matching saved dependencies were found in the checked
                    records. This does not inventory arbitrary application code.
                  </p>
                )}
                {connection.dependencies.atLimit && (
                  <p>
                    Only the first 50 matching dependencies are shown. Inspect
                    the owning screens before changing a connection.
                  </p>
                )}
                <p>
                  The current two native workflow recipes use local records and
                  have no external credential dependency.
                </p>
              </details>
            </section>
          ))}
        </>
      )}
      <section className="cn-manage">
        <h2>Set up, replace or disconnect</h2>
        <p>
          Use the project’s guarded release process to change its hosting secrets
          or service connections. First review what uses the connection. Check
          any replacement against the intended account and environment, then
          check the app that uses it. Removing a reference from Composer does
          not revoke a key with its provider.
        </p>
        <p>
          Cloudflare secret put/delete commands can immediately deploy a Worker.
          This installation requires the established version-aware release
          guard; do not bypass it with a copied standalone command.
        </p>
        <a href="/prompts#connections">Prepare the connection request</a>
        {snapshot && !busy && <DeploymentReview snapshot={snapshot} />}
        <details>
          <summary>Local configuration and safe examples</summary>
          <p>
            A local file stores secrets as plain text. Keep it out of Git,
            shared folders and screenshots; a process or agent that can read the
            file can read its values. These examples contain placeholders only,
            and this page creates no file.
          </p>
          <pre>
            {
              'GUESTBOOK_OWNER_TOKEN="<set-locally-never-share>"\nRESEND_API_KEY="<set-locally-never-share>"'
            }
          </pre>
          <p>
            Choose .dev.vars or the .env family beside Wrangler configuration. A
            selected .dev.vars.&lt;environment&gt; replaces .dev.vars and
            excludes the .env family. Both file patterns are ignored by this
            repository.
          </p>
          <p>
            Verified installed Wrangler 4.143.1 .env precedence:
            environment-local → environment → local → base. Its implementation
            currently differs from the official page’s middle-file ordering; use
            a single local file to avoid an ambiguous overlap. This is a
            local-loading rule, not this running Worker’s configuration or a
            statement about Vite build-time variables.
          </p>
          <p>
            Keep actual secret values out of Vite import.meta.env, client
            bundles, prompts and specifications. Production uses hosting
            secrets. Preview selects its environment at build time and retains
            separate resources and absent production service bindings.
          </p>
          <a href="https://developers.cloudflare.com/workers/configuration/secrets/">
            Cloudflare secret and local-loading reference
          </a>
          <a href="https://docs.emdashcms.com/deployment/secrets/">
            EmDash secret guidance
          </a>
        </details>
        <details>
          <summary>Basic Auth and optional secret managers</summary>
          <p>
            No Basic Auth or external vault adapter is qualified here. A future
            supported request must bind HTTPS credentials to one explicit
            destination, use a dedicated limited account and never forward them
            across redirects. Basic Auth cannot replace or bypass admin
            admission or MFA.
          </p>
          <p>
            An .env file loads local configuration; Basic Auth authenticates a
            request; a secret manager stores and controls secrets. A personal
            password vault is not automatically a service-account secret-manager
            integration. No additional account or subscription is required by
            this view.
          </p>
        </details>
      </section>
    </div>
  );
}
