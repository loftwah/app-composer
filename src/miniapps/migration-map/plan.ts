// No DOM, storage, provider or network access. All input remains untrusted.
export const version = "maestro.migration-map/1";
export const actions = [
  "review",
  "keep",
  "move",
  "404",
  "410",
  "exclude",
] as const;
export const statuses = ["301", "308", "302", "307"] as const;
export const columns = [
  "from",
  "to",
  "action",
  "status",
  "query",
  "reason",
  "evidence",
  "locale",
] as const;
export const maxRows = 200;
export const maxBytes = 2 * 1024 * 1024;
export type Route = Record<(typeof columns)[number], string>;
export type Row = { id: number; original: Route; current: Route };
export type Plan = {
  version: typeof version;
  oldSite: string;
  newSite: string;
  rows: Row[];
};
const fail = (message: string): never => {
  throw new Error(message);
};
const bytes = (text: string) => new TextEncoder().encode(text).length;
const validChoice = (choices: readonly string[], value: string) =>
  choices.includes(value);
const record = (
  data: unknown,
  keys: readonly string[],
): data is Record<string, unknown> =>
  typeof data === "object" &&
  data !== null &&
  !Array.isArray(data) &&
  Object.keys(data).length === keys.length &&
  keys.every((key) => Object.hasOwn(data, key));
