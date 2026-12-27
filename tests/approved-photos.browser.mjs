import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
const { chromium, webkit } = await loadPlaywright();
const bundle = await build({
  stdin: {
    contents: `
 import {createRoot} from "react-dom/client";
 import {ApprovedPhotos} from "./src/plugins/miniapps/showcase-workspace";
 import "./src/plugins/miniapps-admin.css";
 const root=createRoot(document.querySelector("main"));
 window.writes=[];
 const item={caption:"Same title",status:"approved",url:"https://other.invalid/untrusted"};
 window.show=(site,empty=false,error)=>root.render(<ApprovedPhotos key={site} site={site} busy={false} act={async(...args)=>window.writes.push(args)} error={error} approved={empty?[]:[{...item,id:"one"},{...item,id:"two",author:"<b>River</b>"},{...item,id:"../bad"},{...item,id:"private",status:"pending"}]}/>);
 window.show("operator");
 `,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  write: false,
  outdir: "out",
  jsx: "automatic",
});
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: width < 500,
    });
    page.setDefaultTimeout(3800);
    const reads = [];
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === "/")
        return r.fulfill({
          contentType: "text/html",
          body: '<main class="composer-admin"></main>',
        });
      if (u.pathname === "/brand/apps/linkarooie-new-105-v2-ce8afde8.webp")
        return r.fulfill({ path: "public" + u.pathname });
      reads.push(u.href);
      if (u.pathname.endsWith("/one")) return r.fulfill({ status: 404 });
      return r.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><rect width="120" height="90" fill="orange"/></svg>',
      });
    });
    await page.goto("https://composer.test/");
    for (const file of bundle.outputFiles)
      if (file.path.endsWith(".css"))
        await page.addStyleTag({ content: file.text });
      else await page.addScriptTag({ content: file.text });
    for (const [site, base] of [
      ["operator", "/guestbook"],
      ["creator-hub", "https://creator-hub-guestbook.loftwah.com"],
    ]) {
      if (site !== "operator") await page.evaluate((s) => window.show(s), site);
      await page.locator("summary").click();
      const select = page.locator("select");
      assert.deepEqual(await page.locator("option").allTextContents(), [
        "Choose a moment",
        "1. Same title",
        "2. Same title",
      ]);
      const cover = page.locator("figure img");
      await cover.evaluate((img) => img.decode());
      assert.deepEqual(
        await cover.evaluate((img) => [img.naturalWidth, img.naturalHeight]),
        [640, 360],
      );
      assert.equal(
        await page.locator("figcaption a").getAttribute("href"),
        "/share/artwork/new-105",
      );
      assert.equal(await page.locator(".ca-photo,button").count(), 0);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );

      await select.selectOption("one");
      await page.getByText("Photo unavailable.", { exact: false }).waitFor();
      assert(await page.locator("button").isDisabled());
      assert.equal(await page.locator("figure").count(), 0);
      await select.selectOption("two");
      await page.locator("img").evaluate((img) => img.decode());
      assert.equal(
        await page.locator("img").getAttribute("src"),
        base + "/media/two",
      );
      assert.equal(
        await page.locator("a").getAttribute("href"),
        base + "/item/two",
      );
      assert.equal(await page.locator("b").count(), 0);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.locator("button").click();
      await page.evaluate((s) => window.show(s, true), site);
      await page
        .getByText("No approved photos yet.", { exact: false })
        .waitFor();
      assert.equal(await page.locator(".ca-photo,button").count(), 0);
      assert.equal(await cover.count(), 1);
    }
    assert.equal(reads.length, 4);
    assert.deepEqual(
      await page.evaluate(() => window.writes.map((a) => a.slice(0, 3))),
      Array(2).fill(["showcase", "feature", { item: "two" }]),
    );
    console.log(width, reads);
  } finally {
    await browser.close();
  }
}
