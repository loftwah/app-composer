// Read-only companion to the source census. No owner profile, submitted data or stored values.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { checkRelease } from "../check-project-release.mjs";
import { loadPlaywright } from "./playwright.mjs";

const extra = {
  paperwork: [
    "help",
    ...["garden", "completed", "lab", "workshop"].map((id) => "?sample=" + id),
  ],
  "launch-kit": ["?operation=icons", "profile", "help"],
  ldraw: ["guide/", "#examples"],
  guestbook: ["contribute", "owner", "owner/postcard-limits"],
  showcase: ["owner"],
};
const digest = (name) =>
  createHash("sha256").update(name).digest("hex").slice(0, 16);
const handler =
  /addEventListener\s*\(\s*["']([^"']+)|\bon([A-Z]\w+|click|change|input|submit|drop|dragover|keydown|keyup|pointer\w+)\s*=/g;
const markup =
  /<(button|a|input|select|textarea|summary|canvas|form|audio|video)\b/gi;
function sources(root, owner, revision) {
  const repo = resolve(
    process.env.COMPOSER_REPOS || resolve(root, ".."),
    owner.split("/")[1],
  );
  const git = (...args) =>
    execFileSync("git", ["-C", repo, ...args], {
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1" },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 32 * 1024 * 1024,
    });
  const files = git(
    "ls-tree",
    "-r",
    "--name-only",
    revision,
    "--",
    "src",
    "public",
    "guide",
    "index.html",
  ).split("\n");
  const rows = [],
    references = new Map(),
    labels = new Map();
  for (const file of files) {
    if (!/\.(?:html|[cm]?[jt]sx?)$/.test(file) || file.endsWith(".d.mts"))
      continue;
    // Use authored browser modules instead of counting their emitted JS twice.
    if (
      file.startsWith("public/") &&
      files.includes(
        file.replace(/^public\//, "src/browser/").replace(/\.js$/, ".ts"),
      )
    )
      continue;
    const lines = git("show", revision + ":" + file).split("\n");
    for (const [line, text] of lines.entries()) {
      const location = file + ":" + (line + 1);
      for (const match of text.matchAll(/["'` ]#?([A-Za-z][\w-]*)["'`]/g)) {
        const key = match[1];
        if (!references.has(key)) references.set(key, new Set());
        references.get(key).add(location);
      }
      for (const match of text.matchAll(
        /(?:>|aria-label=["'])([A-Za-z][^<>"'{}$]{0,74})(?:<|["'])/g,
      )) {
        const label = match[1].trim();
        if (!labels.has(label)) labels.set(label, new Set());
        labels.get(label).add(location);
      }
      for (const pattern of [handler, markup]) {
        for (const match of text.matchAll(pattern)) {
          rows.push({
            location: location + ":" + (match.index + 1),
            [pattern === handler ? "event" : "tag"]: (
              match[1] || match[2]
            ).toLowerCase(),
          });
        }
      }
    }
  }
  return { rows, references, labels };
}

export async function inventoryControls(page, source) {
  const nodes = await page
    .locator(
      "button,a[href],input:not([type=hidden]),select,option,textarea,summary,canvas,[contenteditable=true],[tabindex],[role=button],[role=link],[role=tab],[role=menuitem],video[controls],audio[controls]",
    )
    .evaluateAll((elements) =>
      elements.map((node) => ({
        tag: node.localName,
        type: node.getAttribute("type") || undefined,
        role: node.getAttribute("role") || undefined,
        id: node.id,
        visible:
          Boolean(node.getClientRects().length) &&
          getComputedStyle(node).visibility !== "hidden",
        disabled: node.matches(":disabled,[aria-disabled=true]") || undefined,
        inert: Boolean(node.closest("[inert]")) || undefined,
      })),
    );
  const roles = [];
  const counts = new Map();
  for (const line of (await page.locator("body").ariaSnapshot()).split("\n")) {
    const match = line
      .trim()
      .match(
        /^- (button|link|checkbox|radiogroup|radio|combobox|textbox|slider|searchbox|spinbutton|tab|switch|menuitem|option|treeitem)(?: "((?:\\.|[^"\\])*)")?/,
      );
    if (!match) continue;
    const key = match[1] + "/" + digest(match[2] || "");
    counts.set(key, (counts.get(key) || 0) + 1);
    roles.push({
      id: key + "/" + counts.get(key),
      candidates: source?.labels.has(match[2])
        ? [...source.labels.get(match[2])]
        : undefined,
    });
  }
  return {
    roles,
    nodes: nodes.map(({ id, ...node }, index) => ({
      ...node,
      index,
      // IDs can contain record keys. Retain only references to literal source occurrences.
      candidates:
        id && source?.references.has(id)
          ? [...source.references.get(id)]
          : undefined,
    })),
  };
}

async function visit(browser, width, url, source) {
  const page = await browser.newPage({
    viewport: { width, height: 844 },
    hasTouch: width === 390,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const row = {
    url: url.href,
    width,
    engine: browser.browserType().name(),
    version: browser.version(),
    status: "untested",
  };
  try {
    page.setDefaultTimeout(8000);
    await page.route("**/*", (route) =>
      ["GET", "HEAD"].includes(route.request().method())
        ? route.continue()
        : route.abort(),
    );
    const response = await page.goto(url.href, {
      waitUntil: "load",
      timeout: 30000,
    });
    row.http = response.status();
    const final = new URL(page.url());
    row.destination = final.origin + final.pathname;
    if (final.origin !== url.origin || !response.ok()) {
      row.status = "blocked";
      return row;
    }
    if (url.searchParams.has("sample")) await page.locator("#editor").waitFor();
    if (url.hash === "#examples")
      await page.locator("dialog.example-gallery").waitFor();
    row.page = await inventoryControls(page, source);
    const apps = page.locator("[data-open-apps]");
    if (!url.search && !url.hash && (await apps.count())) {
      const more = page.locator('[aria-controls="toolbar-commands"]');
      if (await more.isVisible()) await more.click();
      if (await apps.isVisible()) {
        row.launcher = "observed failing";
        await page.locator("[data-open-apps][aria-expanded]:enabled").waitFor();
        await (width === 390 ? apps.tap() : apps.press("Enter"));
        const dialog = page.locator("#app-navigation[open]");
        await dialog.waitFor();
        const focused = await dialog.evaluate((node) =>
          node.contains(document.activeElement),
        );
        row.open = await inventoryControls(page, source);
        const input = dialog.locator("input[type=search]");
        const links = dialog.locator("[data-destination]:visible");
        const all = await links.count();
        await input.fill("xxnoresultxx");
        const empty = await links.count();
        await input.fill("Guestbook");
        const matches = await links.count();
        await input.fill("");
        const restored = await links.count();
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        await page.waitForFunction(() =>
          document.activeElement?.hasAttribute("data-open-apps"),
        );
        row.search = { all, empty, matches, restored, focused };
        if (
          focused &&
          empty === 0 &&
          matches > 0 &&
          matches < all &&
          restored === all
        )
          row.launcher = "verified";
      }
    }
  } catch (error) {
    row.failure = error.name;
  } finally {
    await page.close();
  }
  return row;
}

export async function independentActions({ apps }, root, projects) {
  const { chromium, webkit } = await loadPlaywright();
  const browsers = [];
  const results = [];
  try {
    browsers.push(await chromium.launch());
    browsers.push(await webkit.launch());
    for (const app of apps.filter(
      (a) => a.delivery?.startsWith("standalone") && a.identity,
    )) {
      const before = await checkRelease(app.id);
      const parent =
        projects.find((p) => p.repository === app.owner)?.id ?? null;
      const entry = {
        id: app.id,
        parent,
        owner: app.owner,
        role: "signed-out",
        before,
        sources: {},
        targets: [],
      };
      results.push(entry);
      const cache = new Map();
      for (const target of ["release", "mounted"]) {
        if (!before[target]) continue;
        const { revision, url } = before[target];
        const result = { target, revision, visits: [] };
        entry.targets.push(result);
        if (!revision) {
          result.status = "blocked";
          continue;
        }
        if (!cache.has(revision)) {
          try {
            cache.set(revision, sources(root, app.owner, revision));
          } catch {
            cache.set(revision, null);
          }
          entry.sources[revision] = cache.get(revision)?.rows ?? null;
        }
        for (const path of ["", ...(extra[app.id] || [])]) {
          const route = new URL(path, new URL(".", url));
          const visits = await Promise.all(
            browsers.map((browser, i) =>
              visit(browser, i ? 390 : 1440, route, cache.get(revision)),
            ),
          );
          result.visits.push(...visits);
        }
      }
      entry.after = await checkRelease(app.id);
      for (const row of entry.targets) {
        row.stable = Boolean(
          row.revision &&
          row.revision === entry.after[row.target]?.revision &&
          (row.target !== "mounted" ||
            (before.expected === row.revision &&
              entry.after.expected === row.revision &&
              before.composer?.revision &&
              before.composer.revision === entry.after.composer?.revision)),
        );
        if (!row.stable)
          for (const visit of row.visits)
            if (visit.launcher === "verified") visit.launcher = "untested";
      }
    }
  } finally {
    await Promise.all(browsers.map((browser) => browser.close()));
  }
  return results;
}