export function row(
  id: number,
  from = "",
  to = "",
  action = "review",
  reason = "",
  evidence = "Manual entry",
  status = "301",
  query = "drop",
  locale = "",
): Row {
  const original = {
    from,
    to,
    action,
    status,
    query,
    reason,
    evidence,
    locale,
  };
  return { id, original, current: { ...original } };
}
export function example(): Plan {
  const sample = "Fictional Macedon Weekender exercise";
  return {
    version,
    oldSite: "https://weekender.example",
    newSite: "https://weekender.example",
    rows: [
      row(
        1,
        "/guide/",
        "/weekend-guide/",
        "move",
        "The old guide has a new address.",
        sample,
      ),
      row(2, "/about/", "", "keep", "", sample),
      row(
        3,
        "/policy/",
        "",
        "move",
        "The policy now sits under About.",
        sample,
      ),
      row(
        4,
        "/?p=123",
        "/weekend-guide/",
        "review",
        "WordPress ID. Check the original post before assigning it.",
        sample,
      ),
      row(
        5,
        "/winter-2021/",
        "",
        "410",
        "The event ended and has no replacement.",
        sample,
      ),
    ],
  };
}
function checkRoute(route: unknown): asserts route is Route {
  if (
    !record(route, columns) ||
    columns.some(
      (k) =>
        typeof route[k] !== "string" ||
        (route[k] as string).length > (k === "from" || k === "to" ? 2048 : 400),
    )
  )
    fail(
      "Check the columns. Addresses can use 2,048 characters and notes can use 400.",
    );
  const r = route as Route;
  if (/[\r\n]/.test(r.from + r.to + r.locale))
    fail("Keep addresses and language labels on one line.");
  if (
    !validChoice(actions, r.action) ||
    !validChoice(statuses, r.status) ||
    !validChoice(["drop", "preserve"], r.query)
  )
    fail(
      "Check the decision, status and query columns. Unknown values were not imported.",
    );
}
export function checkPlan(data: unknown): asserts data is Plan {
  if (
    !record(data, ["version", "oldSite", "newSite", "rows"]) ||
    data.version !== version ||
    ![data.oldSite, data.newSite].every(
      (x) => typeof x === "string" && x.length <= 512 && !/[\r\n]/.test(x),
    ) ||
    !Array.isArray(data.rows) ||
    !data.rows.length ||
    data.rows.length > maxRows
  )
    throw Error("Open a version 1 Migration Map plan with 1 to 200 rows.");
  const ids = new Set<number>();
  for (const item of data.rows) {
    if (
      !record(item, ["id", "original", "current"]) ||
      typeof item.id !== "number" ||
      !Number.isSafeInteger(item.id) ||
      item.id < 1 ||
      item.id > 1e6 ||
      ids.has(item.id)
    )
      throw Error("Use a different positive number for every row.");
    ids.add(item.id);
    checkRoute(item.original);
    checkRoute(item.current);
  }
}
// Commas, CRLF, embedded newlines and doubled quotes. Reject stray quoting
// rather than guessing which column carries a decision.
export function parseCSV(text: string, oldSite: string, newSite: string): Plan {
  if (text.length > 524288 || bytes(text) > 524288)
    fail("Choose a CSV no larger than 512 KiB.");
  const records: string[][] = [];
  let cells: string[] = [],
    value = "",
    inQuotes = false,
    closed = false;
  const cell = () => {
    if (cells.length >= columns.length)
      fail("Too many columns. Quote any address containing a comma.");
    cells.push(value);
    value = "";
    closed = false;
  };
  const end = () => {
    cell();
    records.push(cells);
    cells = [];
    if (records.length > maxRows + 1)
      fail("Split the inventory into files of up to 200 routes.");
  };
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (inQuotes) {
      if (c !== '"') value += c;
      else if (input[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        inQuotes = false;
        closed = true;
      }
    } else if (c === ",") cell();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && input[i + 1] === "\n") i++;
      end();
    } else if (closed) fail("Unexpected text after a closing quote.");
    else if (c === '"' && !value) inQuotes = true;
    else if (c === '"')
      fail("Quote the complete cell and double any quotes inside it.");
    else value += c;
    if (value.length > 2048)
      fail("A CSV cell is longer than 2,048 characters.");
  }
  if (inQuotes) fail("Close the last quoted cell.");
  if (cells.length || value || closed) end();
  const names = records.shift();
  const header = names?.join(",");
  if (names?.some((name) => name.includes(",")))
    fail("Use separate header cells for each column.");
  if (header !== "from,to" && header !== columns.join(","))
    throw Error("Start with from,to or the eight column names shown here.");
  const rows = records.map((parts, i) => {
    const [from, to, action, status, query, reason, evidence, locale] = parts;
    if (parts.length !== (header === "from,to" ? 2 : 8))
      fail("Check the column count in row " + (i + 1) + ".");
    if (parts.length === 8 && (!action || !status || !query))
      fail(
        "Choose a decision, status and query setting for row " + (i + 1) + ".",
      );
    return row(
      i + 1,
      from,
      to,
      action ?? "review",
      reason,
      evidence ?? "CSV row " + (i + 1),
      status,
      query,
      locale,
    );
  });
  const plan = { version, oldSite, newSite, rows } as Plan;
  checkPlan(plan);
  return plan;
}
function address(raw: string, site?: string): URL | null {
  // Reject constructs URL would silently discard, coerce or resolve as traversal.
  if (
    !raw ||
    /[\s\p{Cc}\p{Cf}\\<>"*]/u.test(raw) ||
    /%(?![0-9a-f]{2})|%(?:2f|5c|25|0[0-9a-f]|1[0-9a-f]|7f)/i.test(raw)
  )
    return null;
  const relative = raw.startsWith("/") && !raw.startsWith("//");
  if (!relative && !/^https?:\/\/[^/?#:@%]+(?:[/?#]|$)/i.test(raw)) return null;
  const path = raw.split(/[?#]/)[0].replace(/^https?:\/\//i, "");
  if (path.includes("//") || /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(path))
    return null;
  try {
    const url = new URL(raw, site);

    if (
      !url.hostname.includes(".") ||
      url.hostname.length > 253 ||
      url.hostname
        .split(".")
        .some(
          (label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label),
        ) ||
      /^\d+$/.test(url.hostname.split(".").at(-1)!)
    )
      return null;
    if (url.href.length > 32768 || url.username || url.password || url.port)
      return null;
    if (/[\p{Cc}\p{Cf}]/u.test(decodeURIComponent(url.href))) return null;
    return url;
  } catch {
    return null;
  }
}
function base(raw: string) {
  const url = address(raw);
  return url && url.pathname === "/" && !/[?#]/.test(raw) ? url.origin : null;
}
const key = (url: URL) =>
  url.origin +
  url.pathname.replace(/%[\da-f]{2}/gi, (code) => {
    const c = decodeURIComponentSafe(code);
    return /^[A-Za-z0-9_.~-]$/.test(c) ? c : code.toUpperCase();
  });
function decodeURIComponentSafe(code: string) {
  return String.fromCharCode(Number.parseInt(code.slice(1), 16));
}
const variant = (url: URL) =>
  url.hostname.replace(/^www\./, "") +
  decodeURIComponent(url.pathname)
    .normalize("NFC")
    .toLowerCase()
    .replace(/\/$/, "");
function group(map: Map<string, number[]>, key: string, id: number) {
  const list = map.get(key) ?? [];
  list.push(id);
  map.set(key, list);
}
export function analyse(plan: Plan) {
  checkPlan(plan);
  const old = base(plan.oldSite),
    next = base(plan.newSite);
  const sources = new Map<string, number[]>(),
    targets = new Map<string, number[]>(),
    variants = new Map<string, number[]>();
  const rows = plan.rows.map(({ id, current: r }, i) => {
    const errors: string[] = [],
      warnings: string[] = [];
    const from = address(r.from, old ?? undefined),
      to = address(r.to, next ?? undefined);
    const result = {
      id,
      source: from?.href ?? null,
      host: from?.hostname ?? null,
      target: to?.href ?? null,
      disposition: r.action,
      locale: r.locale || null,
      verification: "unverified",
      mode:
        r.action === "move"
          ? "bulk-exact"
          : r.action === "404" || r.action === "410"
            ? "origin-or-worker"
            : null,
      response:
        r.action === "move"
          ? r.status
          : r.action === "404" || r.action === "410"
            ? r.action
            : null,
      errors,
      warnings,
    };
    if (r.action === "exclude") {
      if (!r.reason.trim())
        errors.push(
          "Explain who will handle this address or why it is out of scope.",
        );
      return result;
    }
    if (!old || !next)
      errors.push(
        "Use a full site address without a path, port or query for each base.",
      );
    if (!from)
      errors.push(
        "Enter a source path or HTTP(S) address without a port, credentials, wildcard or ambiguous encoding.",
      );
    else {
      if (/[?#]/.test(r.from))
        errors.push(
          "Bulk cannot match a source query or fragment. Assign query routes to a Worker or exclude with a reason.",
        );
      if (!/[?#]/.test(r.from)) {
        group(sources, key(from), i);
        group(variants, variant(from), i);
      }
    }
    if (!r.evidence.trim()) errors.push("Record where you found this address.");
    if (r.action === "review")
      errors.push("Choose whether this address stays, moves or retires.");
    if (r.action === "move") {
      if (!r.reason.trim())
        errors.push("Explain why the old address must change.");
      if (!to)
        errors.push(
          "Enter the final destination, for example /about/editorial-policy/.",
        );
      else {
        group(targets, key(to), i);
        if (to.protocol !== "https:")
          errors.push("Choose an HTTPS destination.");
        if (to.pathname === "/" && from?.pathname !== "/")
          errors.push(
            "Find the equivalent page instead of redirecting missing content to the homepage.",
          );
        if (
          [...to.searchParams.keys()].some((k) =>
            /pass|token|auth|secret|preview|nonce|signature|^key$|^code$/i.test(
              k,
            ),
          )
        )
          errors.push(
            "Remove preview links and private parameters from the destination.",
          );
        if (r.query === "preserve" && r.to.includes("?"))
          errors.push(
            "Preserving the incoming query conflicts with the destination query.",
          );
        if (from && from.host !== to.host)
          warnings.push("Check ownership, proxying and TLS for both hosts.");
      }
      if (r.query === "preserve")
        errors.push(
          "Bulk would forward every query, including preview tokens. Use a Worker to allow only necessary parameters or choose Drop.",
        );
      if (["302", "307"].includes(r.status))
        warnings.push(
          "Temporary redirect. Choose 301 or 308 for a permanent move.",
        );
    } else if (r.action !== "review") {
      if (r.to)
        errors.push("Clear the destination for a kept or retired address.");
      if (r.action !== "keep" && !r.reason.trim())
        errors.push("Record why this page is retired.");
      if (r.action !== "keep")
        warnings.push(
          "Serve " +
            r.action +
            " at the origin or Worker. Bulk cannot return it.",
        );
    }
    return result;
  });
  for (const [i, { current: r }] of plan.rows.entries()) {
    const line = rows[i];
    if (!line.source || r.action === "exclude") continue;
    const url = new URL(line.source);
    const ids = sources.get(key(url)) ?? [];
    if (ids.length > 1) {
      const distinct = new Set(
        ids.map((j) =>
          JSON.stringify([
            rows[j].target,
            plan.rows[j].current.action,
            plan.rows[j].current.status,
            plan.rows[j].current.query,
          ]),
        ),
      );
      line.errors.push(
        distinct.size === 1
          ? "Duplicate source. Keep one rule."
          : "Conflicting decisions for this source. Choose one.",
      );
    }
    if ((variants.get(variant(url))?.length ?? 0) > 1)
      line.warnings.push(
        "Check case, slash, encoding, scheme and www variants separately.",
      );
    if (r.action !== "move" || !line.target) continue;
    const target = key(new URL(line.target));
    if ((targets.get(target)?.length ?? 0) > 1)
      line.warnings.push(
        "Several moves share this destination. Check relevance.",
      );
    let cursor = target;
    const visited = new Set([key(url)]);
    while (true) {
      if (visited.has(cursor)) {
        line.errors.push(
          cursor === key(url) && visited.size === 1
            ? "This rule redirects to itself."
            : "Redirect cycle. Choose a final destination.",
        );
        break;
      }
      visited.add(cursor);
      const matches = sources.get(cursor);
      if (!matches) break;
      const j = matches[0],
        decision = plan.rows[j].current.action;
      if (decision === "keep") break;
      if (decision !== "move" || !rows[j].target) {
        line.errors.push("The destination is unresolved or retired.");
        break;
      }
      cursor = key(new URL(rows[j].target!));
    }
    if (visited.size > 2)
      line.errors.push("Redirect chain. Point directly to the final page.");
  }
  const counts = Object.fromEntries(
    actions.map((action) => [
      action,
      plan.rows.filter((r) => r.current.action === action).length,
    ]),
  );
  const blocked = rows.filter((r) => r.errors.length).length;
  return { rows, counts, blocked, ready: !blocked && counts.move > 0 };
}
const quote = (url: string) => '"' + url.replaceAll('"', '""') + '"';
export function bulk(plan: Plan) {
  const report = analyse(plan);
  if (!report.ready)
    throw Error("Resolve every blocked row and include at least one move.");
  return (
    report.rows
      .flatMap((row, i) => {
        const r = plan.rows[i].current;
        return r.action === "move"
          ? [
              [
                quote(row.source!),
                quote(row.target!),
                r.status,
                "FALSE",
                "FALSE",
                "FALSE",
                "FALSE",
              ].join(","),
            ]
          : [];
      })
      .join("\r\n") + "\r\n"
  );
}
