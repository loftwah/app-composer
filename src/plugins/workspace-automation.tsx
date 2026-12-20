import "../styles/loading.css";
import { useEffect, useRef, useState } from "react";
import { workflowRecipes, type WorkflowSnapshot } from "../lib/workflow-contract";
import { workflowCall } from "./workflows/api";

export function WorkspaceAutomation() {
  const [snapshot, setSnapshot] = useState<WorkflowSnapshot>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const writing = useRef(false);
  const workspace = useRef<string>(undefined);

  useEffect(() => {
    let active = true;
    void workflowCall("list", workspace.current).then((result) => {
      if (active) {
        workspace.current = result.workspace.id;
        setSnapshot(result);
        setNeedsRefresh(false);
      }
    }).catch(() => {
      if (active) {
        setSnapshot(undefined);
        setError("Workspace automations could not be read. Try again or open Workflows.");
      }
    });
    return () => { active = false; };
  }, [refresh]);

  async function toggle(recipe: WorkflowSnapshot["recipes"][number]) {
    if (!snapshot || writing.current || needsRefresh || snapshot.workspace.role === "viewer" || !recipe.scopeMatches) return;
    writing.current = true;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const next = await workflowCall("save", snapshot.workspace.id, {
        recipe: recipe.id,
        name: recipe.name,
        expectedRevision: recipe.revision,
        enabled: !recipe.enabled,
      });
      setSnapshot(next);
      const saved = next.recipes.find(({ id }) => id === recipe.id);
      if (!saved || !saved.scopeMatches || saved.enabled === recipe.enabled) {
        setError("The desired state was not confirmed. Refresh saved state before retrying.");
        setNeedsRefresh(true);
      } else {
        setMessage(saved.enabled ? "Automation turned on." : "Automation paused.");
      }
    } catch {
      setNeedsRefresh(true);
      setError("The change could not be confirmed. Refresh saved state before retrying.");
    } finally {
      writing.current = false;
      setPending(false);
    }
  }

  const link = "/_emdash/admin/plugins/composer-stacks/workflows";
  const href = snapshot ? `${link}?workspace=${encodeURIComponent(snapshot.workspace.id)}` : link;
  const latest = snapshot?.runs.find((run) => !run.synthetic);
  return (
    <div className="project-map-automation">
      <p>These rules act on events in your default workspace. Open Workflows to recover missed events or see the run history.</p>
      {snapshot && (
        <>
          <p><strong>{snapshot.workspace.name}</strong> · {snapshot.target.environment} · {snapshot.workspace.role}</p>
          <ul>
            {snapshot.recipes.map((recipe) => {
              const definition = workflowRecipes.find(({ id }) => id === recipe.id);
              const state = !recipe.scopeMatches ? "Needs scope review" : recipe.enabled ? "On" : recipe.revision ? "Paused" : "Off";
              return (
                <li key={recipe.id}>
                  <div>
                    <strong>{recipe.name}</strong>
                    <p>{definition?.action} · {state}</p>
                  </div>
                  {recipe.scopeMatches && snapshot.workspace.role !== "viewer" && (
                    <button type="button" disabled={pending || needsRefresh} onClick={() => void toggle(recipe)}
                      aria-label={`${recipe.enabled ? "Pause" : "Turn on"} ${recipe.name} (${recipe.id})`}>
                      {recipe.enabled ? "Pause" : "Turn on"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p>{latest ? <a href={`${href}#workflow-run-${latest.id}`}>Latest run · {latest.result?.title ?? "Needs attention"}</a>
            : "No real run in the latest history."}</p>
        </>
      )}
      {!snapshot && !error && <p role="status" data-skeleton="rows">Reading workspace automations…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div className="project-map-actions">
        {error && <button type="button" onClick={() => { setError(""); setRefresh((current) => current + 1); }}>Refresh saved state</button>}
        <a href={href}>Open Workflows</a>
        <a href="/_emdash/admin/plugins/composer-stacks/workspaces">Choose a workspace</a>
      </div>
    </div>
  );
}
