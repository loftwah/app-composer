import type { D1Database } from "@cloudflare/workers-types";
import lock from "../../composition.lock.json" with { type: "json" };
import { projectMonitors } from "./project-monitors.ts";
export const targets = lock.apps.flatMap(({ id, commit, repository }) => {
  const monitor = projectMonitors.find(
    (m) => m.shape === "composer" && m.app === id,
  );
  if (!monitor || !["guestbook", "showcase"].includes(id)) return [];
  return [
    {
      app: id,
      title: id === "showcase" ? "Linkarooie" : "Guestbook",
      pin: commit,
      repository,
      url: monitor.url,
    },
  ];
});
export const ownerSQL = `SELECT json_array(m.created_at,w.access_revision,u.role,u.updated_at) FROM creator_members m JOIN creator_workspaces w ON w.id=m.workspace_id JOIN users u ON u.id=m.user_id
 WHERE m.workspace_id=? AND m.user_id=? AND m.role='owner' AND u.disabled=0 AND u.role IN (20,30,40,50)
 AND NOT EXISTS (SELECT 1 FROM creator_platform_profiles p WHERE p.workspace_id=m.workspace_id)`;
export const grantSQL = `SELECT 1 FROM creator_agent_grants g WHERE g.workspace_id=? AND g.owner_id=? AND g.id=? AND g.app=? AND g.revision=? AND g.connection_hash IS NOT NULL AND g.revoked_at IS NULL AND g.expires_at>? AND g.mode='proposal-only' AND g.environment_kind IN ('local','preview')`;
// An explicit request on the existing agent_scope tool can pick up only
// evidence the owner assigned to this exact grant. Never expose goal text.
export async function maintenanceInbox(
  db: D1Database,
  workspace: string,
  actor: string,
  grant: string,
  app: string,
  revision: number,
  now = Date.now(),
) {
  const target = targets.find((t) => t.app === app);
  if (!target) return null;
  return db
    .prepare(
      `SELECT b.id AS briefing,b.as_of AS observedAt,b.evidence_json AS evidence,
 json_extract(t.record,'$.config.policy') AS policy,substr(json_extract(b.evidence_json,'$[0].id'),4) AS run
 FROM composer_maintenance_tasks t JOIN creator_agent_briefings b ON b.id=json_extract(t.record,'$.latest.briefing') AND b.workspace_id=t.workspace_id
 WHERE t.workspace_id=? AND t.user_id=? AND b.grant_id=? AND b.app=? AND t.scope=(${ownerSQL}) AND EXISTS(${grantSQL})
 AND json_extract(t.record,'$.config.grantRevision')=? AND json_extract(t.record,'$.config.pin')=? AND json_extract(t.record,'$.config.version')=1 AND json_extract(t.record,'$.config.task')='verify'
 AND json_extract(t.record,'$.paused')=0 AND json_extract(t.record,'$.lease')=0 AND json_extract(t.record,'$.config.grant')=b.grant_id AND b.as_of>?
 AND NOT EXISTS(SELECT 1 FROM creator_agent_proposals p
 JOIN creator_agent_proposal_versions v ON v.proposal_id=p.id AND v.version=p.current_version AND v.digest=p.digest
 JOIN creator_agent_grants g ON g.id=p.grant_id AND g.agent_id=p.proposer_id
 WHERE p.workspace_id=t.workspace_id AND p.briefing_id=b.id AND p.grant_id=b.grant_id AND p.app=b.app
 AND json_extract(v.source_json,'$.kind')='repo' AND json_extract(v.source_json,'$.repository')=? AND json_extract(v.source_json,'$.commit')=?)`,
    )
    .bind(
      workspace,
      actor,
      grant,
      app,
      workspace,
      actor,
      workspace,
      actor,
      grant,
      app,
      revision,
      new Date(now).toISOString(),
      revision,
      target.pin,
      new Date(now - 86400000).toISOString(),
      target.repository,
      target.pin,
    )
    .first<{
      briefing: string;
      observedAt: string;
      evidence: string;
      policy: string;
      run: string;
    }>()
    .then((row) =>
      row
        ? {
            ...row,
            selection: {
              task: "verify",
              revision: 1,
              scope: row.policy === "report" ? "assess" : "prepare",
            },
            evidence: JSON.parse(row.evidence),
            repository: target.repository,
            commit: target.pin,
            task:
              "Cite this public health check. Return one read-only finding through agent_submit using the exact repository and commit. " +
              (row.policy === "report"
                ? "Report evidence only."
                : "Suggest a verification step for review.") +
              " Do not change files or deploy.",
          }
        : null,
    );
}
