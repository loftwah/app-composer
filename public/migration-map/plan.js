// No DOM, storage, provider or network access. All input remains untrusted.
export const version = "maestro.migration-map/1";
export const staticVersion = "maestro.migration-map/3";
export const inventoryVersion = "maestro.migration-map/2";
export const actions = [
    "review",
    "keep",
    "move",
    "404",
    "410",
    "exclude",
];
export const statuses = ["301", "308", "302", "307"];
export const columns = [
    "from",
    "to",
    "action",
    "status",
    "query",
    "reason",
    "evidence",
    "locale",
];
export const maxRows = 200;
export const maxBytes = 2 * 1024 * 1024;
const fail = (message) => {
    throw new Error(message);
};
const bytes = (text) => new TextEncoder().encode(text).length;
const validChoice = (choices, value) => choices.includes(value);
const record = (data, keys) => typeof data === "object" &&
    data !== null &&
    !Array.isArray(data) &&
    Object.keys(data).length === keys.length &&
    keys.every((key) => Object.hasOwn(data, key));
export function row(id, from = "", to = "", action = "review", reason = "", evidence = "Manual entry", status = "301", query = "drop", locale = "") {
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
export function example() {
    const sample = "Fictional Macedon Weekender exercise";
    return {
        version,
        oldSite: "https://weekender.example",
        newSite: "https://weekender.example",
        rows: [
            row(1, "/guide/", "/weekend-guide/", "move", "The old guide has a new address.", sample),
            row(2, "/about/", "", "keep", "", sample),
            row(3, "/policy/", "", "move", "The policy now sits under About.", sample),
            row(4, "/?p=123", "/weekend-guide/", "review", "WordPress ID. Check the original post before assigning it.", sample),
            row(5, "/winter-2021/", "", "410", "The event ended and has no replacement.", sample),
        ],
    };
}
function checkRoute(route, assets = false) {
    if (!record(route, columns) ||
        columns.some((k) => typeof route[k] !== "string" ||
            route[k].length > (k === "from" || k === "to" ? 2048 : 400)))
        fail("Check the columns. Addresses can use 2,048 characters and notes can use 400.");
    const r = route;
    if (/[\r\n]/.test(r.from + r.to + r.locale))
        fail("Keep addresses and language labels on one line.");
    if (!validChoice(actions, r.action) ||
        !(validChoice(statuses, r.status) || (assets && r.status === "303")) ||
        !validChoice(["drop", "preserve"], r.query))
        fail("Check the decision, status and query columns. Unknown values were not imported.");
}
export function checkPlan(data) {
    if (!((record(data, ["version", "oldSite", "newSite", "rows"]) &&
        data.version === version) ||
        (record(data, [
            "version",
            "oldSite",
            "newSite",
            "rows",
            "destinations",
        ]) &&
            data.version === inventoryVersion) ||
        ((record(data, ["version", "oldSite", "newSite", "rows", "mode"]) ||
            record(data, [
                "version",
                "oldSite",
                "newSite",
                "rows",
                "mode",
                "destinations",
            ])) &&
            data.version === staticVersion &&
            data.mode === "workers-static")) ||
        ![data.oldSite, data.newSite].every((x) => typeof x === "string" && x.length <= 512 && !/[\r\n]/.test(x)) ||
        !Array.isArray(data.rows) ||
        !data.rows.length ||
        data.rows.length > maxRows)
        throw Error("Open a version 1, 2 or 3 Migration Map plan with 1 to 200 rows.");
    if ("destinations" in data)
        checkInventory(data.destinations);
    const ids = new Set();
    for (const item of data.rows) {
        if (!record(item, ["id", "original", "current"]) ||
            typeof item.id !== "number" ||
            !Number.isSafeInteger(item.id) ||
            item.id < 1 ||
            item.id > 1e6 ||
            ids.has(item.id))
            throw Error("Use a different positive number for every row.");
        ids.add(item.id);
        checkRoute(item.original, data.version === staticVersion);
        checkRoute(item.current, data.version === staticVersion);
    }
}
// Commas, CRLF, embedded newlines and doubled quotes. Reject stray quoting
// rather than guessing which column carries a decision.
function readCells(text) {
    if (text.length > 524288 || bytes(text) > 524288)
        fail("Choose a CSV no larger than 512 KiB.");
    const records = [];
    let cells = [], value = "", inQuotes = false, closed = false;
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
            if (c !== '"')
                value += c;
            else if (input[i + 1] === '"') {
                value += '"';
                i++;
            }
            else {
                inQuotes = false;
                closed = true;
            }
        }
        else if (c === ",")
            cell();
        else if (c === "\n" || c === "\r") {
            if (c === "\r" && input[i + 1] === "\n")
                i++;
            end();
        }
        else if (closed)
            fail("Unexpected text after a closing quote.");
        else if (c === '"' && !value)
            inQuotes = true;
        else if (c === '"')
            fail("Quote the complete cell and double any quotes inside it.");
        else
            value += c;
        if (value.length > 2048)
            fail("A CSV cell is longer than 2,048 characters.");
    }
    if (inQuotes)
        fail("Close the last quoted cell.");
    if (cells.length || value || closed)
        end();
    return records;
}
export function parseCSV(text, oldSite, newSite) {
    const records = readCells(text);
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
            fail("Choose a decision, status and query setting for row " + (i + 1) + ".");
        return row(i + 1, from, to, action ?? "review", reason, evidence ?? "CSV row " + (i + 1), status, query, locale);
    });
    const plan = { version, oldSite, newSite, rows };
    checkPlan(plan);
    return plan;
}
function address(raw, site) {
    // Reject constructs URL would silently discard, coerce or resolve as traversal.
    if (!raw ||
        /[\s\p{Cc}\p{Cf}\\<>"*]/u.test(raw) ||
        /%(?![0-9a-f]{2})|%(?:2f|5c|25|0[0-9a-f]|1[0-9a-f]|7f)/i.test(raw))
        return null;
    const relative = raw.startsWith("/") && !raw.startsWith("//");
    if (!relative && !/^https?:\/\/[^/?#:@%]+(?:[/?#]|$)/i.test(raw))
        return null;
    const path = raw.split(/[?#]/)[0].replace(/^https?:\/\//i, "");
    if (path.includes("//") || /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(path))
        return null;
    try {
        const url = new URL(raw, site);
        if (!url.hostname.includes(".") ||
            url.hostname.length > 253 ||
            url.hostname
                .split(".")
                .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
            /^\d+$/.test(url.hostname.split(".").at(-1)))
            return null;
        if (url.href.length > 32768 || url.username || url.password || url.port)
            return null;
        if (/[\p{Cc}\p{Cf}]/u.test(decodeURIComponent(url.href)))
            return null;
        return url;
    }
    catch {
        return null;
    }
}
function hasPrivateParameters(url) {
    return [
        ...url.searchParams.keys(),
        ...new URLSearchParams(url.hash.slice(1)).keys(),
    ].some((k) => /pass|token|auth|secret|preview|nonce|signature|^key$|^code$/i.test(k));
}
function safeObservationURL(raw) {
    const url = raw.length <= 32768 ? address(raw) : null;
    return url && !hasPrivateParameters(url);
}
function base(raw) {
    const url = address(raw);
    return url && url.pathname === "/" && !/[?#]/.test(raw) ? url.origin : null;
}
const key = (url) => url.origin +
    url.pathname.replace(/%[\da-f]{2}/gi, (code) => {
        const c = decodeURIComponentSafe(code);
        return /^[A-Za-z0-9_.~-]$/.test(c) ? c : code.toUpperCase();
    });
function decodeURIComponentSafe(code) {
    return String.fromCharCode(Number.parseInt(code.slice(1), 16));
}
const variant = (url) => url.hostname.replace(/^www\./, "") +
    decodeURIComponent(url.pathname)
        .normalize("NFC")
        .toLowerCase()
        .replace(/\/$/, "");
function group(map, key, id) {
    const list = map.get(key) ?? [];
    list.push(id);
    map.set(key, list);
}
function checkInventory(items) {
    if (!Array.isArray(items) || !items.length || items.length > maxRows)
        throw Error("Supply 1 to 200 destination addresses.");
    const seen = new Set();
    for (const [i, entry] of items.entries()) {
        if (!record(entry, ["url", "locale", "kind"]) ||
            typeof entry.url !== "string" ||
            entry.url.length > 2048 ||
            typeof entry.locale !== "string" ||
            !/^([a-z]{2,8}(-[a-z0-9]{1,8})*)?$/i.test(entry.locale) ||
            entry.locale.length > 64 ||
            typeof entry.kind !== "string" ||
            !["page", "asset", "redirect", "error", "protected"].includes(entry.kind))
            throw Error("Check the language and page type on destination " + (i + 1) + ".");
        const url = address(entry.url);
        if (!url || url.protocol !== "https:" || /[?#]/.test(entry.url))
            throw Error("Use a full HTTPS address without a query or fragment on destination " +
                (i + 1) +
                ".");
        if (seen.has(key(url)))
            throw Error("Destination " +
                (i + 1) +
                " repeats an address. Keep one record per page.");
        seen.add(key(url));
    }
}
export function parseInventory(text) {
    const [header, ...items] = readCells(text);
    if (header?.length !== 3 || header.join(",") !== "url,locale,kind")
        throw Error("Start the destination CSV with url,locale,kind.");
    const result = items.map((cells, i) => {
        if (cells.length !== 3)
            throw Error("Use three columns on destination " + (i + 1) + ".");
        return { url: cells[0], locale: cells[1], kind: cells[2] };
    });
    checkInventory(result);
    return result;
}
export function comparePlans(current, previous) {
    checkPlan(current);
    checkPlan(previous);
    const index = (plan) => plan.rows.map(({ id, current: r }) => {
        const source = address(r.from, base(plan.oldSite) ?? undefined);
        const target = address(r.to, base(plan.newSite) ?? undefined);
        return {
            id,
            source: source?.href ?? null,
            decision: {
                ...r,
                from: source?.href ?? r.from,
                to: target?.href ?? r.to,
            },
        };
    });
    const before = index(previous), after = index(current);
    const rows = after.map((entry) => {
        const earlier = before.filter((other) => entry.source && entry.source === other.source);
        const prior = earlier[0];
        if (!prior)
            return { id: entry.id, state: "new", prior: null };
        if (earlier.length !== 1 ||
            after.filter((other) => other.source === entry.source).length !== 1)
            return { id: entry.id, state: "ambiguous", prior: null };
        const changed = columns.some((key) => entry.decision[key] !== prior.decision[key]);
        return { id: entry.id, state: changed ? "changed" : "same", prior };
    });
    return {
        rows,
        removed: before
            .filter((old) => !old.source || !after.some((entry) => entry.source === old.source))
            .map(({ id, source }) => ({ id, source })),
    };
}
export function analyse(plan) {
    checkPlan(plan);
    const assets = plan.version === staticVersion;
    const old = base(plan.oldSite), next = base(plan.newSite);
    const inventory = new Map((plan.destinations ?? []).map((item) => [key(new URL(item.url)), item]));
    const variantsByAddress = new Map();
    plan.destinations?.forEach((entry, i) => group(variantsByAddress, variant(new URL(entry.url)), i));
    const used = new Set();
    const sources = new Map(), targets = new Map(), variants = new Map();
    const rows = plan.rows.map(({ id, current: r }, i) => {
        const errors = [], warnings = [];
        const from = address(r.from, old ?? undefined), to = address(r.to, next ?? undefined);
        const result = {
            id,
            source: from?.href ?? null,
            host: from?.hostname ?? null,
            target: to?.href ?? null,
            disposition: r.action,
            locale: r.locale || null,
            verification: "unverified",
            collision: false,
            inventory: plan.destinations ? "not applicable" : "not supplied",
            destination: null,
            mode: r.action === "move"
                ? assets
                    ? "workers-static"
                    : "bulk-exact"
                : r.action === "404" || r.action === "410"
                    ? "origin-or-worker"
                    : null,
            response: r.action === "move"
                ? r.status
                : r.action === "404" || r.action === "410"
                    ? r.action
                    : null,
            errors,
            warnings,
        };
        if (r.action === "exclude") {
            if (!r.reason.trim())
                errors.push("Explain who will handle this address or why it is out of scope.");
            return result;
        }
        if (!old || !next)
            errors.push("Use a full site address without a path, port or query for each base.");
        if (!from)
            errors.push("Enter a source path or HTTP(S) address without a port, credentials, wildcard or ambiguous encoding.");
        else {
            if (/[?#]/.test(r.from))
                errors.push((assets ? "Static assets" : "Bulk") +
                    " cannot match a source query or fragment. Assign query routes to a Worker or exclude with a reason.");
            if (!/[?#]/.test(r.from)) {
                group(sources, key(from), i);
                group(variants, variant(from), i);
            }
        }
        if (plan.destinations && (r.action === "move" || r.action === "keep")) {
            const final = r.action === "move" ? to : from;
            const entry = final ? inventory.get(key(final)) : undefined;
            result.destination = entry ?? null;
            result.inventory = "missing";
            if (!entry) {
                const alternatives = final
                    ? (variantsByAddress.get(variant(final)) ?? [])
                    : [];
                errors.push(alternatives.length === 1
                    ? "No exact destination. Check this variant before editing: " +
                        plan.destinations[alternatives[0]].url
                    : "The final address is missing from the supplied destinations. Check its host, spelling and slash.");
            }
            else {
                used.add(entry);
                result.inventory = "matched";
                if (entry.kind !== "page" && entry.kind !== "asset") {
                    result.inventory = "unusable";
                    errors.push("The supplied destination is marked " +
                        entry.kind +
                        ". Choose a final public page or asset.");
                }
                if (r.locale && entry.locale.toLowerCase() !== r.locale.toLowerCase()) {
                    result.inventory = "language mismatch";
                    errors.push("Check the equivalent language page. Inventory language: " +
                        (entry.locale || "unknown") +
                        ".");
                }
                if (!r.locale && entry.locale)
                    warnings.push("Confirm the source language against " + entry.locale + ".");
                if (final?.search || final?.hash)
                    warnings.push("Only the page address matched. Check the query or fragment separately.");
            }
        }
        if (plan.destinations &&
            from &&
            (r.action === "404" || r.action === "410" || r.action === "move")) {
            const existing = inventory.get(key(from));
            if (existing && ["page", "asset", "protected"].includes(existing.kind)) {
                result.collision = true;
                errors.push("This address is still listed as a destination. Resolve the collision before moving or retiring it.");
            }
        }
        if (!r.evidence.trim())
            errors.push("Record where you found this address.");
        if (r.action === "review")
            errors.push("Choose whether this address stays, moves or retires.");
        if (r.action === "move") {
            if (!r.reason.trim())
                errors.push("Explain why the old address must change.");
            if (!to)
                errors.push("Enter the final destination, for example /about/editorial-policy/.");
            else {
                group(targets, key(to), i);
                if (to.protocol !== "https:")
                    errors.push("Choose an HTTPS destination.");
                if (to.pathname === "/" && from?.pathname !== "/")
                    errors.push("Find the equivalent page instead of redirecting missing content to the homepage.");
                if (hasPrivateParameters(to))
                    errors.push("Remove preview links and private parameters from the destination.");
                if (r.query === "preserve" && r.to.includes("?"))
                    errors.push("Preserving the incoming query conflicts with the destination query.");
                if (from && from.host !== to.host)
                    warnings.push("Check ownership, proxying and TLS for both hosts.");
            }
            if (r.query === "preserve")
                errors.push((assets ? "Static assets" : "Bulk") +
                    " would forward every query, including preview tokens. Use a Worker to allow only necessary parameters or choose Drop.");
            if (assets && from && to) {
                if (!old ||
                    old !== next ||
                    from.origin !== old ||
                    to.origin !== old ||
                    from.protocol !== "https:")
                    errors.push("Static rules cannot match a source host. Use one HTTPS origin for both sites and all moves, or use a Worker.");
                if (!staticPath(from.pathname) ||
                    !staticPath(to.pathname) ||
                    to.hash ||
                    r.to.includes("#"))
                    errors.push("Use literal ASCII paths. Resolve encoded paths, placeholders, fragments and wildcards with a Worker.");
                if (!fixedQuery.test(to.search))
                    errors.push("A bare static destination forwards incoming queries. Set a fixed public query such as ?via=archive or choose Bulk to drop queries.");
                if (staticLine(from, to, r.status).length > 1000)
                    errors.push("This rule exceeds the 1,000 character static limit.");
                warnings.push("Check that static assets serve this path. Earlier zone rules and Worker code can answer first.");
            }
            if (["302", "303", "307"].includes(r.status))
                warnings.push("Temporary redirect. Choose 301 or 308 for a permanent move.");
        }
        else if (r.action !== "review") {
            if (r.to)
                errors.push("Clear the destination for a kept or retired address.");
            if (r.action !== "keep" && !r.reason.trim())
                errors.push("Record why this page is retired.");
            if (r.action !== "keep")
                warnings.push("Serve " +
                    r.action +
                    " at the origin or Worker. This redirect file cannot return it.");
        }
        return result;
    });
    for (const [i, { current: r }] of plan.rows.entries()) {
        const line = rows[i];
        if (!line.source || r.action === "exclude")
            continue;
        const url = new URL(line.source);
        const ids = sources.get(key(url)) ?? [];
        if (ids.length > 1) {
            const distinct = new Set(ids.map((j) => JSON.stringify([
                rows[j].target,
                plan.rows[j].current.action,
                plan.rows[j].current.status,
                plan.rows[j].current.query,
            ])));
            line.errors.push(distinct.size === 1
                ? "Duplicate source. Keep one rule."
                : "Conflicting decisions for this source. Choose one.");
        }
        if ((variants.get(variant(url))?.length ?? 0) > 1)
            line.warnings.push("Check case, slash, encoding, scheme and www variants separately.");
        if (r.action !== "move" || !line.target)
            continue;
        const target = key(new URL(line.target));
        if ((targets.get(target)?.length ?? 0) > 1)
            line.warnings.push("Several moves share this destination. Check relevance.");
        let cursor = target;
        const visited = new Set([key(url)]);
        while (true) {
            if (visited.has(cursor)) {
                line.errors.push(cursor === key(url) && visited.size === 1
                    ? "This rule redirects to itself."
                    : "Redirect cycle. Choose a final destination.");
                break;
            }
            visited.add(cursor);
            const matches = sources.get(cursor);
            if (!matches)
                break;
            const j = matches[0], decision = plan.rows[j].current.action;
            if (decision === "keep")
                break;
            if (decision !== "move" || !rows[j].target) {
                line.errors.push("The destination is unresolved or retired.");
                break;
            }
            cursor = key(new URL(rows[j].target));
        }
        if (visited.size > 2)
            line.errors.push("Redirect chain. Point directly to the final page.");
    }
    const counts = Object.fromEntries(actions.map((action) => [
        action,
        plan.rows.filter((r) => r.current.action === action).length,
    ]));
    const blocked = rows.filter((r) => r.errors.length).length;
    const destinations = plan.destinations
        ? {
            total: inventory.size,
            matched: rows.filter((item) => item.inventory === "matched" && !item.collision).length,
            issues: rows.filter((item) => item.collision ||
                ["missing", "language mismatch", "unusable"].includes(item.inventory)).length,
            unused: plan.destinations.filter((item) => !used.has(item)),
        }
        : null;
    return {
        destinations,
        rows,
        counts,
        blocked,
        ready: !blocked && counts.move > 0,
    };
}
const quote = (url) => '"' + url.replaceAll('"', '""') + '"';
export function bulk(plan) {
    if (plan.version === staticVersion)
        throw Error("Choose Bulk before exporting a CSV.");
    const report = analyse(plan);
    if (!report.ready)
        throw Error("Resolve every blocked row and include at least one move.");
    return (report.rows
        .flatMap((row, i) => {
        const r = plan.rows[i].current;
        return r.action === "move"
            ? [
                [
                    quote(row.source),
                    quote(row.target),
                    r.status,
                    "FALSE",
                    "FALSE",
                    "FALSE",
                    "FALSE",
                ].join(","),
            ]
            : [];
    })
        .join("\r\n") + "\r\n");
}
// The owner can supply the public origin of a local WordPress export.
// Keep original links and reject cross-site or ambiguous rewrites as a group.
export function assignOrigin(plan, raw) {
    checkPlan(plan);
    const origin = base(raw);
    if (!origin || !origin.startsWith("https://"))
        throw Error("Enter a public HTTPS origin without a path.");
    const candidate = structuredClone(plan);
    for (const item of candidate.rows) {
        const value = item.original.from;
        const match = value.match(/^https?:\/\/[^/?#\\@\s]+(\/[^#]*)?$/i);
        if (!match || new URL(value).origin !== plan.oldSite)
            throw Error("Check the export. Assign a public origin only to links from one site.");
        const updated = origin + (match[1] || "/");
        if (!address(updated) || updated.length > 2048)
            throw Error("A link cannot be assigned safely to this origin. Check each path separately.");
        item.current.from = updated;
        item.current.evidence += " · owner-supplied public origin";
    }
    candidate.oldSite = origin;
    candidate.newSite = origin;
    checkPlan(candidate);
    return candidate;
}
export function exactKeeps(plan) {
    if (!plan.destinations)
        return [];
    const proposed = structuredClone(plan);
    for (const { current: r } of proposed.rows) {
        if (r.action === "review" && !r.to && !r.reason)
            r.action = "keep";
    }
    const { rows } = analyse(proposed);
    return rows.flatMap((r, i) => plan.rows[i].current.action === "review" &&
        r.disposition === "keep" &&
        r.inventory === "matched" &&
        !r.errors.length &&
        !r.warnings.length &&
        r.source === new URL(r.destination.url).href
        ? [r.id]
        : []);
}
export function evidenceTemplate(plan, planSHA256) {
    const review = analyse(plan);
    if (review.blocked)
        throw Error("Resolve blocked entries before preparing a routing check.");
    const routes = review.rows.filter((r) => r.disposition !== "exclude");
    if (!routes.length)
        throw Error("Include at least one address in the plan.");
    return {
        format: "maestro.route-observations/1",
        planSHA256,
        account: "",
        environment: "",
        release: "",
        checkedAt: "",
        routes: routes.map((r) => ({
            id: r.id,
            source: r.source,
            hops: [
                { url: r.source, status: null },
                ...(r.disposition === "move" ? [{ url: r.target, status: null }] : []),
            ],
            content: "",
            canonical: "",
            locale: "",
        })),
    };
}
export function assessEvidence(plan, planSHA256, input) {
    if (!record(input, [
        "format",
        "planSHA256",
        "account",
        "environment",
        "release",
        "checkedAt",
        "routes",
    ]) ||
        input.format !== "maestro.route-observations/1" ||
        input.planSHA256 !== planSHA256)
        throw Error("Use a route receipt for this exact saved plan. Edits and reordering change the hash.");
    if (![input.account, input.environment, input.release].every((s) => typeof s === "string" && /^[\w.-][\w. -]{0,119}$/.test(s)) ||
        typeof input.checkedAt !== "string" ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(input.checkedAt) ||
        !Number.isFinite(Date.parse(input.checkedAt)) ||
        new Date(input.checkedAt).toISOString() !==
            input.checkedAt.replace(/(?<!\.\d{3})Z$/, ".000Z") ||
        Date.parse(input.checkedAt) > Date.now() ||
        !Array.isArray(input.routes) ||
        !input.routes.length ||
        input.routes.length > maxRows)
        throw Error("Supply account, environment, release, UTC check time and 1 to 200 tested routes.");
    const expected = evidenceTemplate(plan, planSHA256);
    const review = analyse(plan);
    const seen = new Set();
    const results = input.routes.map((item) => {
        if (!record(item, [
            "id",
            "source",
            "hops",
            "content",
            "canonical",
            "locale",
        ]) ||
            typeof item.id !== "number" ||
            seen.has(item.id) ||
            !Array.isArray(item.hops) ||
            !item.hops.length ||
            item.hops.length > 10 ||
            typeof item.locale !== "string" ||
            item.locale.length > 64 ||
            !/^([a-z]{2,8}(-[a-z0-9]{1,8})*)?$/i.test(item.locale) ||
            typeof item.canonical !== "string" ||
            typeof item.content !== "string" ||
            !["equivalent", "absent", "error", "unrelated", "unknown"].includes(item.content))
            throw Error("Use one observation per entry, with content, locale, canonical and up to ten responses.");
        const id = item.id;
        seen.add(id);
        const route = expected.routes.find((r) => r.id === id);
        const entry = plan.rows.find((r) => r.id === id)?.current;
        if (!route ||
            !entry ||
            route.source !== item.source ||
            item.hops[0]?.url !== route.source)
            throw Error("Check the tested source and entry number against your plan.");
        const statuses = item.hops.map((h) => {
            if (!record(h, ["url", "status"]) ||
                typeof h.url !== "string" ||
                !safeObservationURL(h.url) ||
                typeof h.status !== "number" ||
                !Number.isInteger(h.status) ||
                h.status < 100 ||
                h.status > 599)
                throw Error("Each response needs an absolute address and numeric HTTP status.");
            return h.status;
        });
        const errors = [];
        const moved = entry.action === "move";
        const retired = entry.action === "404" || entry.action === "410";
        const final = route.hops.at(-1).url;
        if (statuses.length !== route.hops.length)
            errors.push("Unexpected number of responses.");
        if (moved &&
            (statuses[0] !== Number(entry.status) ||
                ![301, 308].includes(statuses[0])))
            errors.push("Expected one permanent redirect with the planned status.");
        if (item.hops.at(-1).url !== final)
            errors.push("Final address differs.");
        if (statuses.at(-1) !== (retired ? Number(entry.action) : 200))
            errors.push("Final HTTP status differs.");
        if (item.content !== (retired ? "absent" : "equivalent"))
            errors.push("Page content differs or is unconfirmed.");
        const destination = review.rows.find((r) => r.id === id)?.destination;
        const expectedLocale = entry.locale || destination?.locale;
        if (item.canonical !== "" && !safeObservationURL(item.canonical))
            throw Error("Check the reported canonical URL.");
        if (!(destination?.kind === "asset" && !item.canonical) &&
            item.canonical !==
                (retired
                    ? ""
                    : moved && plan.version === staticVersion
                        ? final.split("?")[0]
                        : final))
            errors.push("Canonical differs.");
        if (expectedLocale &&
            expectedLocale.toLowerCase() !== item.locale.toLowerCase())
            errors.push("Language differs.");
        return {
            id,
            statuses,
            errors,
            source: item.source,
            hops: item.hops,
            content: item.content,
            canonical: item.canonical,
            locale: item.locale,
        };
    });
    return {
        account: input.account,
        environment: input.environment,
        release: input.release,
        checkedAt: input.checkedAt,
        results,
        missing: expected.routes.filter((r) => !seen.has(r.id)).map((r) => r.id),
    };
}
// Deliberately narrow Workers profile. A query-free target inherits the full
// request query. This profile always replaces it with an explicit public label.
const fixedQuery = /^\?via=[a-z0-9-]{1,32}$/;
const staticPath = (path) => /^\/[a-zA-Z0-9._~/-]*$/.test(path) &&
    !path.includes("//") &&
    !/(?:^|\/)\.{1,2}(?:\/|$)/.test(path);
const staticLine = (from, to, status) => from.pathname + " " + to.href + " " + status;
export function parseStaticRules(text) {
    if (bytes(text) > maxBytes)
        throw Error("Use a static file up to 2 MiB.");
    const raw = text.replace(/\r\n/g, "\n").split("\n");
    if (raw.at(-1) === "")
        raw.pop();
    if (!raw.length || raw.length > 2000)
        throw Error("Use 1 to 2,000 exact static rules.");
    const seen = new Set();
    let origin = "";
    return raw.map((line, i) => {
        const [source, destination, status = "302", ...extra] = line.split(" ");
        const to = address(destination);
        if (line.length > 1000 ||
            extra.length ||
            !staticPath(source) ||
            !to ||
            to.protocol !== "https:" ||
            to.href !== destination ||
            destination.includes("#") ||
            (origin && origin !== to.origin) ||
            !staticPath(to.pathname) ||
            !fixedQuery.test(to.search) ||
            !["301", "302", "303", "307", "308"].includes(status) ||
            seen.has(source) ||
            source === to.pathname)
            throw Error("Unsupported, duplicate or unsafe static rule on line " + (i + 1) + ".");
        origin = to.origin;
        seen.add(source);
        return { source, destination, status };
    });
}
export function staticRules(plan) {
    const result = analyse(plan);
    if (plan.version !== staticVersion || !result.ready)
        throw Error("Resolve all blocked static moves first.");
    const text = result.rows
        .filter((r) => r.disposition === "move")
        .map((r) => staticLine(new URL(r.source), new URL(r.target), r.response))
        .join("\n") + "\n";
    parseStaticRules(text);
    return text;
}
export function staticExample() {
    const site = "https://app-composer-migration-map.loftwah.workers.dev";
    const prefix = "/weekender-demo/";
    return {
        version: staticVersion,
        mode: "workers-static",
        oldSite: site,
        newSite: site,
        rows: [
            row(1, prefix + "guide/", prefix + "weekend-guide/?via=archive", "move", "Readers saved the previous guide link.", "Weekender tutorial", "301", "drop", "en"),
            row(2, prefix + "policy/", prefix + "about/editorial-policy/?via=archive", "move", "The editorial policy moved under About.", "Weekender tutorial", "308", "drop", "en"),
        ],
        destinations: ["weekend-guide/", "about/editorial-policy/"].map((path) => ({
            url: site + prefix + path,
            locale: "en",
            kind: "page",
        })),
    };
}
// Public paths only, derived from the fictional source fixture. The origin is
// illustrative. The four unpublished record identifiers never enter this plan.
export function sourceOffExample() {
    const site = "https://weekender.example";
    const paths = [
        "leave-room-for-a-slow-morning",
        "a-table-beside-the-garden",
        "field-notes-for-the-walk-home",
        "pack-an-unhurried-weekend",
    ]
        .map((slug) => "/2026/09/" + slug + "/")
        .concat("/about/", "/weekend-guide/", "/about/editorial-policy/");
    return {
        version: inventoryVersion,
        oldSite: site,
        newSite: site,
        rows: paths.map((path, i) => row(i + 1, path, "", "keep", "Keep the original reader address.", "Macedon Weekender · fictional WordPress fixture", "301", "drop", "en")),
        destinations: paths.map((path) => ({
            url: site + path,
            locale: "en",
            kind: "page",
        })),
    };
}
// Independent public observations. Never infer a receipt from edited inputs.
export const tutorialReceipt = {
    format: "maestro.route-observations/1",
    planSHA256: "9588413cf6a702b746b356694f41e1a067d3779cca3ec3f54a4753964fe644b2",
    account: "loftwah",
    environment: "workers.dev",
    release: "093226cd85a2fcc62326b1e13789f69bcf38305c",
    checkedAt: "2026-12-28T05:06:13.963Z",
    routes: [
        {
            id: 1,
            source: "https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/guide/",
            hops: [
                {
                    url: "https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/guide/",
                    status: 301,
                },
                {
                    url: "https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/weekend-guide/?via=archive",
                    status: 200,
                },
            ],
            content: "equivalent",
            canonical: "https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/weekend-guide/",
            locale: "en",
        },
        {
            id: 2,
            source: "https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/policy/",
            hops: [
                {
                    url: "https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/policy/",
                    status: 308,
                },
                {
                    url: "https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/about/editorial-policy/?via=archive",
                    status: 200,
                },
            ],
            content: "equivalent",
            canonical: "https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/about/editorial-policy/",
            locale: "en",
        },
    ],
};
