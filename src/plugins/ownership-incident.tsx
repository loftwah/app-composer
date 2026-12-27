import { useEffect, useRef, useState } from "react";
import { apiFetch, parseApiResponse } from "emdash/plugin-utils";
import {
  serviceCatalogue,
  type ServiceCatalogue,
  type ServiceRecord,
} from "../lib/service-ownership-contract";
import { incidentContacts } from "../lib/ownership-incident";

export function OwnershipIncident({
  catalogue,
  service,
}: {
  catalogue: ServiceCatalogue;
  service: ServiceRecord;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    setMessage("");
    setBusy(false);
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [catalogue, service.id]);
  const contacts = incidentContacts(catalogue, service.id);
  async function download() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const params = new URLSearchParams({
        action: "list",
        workspace: catalogue.workspace,
      });
      const response = await apiFetch(
        "/_emdash/api/plugins/composer-stacks/serviceOwnershipRead?" + params,
        {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      );
      const fresh = serviceCatalogue.parse(
        await parseApiResponse<unknown>(response, "Check workspace access."),
      );
      if (controller.signal.aborted) return;
      if (
        fresh.viewerId !== catalogue.viewerId ||
        fresh.workspace !== catalogue.workspace ||
        fresh.accessRevision !== catalogue.accessRevision ||
        JSON.stringify(incidentContacts(fresh, service.id)) !==
          JSON.stringify(contacts)
      ) {
        setMessage(
          "The workspace or service changed. Refresh ownership before saving.",
        );
        return;
      }
      const data = {
        workspace: fresh.workspace,
        observed: new Date().toISOString(),
        scope:
          "Private. Recorded relationships only. Check actual impact before contacting anyone.",
        contacts,
      };
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      link.download = "incident-contacts.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      setMessage("Download requested. No one has been contacted.");
    } catch {
      if (!controller.signal.aborted)
        setMessage(
          "Could not confirm the current contacts. Check your access and try again.",
        );
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <details>
      <summary>Who needs to know about an incident?</summary>
      <p>
        Follow the recorded links. Confirm who is affected before sharing this
        private list.
      </p>
      <ul>
        {contacts.map((row, i) => (
          <li key={row.id ?? i}>
            <strong>{row.relation}</strong> {row.app} {row.environment}{" "}
            {row.owner} {row.team} {row.review}
          </li>
        ))}
      </ul>
      <button type="button" disabled={busy} onClick={download}>
        {busy ? "Checking contacts…" : "Save incident contacts"}
      </button>
      <p role="status">{message}</p>
    </details>
  );
}
