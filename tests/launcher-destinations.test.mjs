import test from "node:test";
import assert from "node:assert/strict";
import {existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {maintainPublicUiAssets} from "../scripts/public-ui-assets.mjs";
import {apps} from "../src/lib/apps.ts";
import {printsDiscovery} from "../src/lib/prints-site.mjs";
import {ldrawDestination} from "../src/lib/ldraw-entry.mjs";

const source = readFileSync(new URL("../src/browser/launcher.ts", import.meta.url), "utf8");
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

function block(name) {
  const match = source.match(new RegExp(`/\\* ${name}:start \\*/([\\s\\S]*?)/\\* ${name}:end \\*/`));
  assert.ok(match, `missing ${name} block in src/browser/launcher.ts`);
  return match[1];
}

// The controller must stay a single classic-deferred script, so its pure data
// and ranking functions are marked blocks rather than an import graph. Node's
// type stripping runs the exact authored code, not a copied expectation.
async function loadBlocks() {
  const dir = mkdtempSync(join(tmpdir(), "composer-launcher-"));
  try {
    const path = join(dir, "launcher-blocks.mts");
    writeFileSync(path, `${block("launcher-registry")}\n${block("launcher-logic")}\nexport {destinations, searchWords, scoreDestination, scoreText, visibleDestinations};\n`);
    return await import(pathToFileURL(path).href);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}

const blocks = await loadBlocks();
const destinations = blocks.destinations;
const {searchWords, scoreDestination, visibleDestinations} = blocks;

const groupOrder = ["make", "explore", "tool", "apps", "more"];
const ranked = (query, audience = "public") => visibleDestinations(destinations, audience)
  .map((destination, order) => ({destination, order, score: scoreDestination(destination, searchWords(query))}))
  .filter(entry => entry.score >= 0)
  .sort((a, b) => b.score - a.score || groupOrder.indexOf(a.destination.group) - groupOrder.indexOf(b.destination.group) || a.order - b.order)
  .map(entry => entry.destination.name);

const same = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.startsWith("/") && b.startsWith("/")) return a.replace(/\/$/, "") === b.replace(/\/$/, "");
  try {
    return new URL(a).href.replace(/\/$/, "") === new URL(b).href.replace(/\/$/, "");
  } catch {
    return false;
  }
};

