import { inspectWxr } from "./wxr.mjs";
import { analyse, assignOrigin, exactKeeps, evidenceTemplate, assessEvidence, bulk, staticRules, staticVersion, staticExample, sourceOffExample, tutorialReceipt, checkPlan, columns, example, maxBytes, maxRows, parseCSV, parseInventory, comparePlans, inventoryVersion, row, version, } from "./plan.js";
const get = (id) => document.getElementById(id);
const field = (id) => get(id);
const button = (id) => get(id);
const element = (tag, text, css = "") => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = css;
    return node;
};
let plan = example(), active = 0, dirty = false, generation = 0;
let previous;
const filter = field("filter");
const fileInput = get("file");
const notice = (text = "", error = false) => {
    const node = get("notice");
    node.textContent = text;
    node.toggleAttribute("data-error", error);
};
const labels = {
    review: "Needs review",
    move: "Move",
    keep: "Keep",
    "404": "Retire · 404",
    "410": "Retire · 410",
    exclude: "Excluded",
};
function describe(r) {
    return r.action === "move"
        ? r.status + " → " + (r.to || "Choose a destination")
        : labels[r.action];
}
let proof;
function resetProof() {
    proof = undefined;
    get("receiptWarning").textContent = "";
    get("findings").replaceChildren();
}
function edit() {
    resetProof();
    generation++;
    button("cancelCompare").hidden = true;
    button("cancel").hidden = true;
    dirty = true;
    notice();
}
function draw() {
    const { rows, counts, blocked, ready, destinations } = analyse(plan);
    const assets = plan.version === staticVersion;
    field("execution").value = assets ? "static" : "bulk";
    for (const id of [
        "seeOther",
        "staticHelp",
        "staticDownload",
        "staticExplanation",
    ])
        get(id).hidden = !assets;
    for (const id of ["bulk", "bulkExplanation"])
        get(id).hidden = assets;
    get("tutorialReceipt").hidden =
        !assets || JSON.stringify(plan) !== JSON.stringify(staticExample());
    button("staticDownload").disabled = !assets || !ready;
    const prior = previous ? comparePlans(plan, previous) : undefined;
    const diff = prior?.rows[active];
    get("summary").hidden = !destinations && !prior;
    get("matches").textContent = destinations
        ? [
            destinations.total + " destinations",
            destinations.matched + " matching entries",
            destinations.issues + " destination issues",
            destinations.unused.length + " unused",
        ].join(" · ")
        : "";
    get("changes").textContent = prior
        ? [
            "Earlier plan",
            ...["same", "changed", "new", "ambiguous"].map((state) => prior.rows.filter((x) => x.state === state).length + " " + state),
            prior.removed.length + " missing",
        ].join(" · ")
        : "";
    get("unused").hidden = !destinations?.unused.length;
    get("unusedList").replaceChildren(...(destinations?.unused ?? []).map((d) => element("li", d.url + " · " + d.kind)));
    get("removed").hidden = !prior?.removed.length;
    get("removedList").replaceChildren(...(prior?.removed ?? []).map((x) => element("li", "Earlier entry " + x.id + " · " + (x.source ?? "Invalid address"))));
    button("removeInventory").disabled = !destinations;
    const keepable = exactKeeps(plan);
    button("keepMatches").disabled = !keepable.length;
    button("keepMatches").textContent =
        "Keep " +
            keepable.length +
            " exact " +
            (keepable.length === 1 ? "match" : "matches");
    button("template").disabled = !!blocked || counts.exclude === rows.length;
    button("removePrevious").disabled = !prior;
    get("previous").hidden = !diff;
    get("earlierStatus").textContent = diff ? "Earlier plan · " + diff.state : "";
    const earlier = diff?.prior?.decision;
    get("earlierDecision").textContent = earlier
        ? [describe(earlier), earlier.query, earlier.locale, earlier.reason]
            .filter(Boolean)
            .join(" · ")
        : diff?.state === "ambiguous"
            ? "Several entries share this address. Resolve duplicates before copying."
            : "No exact match.";
    button("adopt").disabled = !earlier || diff?.state !== "changed";
    get("choose").hidden = !destinations;
    const pick = get("pick");
    pick.replaceChildren(new Option("Select a page or asset", ""), ...(plan.destinations ?? [])
        .filter((d) => ["page", "asset"].includes(d.kind))
        .map((d) => new Option(d.url + (d.locale ? " · " + d.locale : ""), d.url)));
    const current = plan.rows[active].current, result = rows[active];
    if (result.destination &&
        current.action === "move" &&
        result.target === new URL(result.destination.url).href &&
        ["page", "asset"].includes(result.destination.kind))
        pick.value = result.destination.url;
    get("counts").textContent =
        rows.length +
            (rows.length === 1 ? " entry · " : " entries · ") +
            blocked +
            " blocked · " +
            counts.move +
            " to move";
    button("bulk").disabled = assets || !ready;
    const nextBlocked = button("nextBlocked");
    nextBlocked.disabled = !blocked;
    nextBlocked.textContent = blocked ? "Next blocked entry · " + blocked : "No blocked entries";
    nextBlocked.onclick = () => {
        const after = rows.findIndex((line, i) => i > active && line.errors.length);
        const index = after >= 0 ? after : rows.findIndex((line) => line.errors.length);
        if (index < 0)
            return;
        if (filter.value !== "errors")
            filter.value = "all";
        select(index);
        get("list").querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
        const current = plan.rows[index].current;
        field(current.action === "move" && !current.to ? "to" : "from").focus();
    };
    const meter = get("checkedRows");
    meter.max = Math.max(rows.length, 1);
    meter.value = rows.length - blocked;
    get("reviewTrack").hidden = !rows.length;
    get("reviewProgress").textContent = meter.value + " of " + rows.length + " addresses pass the plan checks";
    const proceed = button("continueReview");
    proceed.textContent = blocked ? "Resolve a blocked address" : ready ? "Review export options" : "Review saved plan options";
    proceed.onclick = () => {
        if (blocked)
            nextBlocked.click();
        else
            button(ready ? (assets ? "staticDownload" : "bulk") : "plan").focus();
    };
    button("add").disabled = rows.length >= maxRows;
    button("up").disabled = active === 0;
    button("down").disabled = active + 1 === rows.length;
    get("scope").textContent =
        counts.keep +
            " kept · " +
            counts["404"] +
            " retired with 404 · " +
            counts["410"] +
            " retired with 410 · " +
            counts.exclude +
            " excluded · " +
            counts.review +
            " undecided. " +
            (blocked
                ? "Resolve each blocked row before downloading the redirect file."
                : !ready
                    ? "No moves to export."
                    : (assets
                        ? "The _redirects file will contain "
                        : "The CSV will contain ") +
                        counts.move +
                        (counts.move === 1 ? " move." : " moves."));
    get("rowTitle").textContent = "Entry " + result.id;
    const preview = get("preview");
    preview.replaceChildren(element("strong", result.source ?? "Check the source address"), element("p", current.action === "move"
        ? current.status + " → " + (result.target ?? "Check the destination")
        : describe(current)), ...(result.destination
        ? [
            element("p", "Inventory · " +
                result.destination.kind +
                " · " +
                (result.destination.locale || "language unknown") +
                " · " +
                result.destination.url),
        ]
        : []), ...result.errors.map((e) => element("p", e, "blocked")), ...result.warnings.map((e) => element("p", e, "risk")));
    for (const id of ["query", "status"])
        field(id).disabled = current.action !== "move";
    const list = get("list"), scroll = list.scrollTop;
    const buttons = plan.rows.flatMap(({ id, current: r }, i) => {
        const line = rows[i];
        if ((filter.value === "destinations" &&
            !line.collision &&
            !["missing", "language mismatch", "unusable"].includes(line.inventory)) ||
            (filter.value === "changes" &&
                (!prior || prior.rows[i].state === "same")) ||
            (filter.value === "errors" && !line.errors.length) ||
            (filter.value === "warnings" && !line.warnings.length) ||
            (filter.value === "moves" && r.action !== "move") ||
            (filter.value === "outside" && r.action !== "exclude"))
            return [];
        const item = document.createElement("button");
        item.setAttribute("aria-current", String(i === active));
        item.append(element("strong", id + " · " + (r.from || "Add a source")), element("span", describe(r)));
        if (prior)
            item.append(element("small", "Earlier plan · " + prior.rows[i].state));
        if (line.errors.length)
            item.append(element("small", "Blocked · " + line.errors[0], "blocked"));
        else if (line.warnings.length)
            item.append(element("small", line.warnings[0], "risk"));
        item.onclick = () => select(i, true);
        return [item];
    });
    list.replaceChildren(...(buttons.length
        ? buttons
        : [
            element("p", "No matching entries. Choose All entries to see the whole plan."),
        ]));
    list.scrollTop = scroll;
}
function select(index, focus = false) {
    active = index;
    const data = plan.rows[index];
    for (const key of columns)
        field(key).value = data.current[key];
    get("original").textContent = JSON.stringify(data.original, null, 2);
    draw();
    if (focus)
        field("from").focus();
}
for (const key of columns) {
    field(key).addEventListener("input", () => {
        edit();
        plan.rows[active].current[key] = field(key).value;
        draw();
    });
}
for (const key of ["oldSite", "newSite"]) {
    field(key).addEventListener("input", () => {
        edit();
        plan[key] = field(key).value;
        draw();
    });
}
filter.onchange = draw;
button("restore").onclick = () => {
    if (!confirm("Replace this entry with the original values?"))
        return;
    edit();
    plan.rows[active].current = { ...plan.rows[active].original };
    select(active, true);
};
button("add").onclick = () => {
    edit();
    filter.value = "all";
    const ids = new Set(plan.rows.map((r) => r.id));
    let next = 1;
    while (ids.has(next))
        next++;
    plan.rows.push(row(next));
    select(plan.rows.length - 1, true);
};
for (const [id, offset] of [
    ["up", -1],
    ["down", 1],
]) {
    button(id).onclick = () => {
        const next = active + offset;
        if (next < 0 || next >= plan.rows.length)
            return;
        edit();
        [plan.rows[active], plan.rows[next]] = [plan.rows[next], plan.rows[active]];
        select(next);
        get("list")
            .querySelector("[aria-current=true]")
            ?.scrollIntoView({ block: "nearest" });
        button(id).disabled ? field("from").focus() : button(id).focus();
    };
}
function replace(candidate, name, ask = true) {
    checkPlan(candidate);
    if (ask &&
        !confirm("Replace all entries with " +
            candidate.rows.length +
            " from " +
            name +
            "? Save the current plan first if you need it.")) {
        notice("Replacement cancelled. The current plan is unchanged.");
        return;
    }
    generation++;
    button("cancelCompare").hidden = true;
    button("cancel").hidden = true;
    plan = candidate;
    resetProof();
    previous = undefined;
    field("addresses").value = "";
    get("comparisonNotice").textContent = "";
    dirty = ask;
    for (const key of ["oldSite", "newSite"])
        field(key).value = plan[key];
    get("origin").textContent = name;
    filter.value = "all";
    field("paste").value = "";
    field("types").value = "";
    field("wxrHost").value = "";
    select(0);
    notice();
    get("import").open = false;
}
button("sourceOff").onclick = () => replace(sourceOffExample(), "Weekender · seven public paths from the source-off exercise");
button("staticExample").onclick = () => replace(staticExample(), "Weekender · two static moves");
field("execution").onchange = () => {
    const assets = field("execution").value === "static";
    if (!assets &&
        plan.rows.some((r) => r.current.status === "303" || r.original.status === "303")) {
        notice("Bulk cannot use 303. Change that status or import a compatible plan.", true);
        draw();
        return;
    }
    edit();
    if (assets) {
        plan.version = staticVersion;
        plan.mode = "workers-static";
    }
    else {
        delete plan.mode;
        plan.version = plan.destinations ? inventoryVersion : version;
    }
    draw();
};
button("sample").onclick = () => replace(example(), "Fictional sample · Macedon Weekender");
button("cancel").onclick = () => {
    generation++;
    button("cancelCompare").hidden = true;
    button("cancel").hidden = true;
    notice("Import cancelled. Your plan is unchanged.");
};
async function load(input) {
    const ticket = ++generation;
    button("cancelCompare").hidden = true;
    button("cancel").hidden = false;
    notice("Reading locally…");
    let message = "Choose a UTF-8 CSV, WordPress XML or saved JSON plan.";
    try {
        let text, kind;
        if (typeof input === "string") {
            text = input;
            kind = "csv";
        }
        else {
            if (input.size > maxBytes) {
                message = "Choose a file of up to 2 MiB.";
                throw Error();
            }
            text = new TextDecoder("utf-8", { fatal: true }).decode(await input.arrayBuffer());
            kind = input.name.split(".").at(-1)?.toLowerCase() ?? "";
        }
        if (ticket !== generation)
            return;
        let candidate, name;
        if (kind === "json") {
            message =
                "Open a valid Migration Map plan. A review report cannot replace a plan.";
            candidate = JSON.parse(text);
            name = "Saved plan";
            try {
                checkPlan(candidate);
            }
            catch (error) {
                message = error.message;
                throw error;
            }
        }
        else if (kind === "csv") {
            try {
                candidate = parseCSV(text, plan.oldSite, plan.newSite);
            }
            catch (error) {
                message = error.message;
                throw error;
            }
            name = "CSV inventory";
        }
        else if (kind === "xml" || kind === "wxr") {
            let inventory;
            try {
                inventory = inspectWxr(text, field("types").value);
            }
            catch (error) {
                message = error.message;
                throw error;
            }
            const { entries, summary } = inventory;
            const site = new URL(entries[0].link).origin;
            candidate = {
                version,
                oldSite: site,
                newSite: site,
                rows: entries.map(({ link, type }, i) => row(i + 1, link, "", "review", "", "WordPress WXR 1.2 · published " + type + " link")),
            };
            if (field("wxrHost").value) {
                try {
                    candidate = assignOrigin(candidate, field("wxrHost").value);
                }
                catch {
                    message =
                        "Use one public HTTPS site for an export from a single origin.";
                    throw Error();
                }
            }
            name = "WordPress links · " + summary;
        }
        else
            throw Error();
        if (ticket === generation)
            replace(candidate, name);
    }
    catch {
        if (ticket === generation)
            notice(message + " The existing entries are unchanged.", true);
    }
    finally {
        if (ticket === generation)
            button("cancel").hidden = true;
    }
}
field("wxrHost").oninput = field("types").oninput = () => {
    if (!button("cancel").hidden)
        button("cancel").click();
};
fileInput.onchange = () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (file)
        void load(file);
};
button("load").onclick = () => void load(field("paste").value);
document.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types.includes("Files"))
        e.preventDefault();
});
document.addEventListener("drop", (e) => {
    if (!e.dataTransfer?.types.includes("Files"))
        return;
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (files.length === 1 &&
        e.target instanceof Element &&
        e.target.closest("#compare")) {
        void compare(files[0], files[0].name.toLowerCase().endsWith(".json"));
    }
    else if (files.length === 1)
        void load(files[0]);
    else
        notice("Choose one file at a time.", true);
});
function feedback(message, error = false) {
    const node = get("comparisonNotice");
    node.textContent = message;
    node.toggleAttribute("data-error", error);
}
button("cancelCompare").onclick = () => {
    generation++;
    button("cancelCompare").hidden = true;
    feedback("Comparison cancelled. Your plan is unchanged.");
};
field("addresses").oninput = () => {
    if (!button("cancelCompare").hidden)
        button("cancelCompare").click();
};
async function compare(input, earlier = false) {
    const ticket = ++generation;
    button("cancel").hidden = true;
    button("cancelCompare").hidden = false;
    let message = "Choose a valid UTF-8 file within the size limit.";
    try {
        if (typeof input !== "string" && input.size > (earlier ? maxBytes : 524288))
            throw Error();
        const text = typeof input === "string"
            ? input
            : new TextDecoder("utf-8", { fatal: true }).decode(await input.arrayBuffer());
        if (ticket !== generation)
            return;
        if (earlier) {
            message = "Choose a saved JSON plan.";
            const candidate = JSON.parse(text);
            checkPlan(candidate);
            previous = candidate;
            feedback("Earlier plan loaded. Your entries are unchanged.");
        }
        else {
            const destinations = parseInventory(text);
            const candidate = {
                ...plan,
                version: plan.mode ? staticVersion : inventoryVersion,
                destinations,
            };
            checkPlan(candidate);
            if (new TextEncoder().encode(JSON.stringify(candidate)).length > maxBytes)
                throw Error("The combined plan exceeds 2 MiB. Split the inventory.");
            if (plan.destinations &&
                !confirm("Replace the supplied destination list?"))
                return;
            edit();
            plan = candidate;
            field("addresses").value = "";
            feedback("Destination list added. Save the private plan to keep it.");
        }
        filter.value = "all";
        draw();
    }
    catch (error) {
        if (ticket !== generation)
            return;
        if (error instanceof Error && error.constructor === Error)
            message = error.message;
        feedback(message + " Your plan is unchanged.", true);
    }
    finally {
        if (ticket === generation)
            button("cancelCompare").hidden = true;
    }
}
for (const id of ["destinationFile", "earlierFile"]) {
    const input = get(id);
    input.onchange = () => {
        const file = input.files?.[0];
        input.value = "";
        if (file)
            void compare(file, id === "earlierFile");
    };
}
button("apply").onclick = () => void compare(field("addresses").value);
button("try").onclick = () => void compare("url,locale,kind\nhttps://weekender.example/about/,,page\nhttps://weekender.example/weekend-guide/,,page\nhttps://weekender.example/about/editorial-policy/,,page");
button("keepMatches").onclick = () => {
    const ids = exactKeeps(plan);
    if (!ids.length ||
        !confirm("Keep these exact public addresses? Review entry numbers " +
            ids.join(", ") +
            ". No redirect will be generated for these entries."))
        return;
    edit();
    for (const item of plan.rows)
        if (ids.includes(item.id))
            item.current.action = "keep";
    feedback("Recorded " +
        ids.length +
        " keeps. The original rows are available in the editor.");
    select(active);
};
button("removeInventory").onclick = () => {
    if (!confirm("Remove the destination list? Export will check format only."))
        return;
    edit();
    delete plan.destinations;
    if (!plan.mode)
        plan.version = version;
    filter.value = "all";
    feedback("Destination checks removed.");
    draw();
};
button("removePrevious").onclick = () => {
    previous = undefined;
    generation++;
    button("cancelCompare").hidden = button("cancel").hidden = true;
    filter.value = "all";
    feedback("Earlier comparison cleared. Copied decisions stay in your plan.");
    draw();
};
button("adopt").onclick = () => {
    if (!previous)
        return;
    const earlier = comparePlans(plan, previous).rows[active].prior?.decision;
    if (!earlier ||
        !confirm("Replace this decision, reason and language? Keep the current source address and evidence."))
        return;
    const item = plan.rows[active];
    const current = {
        ...earlier,
        from: item.current.from,
        evidence: item.current.evidence,
    };
    if (current.status === "303" && !plan.mode) {
        feedback("Choose Workers static assets to use 303.", true);
        return;
    }
    if (current.to.length > 2048) {
        feedback("Enter this destination manually. Its full address is too long.", true);
        return;
    }
    edit();
    item.current = current;
    select(active, true);
};
field("pick").onchange = () => {
    const target = field("pick").value;
    if (!target)
        return;
    edit();
    plan.rows[active].current.to = target;
    select(active);
};
function download(name, text, type) {
    const blob = new Blob([text], { type });
    if (name === "migration-plan.json" && blob.size > maxBytes) {
        alert("This plan exceeds 2 MiB. Shorten notes before saving.");
        return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
button("plan").onclick = () => {
    checkPlan(plan);
    download("migration-plan.json", JSON.stringify(plan), "application/json");
};
button("staticDownload").onclick = () => download("_redirects", staticRules(plan), "text/plain;charset=utf-8");
button("bulk").onclick = () => download("bulk-redirects.csv", bulk(plan), "text/csv;charset=utf-8");
async function digest(text) {
    if (!crypto.subtle)
        throw Error("Use HTTPS or localhost to calculate the file hash.");
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
}
button("template").onclick = async () => {
    const ticket = generation;
    try {
        const hash = await digest(JSON.stringify(plan));
        if (ticket !== generation)
            return;
        download("route-observations.json", JSON.stringify(evidenceTemplate(plan, hash), null, 2), "application/json");
    }
    catch {
        get("findings").textContent = "Check the plan and use HTTPS or localhost.";
    }
};
button("removeReceipt").onclick = () => {
    generation++;
    button("cancelCompare").hidden = button("cancel").hidden = true;
    resetProof();
};
const receiptInput = get("receipt");
receiptInput.onchange = async () => {
    const file = receiptInput.files?.[0];
    receiptInput.value = "";
    if (!file)
        return;
    const ticket = ++generation;
    button("cancel").hidden = button("cancelCompare").hidden = true;
    let message = "Choose a completed UTF-8 JSON receipt up to 2 MiB.";
    try {
        if (file.size > maxBytes)
            throw Error();
        const raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
        const hash = await digest(JSON.stringify(plan));
        if (ticket !== generation)
            return;
        try {
            proof = assessEvidence(plan, hash, raw);
        }
        catch (error) {
            message = error.message;
            throw error;
        }
        showEvidence();
    }
    catch {
        if (ticket === generation) {
            get("receiptWarning").textContent =
                message + (proof ? " The previous receipt stays attached." : "");
        }
    }
};
function showEvidence() {
    if (!proof)
        return;
    get("receiptWarning").textContent = "";
    const failures = proof.results.filter((r) => r.errors.length);
    get("findings").replaceChildren(element("p", [proof.environment, proof.release, proof.checkedAt].join(" · ")), element("strong", proof.results.length -
        failures.length +
        " consistent · " +
        failures.length +
        " failed · " +
        proof.missing.length +
        " untested"), ...proof.results.map((r) => element("p", "Entry " +
        r.id +
        " · " +
        r.statuses.join(" → ") +
        " · " +
        (r.errors.join(" ") || "Consistent with plan"), r.errors.length ? "blocked" : "")), ...(proof.missing.length
        ? [element("p", "Missing entries · " + proof.missing.join(", "))]
        : []), element("p", "The private report includes these findings. Editing the plan clears them."));
}
button("tutorialReceipt").onclick = async () => {
    const ticket = generation;
    try {
        const hash = await digest(JSON.stringify(plan));
        if (ticket !== generation)
            return;
        proof = assessEvidence(plan, hash, tutorialReceipt);
        showEvidence();
        get("proof").open = true;
        get("findings").scrollIntoView({ block: "nearest" });
    }
    catch {
        notice("This receipt needs the exact two-move exercise, HTTPS or localhost, and a current device clock.", true);
    }
};
button("report").onclick = async () => {
    const ticket = generation;
    const snapshot = structuredClone(plan);
    if (!crypto.subtle) {
        notice("Open this editor over HTTPS or localhost to generate a hashed report.", true);
        return;
    }
    const sha256 = await digest(JSON.stringify(snapshot));
    const review = analyse(snapshot);
    const assets = snapshot.version === staticVersion;
    const fileHash = review.ready
        ? await digest(assets ? staticRules(snapshot) : bulk(snapshot))
        : null;
    if (ticket !== generation)
        return;
    download("migration-review.json", JSON.stringify({
        format: assets ? "maestro.static-review/1" : "maestro.bulk-review/1",
        planSHA256: sha256,
        plan: snapshot,
        review,
        ...(assets ? { rulesSHA256: fileHash } : { csvSHA256: fileHash }),
        previous: previous ? comparePlans(snapshot, previous) : null,
        suppliedChecks: proof ?? null,
        execution: {
            format: assets ? "workers-static-exact/1" : "cloudflare-bulk-exact/1",
            activated: "unknown",
            precedence: "unknown",
            quota: "unknown",
            proxy: "unknown",
            oldDomainAndTLS: "retain",
            onlyMoveIds: review.ready
                ? review.rows
                    .filter((r) => r.disposition === "move")
                    .map((r) => r.id)
                : [],
        },
        scope: assets
            ? "Exact static paths only. Incoming queries replaced with fixed public labels. Worker handling, file order and zone precedence need independent checks."
            : "Only the supplied entries. Exact Bulk Redirects, incoming queries dropped. No subdomains, subpaths or suffix matching.",
        state: "Offline review only. No activation or live verification.",
        handoff: [
            "Verify old domain ownership, TLS retention, proxying, quota and earlier rules.",
            "Check languages, content, one-hop destinations and canonicals. Keep real 404 and 410 responses at the origin or Worker.",
            "Record live hostname, account, environment, release, route chain and time separately against this plan hash.",
        ],
    }, null, 2), "application/json");
};
window.addEventListener("beforeunload", (event) => {
    if (dirty) {
        event.preventDefault();
        event.returnValue = "";
    }
});
replace(plan, "Fictional sample · Macedon Weekender", false);
