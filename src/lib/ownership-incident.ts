import { serviceDependencies } from "./service-ownership-contract.ts";
import type {
  ServiceCatalogue,
  ServiceRecord,
} from "./service-ownership-contract.ts";

// Follow each direction independently. Following both at every step would
// treat every customer of a shared dependency as affected by a caller fault.
export function incidentContacts(
  catalogue: ServiceCatalogue,
  selected: string,
) {
  const records = new Map(catalogue.services.map((row) => [row.id, row]));
  const root = records.get(selected);
  if (!root || records.size !== catalogue.services.length)
    throw Error(
      "Refresh the service list and choose the affected service again.",
    );
  const names = new Map(
    catalogue.members.map((member) => [member.id, member.name]),
  );
  const callers = new Map<string, string[]>();
  for (const row of records.values()) {
    for (const id of serviceDependencies(row)) {
      const list = callers.get(id) ?? [];
      list.push(row.id);
      callers.set(id, list);
    }
  }
  function follow(next: (row: ServiceRecord) => string[]) {
    const seen = new Set([selected]);
    for (const id of seen) {
      const row = records.get(id);
      if (row) for (const link of next(row)) seen.add(link);
    }
    seen.delete(selected);
    return seen;
  }
  const upstream = follow((row) => serviceDependencies(row));
  const downstream = follow((row) => callers.get(row.id) ?? []);
  return [...new Set([selected, ...upstream, ...downstream])].map((id) => {
    const row = records.get(id);
    if (!row)
      return {
        relation: "Missing dependency",
        review: "Check the dependency in this workspace.",
      };
    const assignment = row.assignment;
    const current = row.status === "current" || row.status === "individual";
    const owner =
      current && assignment ? names.get(assignment.primary) : undefined;
    const deputy =
      current && assignment?.deputy ? names.get(assignment.deputy) : undefined;
    const ready = owner && (!assignment?.deputy || deputy);
    return {
      relation:
        id === selected
          ? "Reported service"
          : upstream.has(id) && downstream.has(id)
            ? "Mutual dependency"
            : upstream.has(id)
              ? "Check this dependency"
              : "Check for impact",
      id,
      app: row.app,
      environment: row.environment,
      source: row.source,
      version: row.version,
      recordedRevision: row.observedRevision ?? undefined,
      recordedAt: row.observedAt ?? undefined,
      status: row.status,
      owner: ready ? owner : undefined,
      deputy: ready ? deputy : undefined,
      team: ready ? assignment?.team : undefined,
      escalation: ready ? assignment?.escalation : undefined,
      runbook: ready ? assignment?.runbook : undefined,
      review: ready
        ? assignment?.uncertainty
        : "Review ownership in the workspace before routing this incident.",
    };
  });
}
