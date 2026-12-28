import { useState } from "react";
import { adminTime } from "../lib/admin-time";
import type { OverviewSnapshot } from "../lib/overview-contract";
import { maintenanceAddress } from "../lib/overview-recovery";
import { scopeQuery } from "../lib/admin-scope";

const state = {
  "in-step": "Saved records agree",
  stale: "Check the connection again",
  unknown: "Connection unconfirmed",
  unbound: "No stack attached",
  attention: "Check the saved operation",
};
const root = "/_emdash/admin/plugins/composer-stacks/";
export function OverviewRecovery({
  data,
  leadHref,
  search,
}: {
  data: OverviewSnapshot;
  leadHref?: string;
  search: string;
}) {
  const { books, enquiries, workspace, target, selection } = data;
  const [chosen, choose] = useState(() => {
    const ids = new URLSearchParams(search).getAll("resource");
    return ids.length === 0
      ? ""
      : ids.length === 1 && ids[0]
        ? ids[0]
        : "invalid";
  });
  if (selection.app && selection.app !== "guestbook") return null;
  // Keep the maintenance action on the same record as the lead warning.
  // Explicit deep links and manual choices always take precedence.
  const current = chosen
    ? books?.find((b) => b.id === chosen)
    : (books?.find((book) => leadHref?.endsWith("#ri-resource-" + book.id)) ??
      books?.[0]);
  const scope = scopeQuery({
    workspace: workspace.id,
    environment: target.environment,
    app: "guestbook",
  });
  return (
    <>
      {enquiries === null ? (
        <p role="status">
          Recent enquiries couldn’t be read.{" "}
          <a href={root + "enquiries?" + scope}>Check Inbox</a>
        </p>
      ) : enquiries?.length ? (
        <section className="co-recent" aria-label="Recent enquiries">
          <h2>Recent enquiries</h2>
          <p>
            Up to five recent receipts. Inbox checks whether a brief is still
            available and needs review.
          </p>
          <ul>
            {enquiries.map((row, i) => (
              <li key={i}>
                <time dateTime={row.at}>{adminTime(row.at)}</time>
                <a
                  href={
                    root +
                    "enquiries?" +
                    scope +
                    "&resource=" +
                    row.resource +
                    (row.item ? "&item=" + row.item + "#enquiry-review" : "")
                  }
                >
                  {row.item
                    ? "Open brief · " + row.item.slice(-6)
                    : "Check visitor book"}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {chosen && !current && (
        <p role="alert">
          This visitor book isn’t available in the selected records.{" "}
          <a href={root + "overview?" + scope}>Choose another visitor book</a>
        </p>
      )}
      {current && books && (
        <section className="co-recent" aria-labelledby="co-connection">
          <h2 id="co-connection">Guestbook maintenance</h2>
          {books.length > 1 && (
            <label>
              Visitor book{" "}
              <select
                value={current.id}
                onChange={(e) => choose(e.target.value)}
              >
                {books.map((b, i) => (
                  <option key={b.id} value={b.id}>
                    {i + 1}. {b.bindings[0]?.instanceLabel ?? "Guestbook"} ·{" "}
                    {b.id.slice(-8)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div key={current.id}>
            <p>
              <strong>
                {current.bindings[0]?.instanceLabel ?? "Guestbook"} ·{" "}
                {state[current.status]}
              </strong>
            </p>
            <p>
              {current.unfinishedOperation
                ? "A change is still unconfirmed. Check its receipt before retrying."
                : current.lastConfirmedOperation
                  ? "Last confirmed operation · " +
                    current.lastConfirmedOperation.action +
                    " · " +
                    adminTime(current.lastConfirmedOperation.at)
                  : "No confirmed operation on record."}
            </p>
            <p className="co-meta">
              Composer read saved records {adminTime(data.checkedAt)}. Run a
              connection check for the current app state.
            </p>
            {current.pages?.length ? (
              <ul>
                {current.pages.map((page, index) => (
                  <li key={index}>
                    <a href={"/s/" + page.slug}>Open /s/{page.slug}</a>
                    <span>
                      Publication {page.publication} · configuration{" "}
                      {page.configuration}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {current.pages === null
                  ? "Published pages couldn’t be checked."
                  : "No visible link confirmed in the latest 50 published stacks."}
              </p>
            )}
            <details>
              <summary>Source, settings and recovery</summary>
              <dl>
                {Object.entries({
                  Resource: current.id,
                  "Saved configuration": current.revision ?? "Unknown",
                  Source: current.source ?? "Unknown",
                  "Configuration digest": current.digest ?? "Unknown",
                  "Saved resource version": current.version,
                  "Worker version": "Not checked",
                }).map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <p>
                An approved copy can include up to eight original contributions
                with images. There’s no proof of a full backup or restore here.
                Rolling back code leaves app data unchanged.
              </p>
              <a
                href={
                  root + "resources?" + scope + "#ri-resource-" + current.id
                }
              >
                Settings and operation history
              </a>
            </details>
            {current.bindings
              .filter((b) => b.stackStatus !== "archived")
              .map((b) => (
                <a
                  className="co-maintain"
                  key={b.stackId + b.instanceId}
                  href={maintenanceAddress(
                    current,
                    b,
                    workspace.id,
                    target.environment,
                  )}
                >
                  Check {b.stackName} · {b.instanceLabel}
                </a>
              ))}
          </div>
        </section>
      )}
    </>
  );
}