test("the launcher registry is a complete, unique inventory with real routes", () => {
  assert.ok(destinations.length >= 30, "the menu must keep the full inventory");
  assert.equal(new Set(destinations.map(item => item.name)).size, destinations.length, "names must be unique");
  const hrefs = destinations.map(item => item.path ?? item.href);
  assert.equal(new Set(hrefs).size, hrefs.length, "one destination per working href");
  const hosts = new Set();
  for (const item of destinations) {
    assert.ok(["public", "invitation"].includes(item.audience), item.name + " needs an audience");
    assert.ok(groupOrder.includes(item.group), item.name + " needs a task group");
    assert.ok(item.description.trim().length > 10, item.name + " needs a plain-language outcome");
    assert.ok(item.keywords.trim().length > 0, item.name + " needs search keywords");
    if (item.href) {
      const url = new URL(item.href);
      assert.equal(url.protocol, "https:", item.name + " must use HTTPS");
      assert.equal(url.username, "", item.name + " must not embed credentials");
      assert.equal(url.password, "", item.name + " must not embed credentials");
      hosts.add(url.hostname);
    }
    if (item.path) {
      assert.match(item.path, /^\//, item.name + " is a Composer-relative route");
      assert.ok(!item.path.includes("\\") && !item.path.startsWith("//"), item.name + " has an ambiguous path");
    }
    assert.ok(item.path || item.href, item.name + " needs a destination");
  }
  assert.deepEqual([...hosts].sort(), [
    "ai.loftwah.com",
    "composer-dock-drop.loftwah.workers.dev",
    "composer-launch-kit.loftwah.workers.dev",
    "composer-paperwork.loftwah.workers.dev",
    "ldraw.loftwah.com",
    "media.loftwah.com",
    "paperwork.loftwah.com",
    "ready.loftwah.com",
    "share.loftwah.com",
    "spin.loftwah.com",
  ].sort());
});

test("every relative destination resolves to an authored Composer page", () => {
  const pages = new URL("../src/pages/", import.meta.url);
  const exists = route => {
    const clean = new URL(route, "https://composer.test").pathname.replace(/\/$/, "") || "/";
    if (clean === "/share/experiences/twenty-one-questions") return existsSync(new URL("share/experiences/[game].astro", pages)) && read("src/lib/share-experiences.ts").includes('"twenty-one-questions":');
    if (clean.startsWith("/_emdash/")) return true; // Native plugin pages, gated by EmDash.
    if (clean === "/leave-a-message") return read("src/pages/apps.astro").includes(clean);
    if (["/guestbook", "/showcase"].includes(clean)) return true; // Separately pinned Worker mounts.
    if (clean === "/") return existsSync(new URL("index.astro", pages));
    const base = new URL(clean.slice(1), pages);
    return ["astro", "ts", "tsx"].some(extension => existsSync(new URL(`${base.href}.${extension}`)))
      || ["astro", "ts", "tsx"].some(extension => existsSync(new URL(`${base.href}/index.${extension}`)));
  };
  for (const item of destinations.filter(entry => entry.path)) {
    assert.ok(exists(item.path), `${item.name} points at a stale route: ${item.path}`);
  }
});

test("app destinations reconcile with the public app catalogue, one entry each", () => {
  const catalogue = new Map(apps.map(app => [app.id, app]));
  const represented = new Set();
  for (const item of destinations.filter(entry => entry.catalogue)) {
    const app = catalogue.get(item.catalogue);
    assert.ok(app, `${item.name} names an unknown catalogue app: ${item.catalogue}`);
    assert.ok(!represented.has(item.catalogue), `${item.catalogue} must appear once in the launcher`);
    represented.add(item.catalogue);
    if (item.href) assert.ok(same(item.href, app.standalone), `${item.name} must open its working standalone app`);
    else {
      assert.ok(same(item.path, app.href), `${item.name} must use the catalogue entry`);
      if (item.catalogue === "media-studio")
        assert.equal(item.memberPath, "/media-studio/studio", "the signed-in studio entry is the documented workspace route");
    }
  }
  assert.deepEqual([...represented].sort(), apps.map(app => app.id).sort());
});

test("anonymous visitors get three small task groups and no private destinations", () => {
  const publicItems = visibleDestinations(destinations, "public");
  const privateNames = ["My profile / My apps", "People & access", "Your creator stacks", "Manage mini-apps"];
  for (const name of privateNames) assert.ok(!publicItems.some(item => item.name === name), `${name} must not be visible anonymously`);
  for (const item of publicItems) assert.equal(item.audience, "public");
  for (const group of ["make", "explore", "tool"]) {
    const featured = publicItems.filter(item => item.group === group);
    assert.ok(featured.length >= 2 && featured.length <= 4, `${group} needs a small first view`);
    for (const item of featured) assert.ok(item.aliases?.length, `${item.name} needs plain-language aliases`);
  }
  assert.ok(publicItems.filter(item => ["make", "explore", "tool"].includes(item.group)).length <= 9);
  assert.ok(visibleDestinations(destinations, "member").length > publicItems.length);
  assert.ok(visibleDestinations(destinations, "member").some(item => item.name === "My profile / My apps"));
  for (const item of destinations.filter(entry => entry.audience === "invitation")) {
    assert.match(item.path, /^\/(?:me|people|_emdash\/)/, `${item.name} must be an invited account route`);
  }
  const ownerOnly = destinations.filter(entry => entry.ownerOnly).map(entry => entry.name).sort();
  assert.deepEqual(ownerOnly, ["Manage mini-apps", "People & access", "Your creator stacks"]);
  for (const item of destinations.filter(entry => entry.ownerOnly)) assert.equal(item.audience, "invitation");
});

test("plain-language aliases rank the intended job first", () => {
  for(const [query, name] of [
    ["sp16", "Play SP-16"], ["make a beat", "Play SP-16"], ["no coding agent", "Get Ready"],
    ["21 questions", "21 Questions"], ["timed lyrics", "Clip and caption a video"],
    ["reopen profile card zip", "Make a profile card"], ["garden form", "Try a completed PDF"],
    ["leave a message", "Leave Loftwah a message"], ["review messages", "Try reviewing messages"],
    ["profile card", "Make a profile card"], ["play a game", "Play Dock Drop"],
    ["remix dock drop", "Remix Dock Drop"], ["ldraw guide", "Learn to draw in LDraw"],
  ]) assert.equal(ranked(query)[0],name,query);
  assert.equal(ranked("create site")[0], "Create a site");
  assert.equal(ranked("new project")[0], "Create a site");
  assert.equal(ranked("edit media")[0], "Media Studio");
  assert.equal(ranked("check a link")[0], "Check a page before sharing");
  assert.equal(ranked("operate an app")[0], "Your app, your admin");
  assert.ok(ranked("publish").includes("Linkarooie"));
  assert.ok(ranked("postcard")[0] === "Here / there");
  for (const query of ["images", "image workbench", "image editor", "edit images", "resize image"]) {
    assert.equal(ranked(query)[0], "Edit images", `${query} must open Image Tools`);
  }
  for (const query of ["favicon", "make a favicon", "site icon", "app icon", "make an icon"]) {
    assert.equal(ranked(query)[0], "Prepare launch artwork", `${query} must open Launch Kit icons`);
  }
  for (const query of ["sprite atlas", "sprite sheet", "spritesheet", "make a sprite atlas", "make a sprite sheet"]) {
    assert.equal(ranked(query)[0], "Edit images", `${query} must open Image Tools sprite atlas`);
  }
  for (const query of ["social sizes", "make 4 social sizes", "social kit"]) {
    assert.equal(ranked(query)[0], "Edit images", `${query} must open Image Tools`);
  }
  for (const query of ["portfolio analytics", "portfolio report kits", "report share kit"]) {
    assert.equal(ranked(query)[0], "Portfolio report kits", `${query} must open the public portfolio reports`);
  }
  for (const query of ["caption a video", "subtitle a clip", "srt", "webvtt"]) {
    assert.equal(ranked(query)[0], "Clip and caption a video", `${query} must open the local clip editor`);
  }
  assert.equal(ranked("caption a sample clip")[0], "Caption a sample clip");
  assert.equal(ranked("script captions")[0], "Caption a sample clip");
  assert.equal(ranked("edit a sample diagram")[0], "Edit a sample diagram");
  assert.equal(ranked("diagram templates")[0], "Edit a sample diagram");
  assert.equal(ranked("contact sheet")[0], "Save video frames");
  assert.equal(ranked("top 9")[0], "Your Top Nine");
  assert.equal(ranked("play")[0], "Play");
  assert.equal(ranked("top 9 backup")[0], "Open a Top Nine backup");
  assert.equal(ranked("launch kit html")[0], "Copy HTML tags");
  assert.equal(ranked("launch kit zip")[0], "Open a saved kit");
  assert.equal(ranked("reopen profile card zip")[0], "Make a profile card");
  assert.equal(ranked("launch kit")[0], "Prepare launch artwork");
  assert.equal(ranked("nothing-matches-xyz").length, 0);
});

test("independent apps include each play destination together without needing the Composer shell", () => {
  const entries = visibleDestinations(destinations, "public").filter(item => item.playApp);
  assert.deepEqual(entries.map(item => item.path ?? item.href), ["/play", "https://spin.loftwah.com/", "/top-nine"]);
  assert.ok(entries.every(item => item.group === "apps"));
  assert.equal(ranked("spin")[0], "Spin by Maestro");
  assert.equal(ranked("top nine")[0], "Your Top Nine");
  assert.equal(ranked("wheel of names")[0], "Spin by Maestro");
});

test("renamed tasks remain findable by their previous names", () => {
  assert.equal(ranked("init")[0], "Create a site");
  for (const term of ["gig","running order","event programme"]) assert.equal(ranked(term)[0], "Event programmes");
  assert.equal(ranked("content and form builder")[0], "Shape your content");
  assert.equal(ranked("follow-along tutorial")[0], "Follow the tutorial");
  assert.equal(ranked("explore app composer")[0], "Browse by task");
  assert.equal(ranked("review share report")[0], "Review a saved check");
});

test("the first view ranks names above descriptive mentions", () => {
  assert.equal(ranked("linkarooie")[0], "Linkarooie");
  assert.equal(ranked("moderation")[0], "Here / there");
  const words = searchWords("  Create   SITE ");
  assert.deepEqual(words, ["create", "site"]);
});

test("app rows carry the shared device-support note before opening", () => {
  const component = read("src/components/AppLauncher.astro");
  const controller = read("src/browser/launcher.ts");
  assert.match(component, /apps\.map\(app => app\.id\), "dock-drop"/);
  assert.match(component, /deviceSummary\(support\)/);
  assert.match(component, /<dialog \{\.\.\.deviceNotes\}/);
  assert.match(controller, /const deviceApp = item\.catalogue \?\? item\.deviceApp;\s+if \(deviceApp && dialog\?\.hasAttribute\("data-app-names"\)\) \{\s+const deviceNote/);
  assert.match(controller, /className = "launcher-device"/);
  assert.match(controller, /dialog\?\.getAttribute\(`data-launcher-device-\$\{deviceApp\}`\)\s+\?\? "Device support not checked yet"/);
  const message = destinations.find(item => item.name === "Leave Loftwah a message");
  assert.equal(message.deviceApp, undefined, "text-only invitations must not show postcard crop advice");
  assert.match(message.description, /Text only/);
  for (const name of ['Play Dock Drop', 'Open a saved kit', 'Copy HTML tags', 'Make a profile card', 'Edit a sample diagram', 'Try a completed PDF', 'Edit images']) {
    const entry = destinations.find(item => item.name === name);
    assert.ok(entry?.deviceApp === 'dock-drop' || apps.some(app => app.id === entry?.deviceApp), name);
    assert.equal(entry.catalogue, undefined);
  }
  assert.ok(destinations.every(item => !Object.hasOwn(item, "device")), "the client registry must not copy support assessments");
});

test("launcher shell adds the app and public project rows alongside server-derived viewer state", () => {
  const component = read("src/components/AppLauncher.astro");
  assert.equal(component.match(/data-destination/g)?.length, 5);
  assert.match(component,/cabinet.enabled && <li data-destination/);
  for(const action of ["Open my studio","Studio story","Build your studio","Studio tutorial"]) assert.ok(component.includes(action));
  assert.match(component, /data-local-launcher-group="apps" data-keywords=\{spinDiscovery\.keywords\}/);
  assert.match(component, /\.\.\.publicProjectSearchEntries\(\)/);
  assert.match(component, /\.\.\.mossWorkshopSearchEntries, \.\.\.creationSearchEntries/);
  assert.match(component, /searchEntries\.map\(entry =>[\s\S]*?data-local-launcher-group="more"/);
  assert.match(component, /data-local-launcher-group="apps" data-keywords=\{printsDiscovery\.keywords\}/);
  assert.match(component, /href=\{printsDiscovery\.href\}/);
  assert.ok(!destinations.some(item => item.path === printsDiscovery.href), "the shared registry must not duplicate the local row");
  assert.match(component, /Astro\.locals\.user/);
  assert.match(component, /data-viewer=\{member \? 'member' : 'public'\}/);
  assert.match(component, /data-launcher-recents=\{member \? '\/api\/launcher\/recents' : undefined\}/);
  assert.doesNotMatch(component, /user\.id|user\.email|\$\{member\}/, "no owner identity in the launcher markup");
  assert.match(read("public/brand/launcher.js"), /launcher-registry:start/, "the generated controller carries the registry");
});

test("the Depot article opens the public Event trays scene through the LDraw shortcut", () => {
  const article = read("src/pages/articles/depot-agent-feedback-loop.md");
  const href = article.match(/href="([^"]+)">Edit in LDraw<\/a>/)?.[1];
  assert.equal(href, "/ldraw?scene=linkarooie-trays-v1");
  const entry = new URL(href, "https://composer.loftwah.com");
  entry.searchParams.set("analytics", "off");
  entry.searchParams.set("qa", "workshop-check");
  assert.equal(ldrawDestination(entry).href, "https://ldraw.loftwah.com/?scene=linkarooie-trays-v1&analytics=off&qa=workshop-check");
});

test("the LDraw shortcut ignores unknown, private or ambiguous drawing parameters", () => {
  const entry = "https://composer.loftwah.com/ldraw";
  assert.equal(ldrawDestination(entry).href, "https://ldraw.loftwah.com/");
  const query = "?scene=linkarooie-trays-v1&scene=unknown&drawing=private&account=private&url=https://example.com";
  assert.equal(ldrawDestination(entry + query).href, "https://ldraw.loftwah.com/");
  assert.equal(ldrawDestination(entry + "?scene=https://example.com").href, "https://ldraw.loftwah.com/");
});

test("exact app names outrank longer titles with the same words", () => {
  const words = searchWords("media studio");
  const score = name => blocks.scoreText(name, "", "", [], words);
  assert.ok(score("Media Studio") > score("Media Studio Image Tools"));
  assert.equal(score("Studio"), -1);
});

test("players can find Bodyboarding from Maestro search", () => {
  for (const viewer of ["public", "member"]) {
    for (const query of ["bodyboarding", "Loftwah Pro Bodyboarding", "wrong way right", "bodyboarding game"]) {
      assert.equal(ranked(query, viewer)[0], "Loftwah Pro Bodyboarding");
    }
    assert.equal(ranked("games", viewer)[0], "Game Studio");
  }
});

test("launcher runtime updates only its mark and controller after all destinations pass", t => {
  const root = mkdtempSync(join(tmpdir(), "launcher-runtime-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dirs = ["app-composer-launch-kit", "app-composer-hello"].map(name => {
    const dir = join(root, name);
    const brand = join(dir, "public/brand");
    mkdirSync(join(brand, "apps"), { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name }));
    writeFileSync(join(brand, "launcher.js"), "old");
    writeFileSync(join(brand, "launcher.css"), "local layout");
    writeFileSync(join(brand, "apps/launch-kit-20261023-32.png"), "local icon");
    return dir;
  });
  const file = (i, name) => join(dirs[i], "public/brand", name);
  const update = options => maintainPublicUiAssets(dirs, { launcherRuntimeOnly: true, ...options });
  assert.throws(() => update({ launcherOnly: true }), /one asset scope/);
  const link = file(1, "maestro-ink.svg");
  linkSync(file(1, "launcher.css"), link);
  assert.throws(() => update({ write: true }), /linked/);
  assert.equal(readFileSync(file(0, "launcher.js"), "utf8"), "old");
  assert(!existsSync(file(0, "maestro-ink.svg")));
  rmSync(link);
  assert.equal(update().filter(file => file.changed).length, 4);
  assert.equal(update({ write: true }).length, 4);
  assert(update().every(file => !file.changed));
  for (const i of [0, 1]) {
    for (const name of ["maestro-ink.svg", "launcher.js"])
      assert.equal(readFileSync(file(i, name), "utf8"), read("public/brand/" + name));
    assert.equal(readFileSync(file(i, "launcher.css"), "utf8"), "local layout");
    assert.equal(readFileSync(file(i, "apps/launch-kit-20261023-32.png"), "utf8"), "local icon");
  }
});

test("independent launcher layout keeps the app palette in every distribution scope", t => {
  const root = mkdtempSync(join(tmpdir(), "launcher-style-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const brand = join(root, "public/brand");
  mkdirSync(join(brand, "apps"), { recursive: true });
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "app-composer-hello" }));
  const update = options => maintainPublicUiAssets([root], options);
  const style = { launcherStyleOnly: true };
  const css = join(brand, "launcher.css");
  assert.throws(() => update({ ...style, launcherRuntimeOnly: true }), /one asset scope/);
  assert.deepEqual(update(style).map(file => file.name), ["launcher.css"]);
  assert(!existsSync(css));
  update({ ...style, write: true });
  const expected = readFileSync(css, "utf8");
  assert.match(expected, /composer\.palette\/1/);
  assert.match(expected, /--composer-action: #fc5b05;/);
  assert.match(expected, /--menu-signal: #c74400;/);
  assert.doesNotMatch(expected, /@import|--maestro-/);
  const layout = sheet => sheet.slice(sheet.indexOf("#app-navigation[open]"));
  assert.equal(layout(expected), layout(read("public/brand/launcher.css")));
  assert(!existsSync(join(brand, "launcher.js")));
  for (const name of ["theme-control.css", "page-share.css", "page-share.mjs", "page-share-url.mjs"])
    writeFileSync(join(brand, name), "");
  for (const scope of [{ launcherOnly: true }, {}]) {
    writeFileSync(css, "drift");
    assert(update(scope).find(file => file.name === "launcher.css").changed);
    update({ ...scope, write: true });
    assert.equal(readFileSync(css, "utf8"), expected);
    assert(!existsSync(join(brand, "maestro-palette.css")));
    assert(update(scope).every(file => !file.changed));
  }
  linkSync(css, join(brand, "alias.css"));
  assert.throws(() => update({ ...style, write: true }), /linked/);
});
