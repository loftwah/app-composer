import { useState } from "react";
import type { ConnectionSnapshot } from "../lib/connection-contract";

export function DeploymentReview({
  snapshot,
}: {
  snapshot: ConnectionSnapshot;
}) {
  const [status, setStatus] = useState("");
  const { workspace, installation } = snapshot;
  const request = [
    "Review deployment options in this checkout. Keep Wrangler in place.",
    "Use these installation details as read-only context.",
    JSON.stringify({
      workspace: workspace.id,
      account: installation.account,
      environment: installation.environment,
    }),
    "Check labs/alchemy/README.md against this revision. Report any missing evidence.",
    "For a new app only, identify the separate disposable account, stage, profile, D1 ownership, state storage, cost limit and cleanup approval needed. Stop at the proposal.",
    "Do not install, sign in, run infrastructure code, plan against a provider, bootstrap state, adopt, deploy or delete anything.",
  ].join("\n");
  return (
    <details id="deployment-options">
      <summary>Deployment options for a new app</summary>
      <p>
        Composer uses Wrangler. The Alchemy trial ran a separate draft queue and
        D1 database locally. It has no hosted release, cloud profile or approved
        target. The account above belongs to this installation.
      </p>
      <p>
        The local trial could save a draft and recover it after restart. It
        couldn’t establish that Alchemy alone can package EmDash. A hosted plan
        may create a state service and incur charges. An owner would need to
        approve that separately.
      </p>
      <p className="cn-actions">
        <a href="https://github.com/loftwah/app-composer/tree/main/labs/alchemy">
          Inspect the trial
        </a>
        <a
          href={
            "/_emdash/admin/plugins/composer-stacks/resources?workspace=" +
            encodeURIComponent(workspace.id)
          }
        >
          App resources
        </a>
        <a href="/_emdash/admin/plugins/composer-stacks/stack-status">
          Stack status
        </a>
      </p>
      <p>
        For a local agent, copy this request with the workspace and account IDs.
        It grants no access.
      </p>
      <pre>{request}</pre>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(request);
            setStatus("Copied the request. Nothing was sent.");
          } catch {
            setStatus("Select the request above and copy it manually.");
          }
        }}
      >
        Copy review request
      </button>
      <p role="status">{status}</p>
    </details>
  );
}
