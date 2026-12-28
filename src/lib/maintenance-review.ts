import type { AgentGrantSnapshot } from "./agent-proposal-contract.ts";
import type { MaintenanceCheck } from "../plugins/maintenance/protocol.ts";
import { parseScopeSelection } from "./admin-scope.ts";

export function reviewSelection(search: string) {
  const params = new URLSearchParams(search);
  if (!["resource", "instance", "stack"].some((key) => params.has(key))) return;
  const scope = parseScopeSelection(search);
  function field(key: string) {
    const values = params.getAll(key);
    if (values.length !== 1 || !/^[a-z0-9-]{6,64}$/.test(values[0]))
      throw Error("Choose one saved Guestbook from Workspace home.");
    return values[0];
  }
  if (!scope.workspace || scope.app !== "guestbook" || !scope.environment)
    throw Error(
      "Open a Guestbook from the selected workspace and environment.",
    );
  return {
    workspace: scope.workspace,
    stack: field("stack"),
    instance: field("instance"),
    resource: field("resource"),
    environment: scope.environment,
  };
}

// The agent receives a proposed input for its existing scoped tools. No session,
// link, private setting or grant credential travels in this handoff.
export function reviewPackets(
  snapshot: AgentGrantSnapshot,
  workspace: string,
  check: MaintenanceCheck,
  now: number,
) {
  const age = now - Date.parse(check.checkedAt);
  const { environment, account } = check.expected;
  if (
    snapshot.workspace.id !== workspace ||
    snapshot.workspace.role !== "owner" ||
    (check.actual &&
      (check.actual.account !== account ||
        check.actual.environment !== environment ||
        check.actual.target !== check.expected.target)) ||
    !Number.isFinite(age) ||
    age < 0 ||
    age >= 300000 ||
    /^(prod|production|live)$/i.test(environment)
  )
    return [];
  return snapshot.grants.flatMap((g) => {
    if (
      g.workspace !== workspace ||
      g.owner.id !== snapshot.self ||
      g.app !== "guestbook" ||
      g.state !== "active" ||
      g.revokedAt ||
      !(Date.parse(g.expiresAt) > now) ||
      !g.connection.issued ||
      g.environment.account !== account ||
      g.environment.id !== environment ||
      !["preview", "local"].includes(g.environment.kind)
    )
      return [];
    const scope = { workspace, grant: g.id, agent: g.agent };
    const evidence = [
      {
        id: "guestbook-check",
        kind: "connection-check",
        environment,
        observedAt: check.checkedAt,
        source:
          "Workspace maintenance " +
          check.stack +
          "/" +
          check.instance +
          " resource " +
          check.resource,
        summary:
          "Guestbook check " +
          check.outcome +
          ". Stack revision " +
          check.revision +
          ". Expected source " +
          check.expected.source +
          ". Observed source " +
          (check.actual?.source ?? "not verified") +
          ". Saved resource version " +
          check.expected.version +
          ". Observed version " +
          (check.actual?.version ?? "not verified") +
          ". No repair performed.",
      },
    ];
    const packet = JSON.stringify(
      {
        scope,
        expected: {
          app: g.app,
          environment: g.environment,
          rolePack: g.rolePack,
        },
        brief: { ...scope, evidence },
      },
      null,
      2,
    );
    return [{ grant: g.id, revision: g.revision, agent: g.agent.name, packet }];
  });
}
