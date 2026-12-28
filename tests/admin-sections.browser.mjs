import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
const bundle = await build({
  stdin: {
    contents: `
      import {createRoot} from "react-dom/client";
      import {AdminFinder} from "./src/plugins/admin-finder";
      const root = createRoot(document.querySelector('main'));
      root.render(<AdminFinder />);
    `,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  outdir: "out",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
const prefix = "/_emdash/admin/plugins/composer-stacks/";
const link = (path, label) =>
  '<li><a href="' +
  prefix +
  path +
  '"' +
  (path === "overview" ? ' aria-current="page"' : "") +
  ">" +
  label +
  "</a></li>";
const group = (name, links) =>
  '<div data-sidebar="group"><div data-sidebar="group-label"><div>' +
  name +
  '</div></div><ul data-sidebar="menu">' +
  links +
  "</ul></div>";
const folder = (name, links) =>
  "<li><div><button>" + name + "</button><ul>" + links + "</ul></div></li>";
const html = `<style>body{margin:0;font:16px system-ui;}aside{width:225px;}ul{list-style:none;padding:0}li{padding:4px;}main{margin:1rem;}button{font:inherit;}</style>
<aside class="emdash-sidebar" data-state="expanded">
<ul>${link("dashboard", "Dashboard")}</ul>
${group("Admin", link("users", "Users") + link("settings", "Settings"))}
${group("Plugins", folder("Projects", link("command-centre", "Command centre") + link("delivery", "Delivery runs")) + folder("Publishing", link("media", "Images &amp; video")) + folder("Workspace", link("overview", "Workspace home") + link("resources", "App resources")))}
</aside><main></main>`;
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 720 } });
    page.setDefaultTimeout(4000);
    await page.route("**/*", (route) =>
      route.fulfill({ contentType: "text/html", body: html }),
    );
    await page.goto("https://example.test" + prefix + "overview");
    await page.evaluate(
      (path) =>
        sessionStorage.setItem(
          "composer:recent-admin:1",
          JSON.stringify([path + "delivery", path + "unauthorized"]),
        ),
      prefix,
    );
    const links = page.locator("aside a:visible");
    assert.equal(await links.count(), 8);
    await page.addStyleTag({
      content: bundle.outputFiles.find((file) => file.path.endsWith(".css"))
        .text,
    });
    await page.addScriptTag({
      content: bundle.outputFiles.find((file) => file.path.endsWith(".js"))
        .text,
    });
    const other = page.getByRole("button", { name: /Other sections/ });
    await other.waitFor();
    assert.equal(await links.count(), 3);
    await other.press("Enter");
    assert.equal(await links.count(), 6);
    await other.press("Space");
    await page.keyboard.press("/");
    const search = page.getByRole("searchbox");
    await search.waitFor();
    assert.equal(
      await page.locator(".af-item a").first().innerText(),
      "Delivery runs",
    );
    assert.equal(await page.locator('a[href*="unauthorized"]').count(), 0);
    await search.fill("project map");
    assert.equal(
      await page.locator(".af-item a").innerText(),
      "Command centre",
    );
    await search.press("ArrowDown");
    assert.equal(
      await page.evaluate(() => document.activeElement.textContent),
      "Command centre",
    );
    await page.keyboard.press("ArrowUp");
    await search.press("Escape");
    assert.equal(await search.inputValue(), "");
    await search.fill("deploy failed");
    assert.equal(await page.locator(".af-item a").innerText(), "Delivery runs");
    assert.ok(
      await page.evaluate(
        () =>
          document.querySelector("dialog").scrollWidth <=
          document.querySelector("dialog").clientWidth,
      ),
    );
    await search.press("Escape");
    await search.press("Escape");
    assert.equal(await page.locator("dialog[open]").count(), 0);
    await page.evaluate(
      () => (document.querySelector("aside").dataset.state = "collapsed"),
    );
    assert.equal(await links.count(), 8);
    await page.evaluate(() => {
      const desktop = document.querySelector("aside");
      const mobile = document.createElement("nav");
      mobile.className = "emdash-sidebar";
      mobile.dataset.mobile = "true";
      mobile.innerHTML = desktop.innerHTML;
      mobile
        .querySelectorAll(".af-section")
        .forEach((button) => button.remove());
      desktop.replaceWith(mobile);
    });
    await other.waitFor();
    assert.equal(await page.locator("nav.emdash-sidebar a:visible").count(), 3);
    await other.click();
    assert.equal(await page.locator("nav.emdash-sidebar a:visible").count(), 6);
    await page.close();
    console.log(
      width,
      "sidebar, permissions, keyboard, search and icon rail passed",
    );
  }
} finally {
  await browser.close();
}
