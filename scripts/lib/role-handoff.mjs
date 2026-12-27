// Keep the scope with each citation, including when a proposal selects only one.
// These are evidence labels. Authority always comes from the server's grant.
import { buildRoleBrief, RolePackError } from "../../src/lib/role-packs.ts";
import {
  agentEvidence,
  agentGrantScope,
  agentEvidenceHours,
  assertNoSecretMaterial,
} from "../../src/lib/agent-proposal-contract.ts";
import { agentToolInputs } from "../../src/lib/agent-proposals.ts";

function refuse(
  reason,
  action = "Ask the owner to confirm the grant and export fresh evidence for this exact target.",
) {
  throw new RolePackError("role-handoff", reason, action);
}

export function roleEvidence(bundle, scope, asOf) {
  let meta;
  try {
    ({ meta } = buildRoleBrief(scope.rolePack, bundle));
  } catch (error) {
    // Never echo rejected bundle fields or keys.
    refuse(
      "Role evidence failed validation.",
      error instanceof RolePackError
        ? error.humanAction
        : "Check the bundle against the role pack.",
    );
  }
  const { application, service, environment, workspace, release } = bundle;
  if (
    workspace.id !== scope.workspace ||
    application.id !== scope.app ||
    service.account !== scope.environment.account ||
    environment.id !== scope.environment.id ||
    environment.kind !== scope.environment.kind ||
    workspace.owner.name !== scope.owner.name ||
    workspace.owner.fallback !== scope.fallback.name ||
    (scope.rolePackVersion && scope.rolePackVersion !== meta.packVersion) ||
    Date.parse(asOf) !== Date.parse(bundle.asOf)
  ) {
    refuse(
      "The evidence and grant disagree on scope, owners, pack version or observation time.",
    );
  }
  if (
    ![service.id, application.release].every((value) =>
      /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(value),
    ) ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_.:/@+-]{0,139}$/.test(application.source) ||
    (release !== undefined &&
      (release?.id !== application.release ||
        !["blocked", "candidate", "ready"].includes(release.status)))
  ) {
    refuse(
      "Supply a bounded service ID, source reference and matching release record.",
    );
  }
  const isolationFault =
    environment.kind === "preview" &&
    (environment.isolatedResources !== true ||
      (Array.isArray(bundle.drift) &&
        bundle.drift.some((row) => row?.productionBindingInPreview)));
  const label = [
    meta.fictional ? "Fictional" : "Reported",
    service.id,
    application.source,
    application.release,
    "release " + (release?.status ?? "unknown"),
    meta.role + (meta.blocked ? " blocked" : " advisory"),
    ...(isolationFault ? ["isolation unverified, no writes"] : []),
  ].join(" · ");
  return bundle.evidence.map((item) => {
    if (
      !agentEvidence.safeParse(item).success ||
      [item.source, item.summary, item.kind].some((value) =>
        /[\r\n]/.test(value),
      ) ||
      item.environment !== environment.id ||
      Date.parse(item.observedAt) > Date.parse(asOf)
    )
      refuse(
        "Use single-line citations observed in the selected environment by the briefing time.",
      );
    const result = agentEvidence.safeParse({
      ...item,
      summary: "[" + label + "] " + item.summary,
    });
    if (!result.success)
      refuse(
        "Citation with role context exceeds 500 characters.",
        "Shorten the redacted summary and keep the source reference.",
      );
    return result.data;
  });
}

export function prepareRoleHandoff(bundle, response, now = Date.now()) {
  const parsed = agentGrantScope.safeParse(response);
  if (
    !parsed.success ||
    Date.parse(parsed.data.expiresAt) <= now ||
    !parsed.data.capabilities.some((item) => item.id === "briefing:read")
  ) {
    refuse("A current proposal-only scope with briefing access is required.");
  }
  const scope = parsed.data;
  if (Date.parse(bundle?.asOf) > now)
    refuse("The evidence clock is in the future.");
  const input = agentToolInputs.brief.safeParse({
    workspace: scope.workspace,
    grant: scope.grant,
    agent: scope.agent,
    evidence: roleEvidence(bundle, scope, bundle?.asOf),
  });
  if (!input.success)
    refuse("Keep one to twenty bounded citations for this briefing.");
  if (
    input.data.evidence.some(
      (item) =>
        now - Date.parse(item.observedAt) >
        agentEvidenceHours[scope.rolePack] * 3600000,
    )
  )
    refuse("A citation is too old for this pack.");
  try {
    assertNoSecretMaterial(input.data, "Role handoff");
  } catch {
    refuse("The handoff must contain redacted references only.");
  }
  return input.data;
}
