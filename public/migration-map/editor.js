import { inspectWxr } from "./wxr.mjs";
import { analyse, bulk, checkPlan, columns, example, maxBytes, maxRows, parseCSV, row, version, } from "./plan.js";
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
function edit() {
    generation++;
    button("cancel").hidden = true;
    dirty = true;
    notice();
}
function draw() {
    const { rows, counts, blocked, ready } = analyse(plan);
    const current = plan.rows[active].current, result = rows[active];
    get("counts").textContent =
        rows.length +
            (rows.length === 1 ? " entry · " : " entries · ") +
            blocked +
            " blocked · " +
            counts.move +
            " to move";
    button("bulk").disabled = !ready;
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
                ? "Resolve each blocked row before downloading the CSV."
                : !ready
                    ? "No moves to export."
                    : "The CSV will contain " +
                        counts.move +
                        (counts.move === 1 ? " move." : " moves."));
    get("rowTitle").textContent = "Entry " + result.id;
    const preview = get("preview");
    preview.replaceChildren(element("strong", result.source ?? "Check the source address"), element("p", current.action === "move"
        ? current.status + " → " + (result.target ?? "Check the destination")
        : describe(current)), ...result.errors.map((e) => element("p", e, "blocked")), ...result.warnings.map((e) => element("p", e, "risk")));
    for (const id of ["query", "status"])
        field(id).disabled = current.action !== "move";
    const list = get("list"), scroll = list.scrollTop;
    const buttons = plan.rows.flatMap(({ id, current: r }, i) => {
        const line = rows[i];
        if ((filter.value === "errors" && !line.errors.length) ||
            (filter.value === "warnings" && !line.warnings.length) ||
            (filter.value === "moves" && r.action !== "move") ||
            (filter.value === "outside" && r.action !== "exclude"))
            return [];
        const item = document.createElement("button");
        item.setAttribute("aria-current", String(i === active));
        item.append(element("strong", id + " · " + (r.from || "Add a source")), element("span", describe(r)));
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
    button("cancel").hidden = true;
    plan = candidate;
    dirty = ask;
    for (const key of ["oldSite", "newSite"])
        field(key).value = plan[key];
    get("origin").textContent = name;
    filter.value = "all";
    field("paste").value = "";
    field("types").value = "";
    select(0);
    notice();
    get("import").open = false;
}
button("sample").onclick = () => replace(example(), "Fictional sample · Macedon Weekender");
button("cancel").onclick = () => {
    generation++;
    button("cancel").hidden = true;
    notice("Import cancelled. Your plan is unchanged.");
};
async function load(input) {
    const ticket = ++generation;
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
field("types").oninput = () => {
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
    if (files.length === 1)
        void load(files[0]);
    else
        notice("Choose one file at a time.", true);
});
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
button("bulk").onclick = () => download("bulk-redirects.csv", bulk(plan), "text/csv;charset=utf-8");
button("report").onclick = async () => {
    const snapshot = structuredClone(plan);
    if (!crypto.subtle) {
        notice("Open this editor over HTTPS or localhost to generate a hashed report.", true);
        return;
    }
    const bytes = new TextEncoder().encode(JSON.stringify(snapshot));
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
    download("migration-review.json", JSON.stringify({
        format: "maestro.bulk-review/1",
        planSHA256: sha256,
        plan: snapshot,
        review: analyse(snapshot),
        scope: "Only the supplied entries. Exact Bulk Redirects, incoming queries dropped. No subdomains, subpaths or suffix matching.",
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
