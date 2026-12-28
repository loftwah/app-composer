import {
  analyse,
  checkPlan,
  maxBytes,
  staticVersion,
} from "../miniapps/migration-map/plan.ts";

// Keep raw URLs, file names, reasons and evidence out of the agent brief and spec.
async function digest(bytes: ArrayBuffer) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}
export async function migrationSummary(
  bytes: ArrayBuffer,
  review?: ArrayBuffer,
) {
  if (!bytes.byteLength || bytes.byteLength > maxBytes)
    throw Error("Check file size.");
  const input: unknown = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(bytes),
  );
  checkPlan(input);
  const result = analyse(input);
  const hash = await digest(bytes);
  if (review) {
    if (review.byteLength > 4 * maxBytes) throw Error();
    const report = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(review),
    );
    if (
      report.format !==
        (input.version === staticVersion
          ? "maestro.static-review/1"
          : "maestro.bulk-review/1") ||
      report.planSHA256 !== hash ||
      JSON.stringify(report.plan) !== JSON.stringify(input) ||
      JSON.stringify(report.review) !== JSON.stringify(result)
    )
      throw Error();
  }
  const { keep, move, exclude, review: undecided } = result.counts;
  const outcome = [
    result.rows.length +
      " entries · " +
      keep +
      " kept · " +
      move +
      " moves · " +
      result.counts["404"] +
      " planned 404 · " +
      result.counts["410"] +
      " planned 410 · " +
      exclude +
      " excluded · " +
      undecided +
      " undecided · " +
      result.blocked +
      " blocked.",
    result.destinations
      ? result.destinations.matched +
        " matched against the supplied inventory. " +
        result.destinations.issues +
        " destination issues."
      : "No destination inventory supplied.",
  ];
  const text = [
    "Migration Map · " +
      (input.version === staticVersion
        ? "Workers static assets"
        : "Bulk Redirects") +
      " · " +
      input.version,
    "Private plan SHA-256 " + hash,
    review
      ? "Review SHA-256 " +
        (await digest(review)) +
        ". The plan hash, entries and offline findings match."
      : "Use only a review whose planSHA256 matches this file.",
    ...outcome,
    "Offline review only. Preserve working addresses. Review blocked entries, query handling, precedence and rollback before cutover. Name the old domain owner and who renews TLS and keeps redirects running after WordPress stops. No routes, files or authority to deploy are included.",
  ].join("\n");
  return { text, summary: outcome.join(" ") };
}

export function bindMigrationSummary(
  snapshot: () => string,
  changed: () => void,
) {
  const file = document.querySelector<HTMLInputElement>("#migration-file")!;
  const status = document.querySelector<HTMLElement>("#migration-status")!;
  const preview = document.querySelector<HTMLElement>("#migration-preview")!;
  const counts = document.querySelector<HTMLElement>("#migration-counts")!;
  const details =
    document.querySelector<HTMLDetailsElement>("#migration-details")!;
  const apply = document.querySelector<HTMLButtonElement>("#migration-apply")!;
  const clear = document.querySelector<HTMLButtonElement>("#migration-clear")!;
  let generation = 0,
    candidate = "",
    draft = "",
    attached = false;
  function reset(message: string) {
    generation++;
    candidate = "";
    draft = "";
    attached = false;
    apply.hidden = clear.hidden = true;
    preview.textContent = "";
    counts.textContent = "";
    details.open = false;
    counts.hidden = details.hidden = true;
    status.textContent = message;
  }
  file.onchange = async () => {
    const selection = Array.from(file.files ?? []);
    file.value = "";
    if (!selection.length) return;
    reset("Reading the plan in this tab…");
    changed();
    const here = generation;
    clear.hidden = false;
    try {
      const before = snapshot();
      if (selection.length > 2 || selection.some((f) => f.size > 4 * maxBytes))
        throw Error();
      const pair = await Promise.all(selection.map((f) => f.arrayBuffer()));
      if (pair.length === 2 && pair[0].byteLength <= 4 * maxBytes) {
        const first = JSON.parse(
          new TextDecoder("utf-8", { fatal: true }).decode(pair[0]),
        );
        if (first?.format) pair.reverse();
      }
      const { text, summary } = await migrationSummary(pair[0], pair[1]);
      if (here !== generation) return;
      if (before !== snapshot()) {
        reset("The draft changed while reading. Choose the plan again.");
        return;
      }
      draft = before;
      candidate = text;
      preview.textContent = text;
      counts.textContent = summary;
      counts.hidden = details.hidden = apply.hidden = false;
      status.textContent = pair[1]
        ? "Plan and review match. Nothing attached yet."
        : "Plan checked. Nothing attached yet.";
    } catch {
      if (here === generation)
        reset(
          "Choose a valid private plan up to 2 MiB and optionally its matching report up to 8 MiB. Finish the app details first. Nothing is attached.",
        );
    }
  };
  clear.onclick = () => {
    reset(
      "Removed from this tab and the current brief. Existing copies are unchanged.",
    );
    changed();
  };
  apply.onclick = () => {
    try {
      if (!candidate || snapshot() !== draft) throw Error();
      attached = true;
      apply.hidden = true;
      status.textContent =
        "Attached to the current agent brief only. Editing the app removes it.";
      changed();
    } catch {
      reset("The draft changed. Choose your plan again.");
      changed();
    }
  };
  return (current: string) => {
    if (candidate && draft !== current)
      reset(
        "The app changed. Choose the plan again to review it against this draft.",
      );
    return attached ? "\n\n" + candidate : "";
  };
}
