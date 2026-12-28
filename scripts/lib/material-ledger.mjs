// Extend the #1125 inventory. These are inspection targets, never visits.
import { readFileSync } from "node:fs";
export function materialLedger(report, root) {
  const rows = [];
  const add = (id, entry, component, roles, states, check = null) =>
    rows.push({
      id,
      entry,
      component,
      roles,
      states,
      check,
      status: "enumerated",
    });
  const surfaces = (source) =>
    [
      ...readFileSync(root + source, "utf8").matchAll(
        /import\s+\w+\s+from\s+['"]([^'"]+\.astro)['"]/g,
      ),
    ].map((m) => m[1].split("/").at(-1));
  const publicStates = [
    "first paint",
    "narrow reflow",
    "keyboard focus",
    "scroll",
    "return",
  ];
  const dataStates = [
    "loading",
    "empty",
    "success",
    "denied",
    "error",
    "retry",
  ];
  const panels = {
    "composer-stacks": "stacks",
    "composer-analytics": "project-analytics",
  };
  for (const { source, path, entryCandidates, dynamic } of report.templates) {
    const components = surfaces(source);
    const states = [...publicStates];
    if (components.includes("Base.astro"))
      states.push("menu open", "escape", "dialog", "no results", "clear");
    if (dynamic) states.push("missing record");
    if (
      /^\/(apps|share|activity|benchmarks|discover|manage|init)(\/|$)/.test(
        path,
      )
    )
      states.push(...dataStates);
    if (path === "/share/artwork/[id]")
      states.push(
        "credit",
        "zoom",
        "close",
        "signed-out handoff",
        "saved feedback",
      );
    if (path === "/[...mounted]")
      states.push("independent source", "mounted alias", "withdrawal");
    add(
      source,
      entryCandidates,
      [source, ...components],
      ["visitor", "signed in"],
      states,
      path === "/apps"
        ? "header-material"
        : path === "/share/artwork/[id]"
          ? "share-focus-material"
          : null,
    );
  }
  for (const { id, route, path, source } of report.adminRegistrations) {
    const entry =
      id === "composer-prints"
        ? source
        : "src/plugins/" + (panels[id] ?? id.slice(9)) + "-admin.tsx";
    const text = readFileSync(root + entry, "utf8");
    const fn = text
      .split('"' + path + '"')
      .at(1)
      ?.match(/^\s*:\s*(\w+)/)?.[1];
    const states = [...dataStates, "keyboard focus", "nested scroll", "reload"];
    if (path === "/review")
      states.push(
        "compare",
        "undo",
        "submit",
        "correction",
        "history",
        "agent read",
      );
    if (path === "/command-centre")
      states.push(
        "priorities",
        "Clef results",
        "job detail",
        "audit",
        "recovery",
      );
    if (path === "/inbox" || path === "/enquiries")
      states.push("selected row", "return focus");
    if (path === "/prints") states.push("plugin disabled");
    add(
      route,
      route,
      [entry, fn ?? "page_load"],
      ["signed out", "role denied", "authorised"],
      states,
      path === "/review" ? "material-decision" : null,
    );
  }
  for (const row of report.apps)
    add(
      "app:" + row.id,
      [row.site, ...(row.mount ? [row.mount.url] : [])],
      row.owner,
      ["visitor", "owner"],
      [
        "independent entry",
        "handoff",
        "back",
        ...(row.mount ? ["mounted identity"] : []),
      ],
    );
  for (const source of report.generatedTemplates)
    add(
      source,
      null,
      [source, ...surfaces(source)],
      ["remix owner", "visitor"],
      ["generated preview", "brand override", "solid", "back"],
    );
  for (const source of report.htmlSources)
    add(
      source,
      source.startsWith("public/") ? source.slice(6) : null,
      source,
      ["inspect access"],
      ["standalone", "embed policy", "keyboard exit"],
    );
  return {
    programme: 1125,
    issue: 2028,
    revision: report.revision,
    appearances: ["light", "dark", "solid", "more contrast", "forced colours"],
    rows,
  };
}
