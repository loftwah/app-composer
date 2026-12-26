import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
const { chromium, webkit } = await loadPlaywright();
const bundle = await build({
  stdin: {
    contents: `
import {createRoot} from "react-dom/client";
import {pages} from "./src/plugins/miniapps-admin";
import "./src/browser/stack-share";
const Page=pages["/apps"];
createRoot(document.getElementById("root")).render(<Page/>)
`,
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  write: false,
  outdir: "out",
  jsx: "automatic",
  plugins: [
    {
      name: "fixture",
      setup(b) {
        // Keep AppPage's real loading and failure boundaries. The finder
        // and unrelated side panels have no role in uploading a photo.
        b.onResolve(
          {
            filter:
              /^\.\/(admin-finder|profile-settings-admin|miniapps\/(settings|collection-sources|share-card|showcase-workspace|postcard-journey))$/,
          },
          ({ path }) => ({ path, namespace: "panels" }),
        );
        b.onLoad({ filter: /.*/, namespace: "panels" }, () => ({
          contents: `
          export const withFinder=pages=>pages;
          const Empty=()=>null;
          export {Empty as Settings,Empty as CollectionSources,Empty as ProfileSettings,Empty as ShareCard,Empty as ShowcaseWorkspace,Empty as PostcardJourney};
        `,
        }));
        b.onResolve({ filter: /^\.\/api$/ }, () => ({
          path: "calls",
          namespace: "fixture",
        }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
          contents: `
 export async function call(app,action,data){
 if(action==="snapshot"){
   if(window.failure)throw Error("Refresh failed");
   return {items:[],config:{title:"Fixture"},revision:"a".repeat(40),site:"operator",url:"https://invalid.example"};
 }
 window.writes.push(data);
 await new Promise((resolve,reject)=>{window.done=resolve;window.lost=()=>reject(Error("lost"))})
 }
 `,
        }));
      },
    },
  ],
});
const imagePath = "/s/sample/share/v1-r1-" + "a".repeat(64) + ".png";
const data = {
  slug: "sample",
  title: "Title",
  description: "Hello",
  url: "https://composer.loftwah.com/s/sample",
  revision: 1,
  imagePath,
  imageUrl: "https://composer.loftwah.com" + imagePath,
};
for (const [engine, width] of [
  [chromium, 320],
  [webkit, 390],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 860 },
      hasTouch: width < 500,
      reducedMotion: "reduce",
      offline: true,
    });
    page.setDefaultTimeout(3000);
    page.on("pageerror", (e) => console.log(e.message));
    await page.setContent(
      `<main class="ca-main" id="root"></main><section data-stack-share><script type="application/json" data-stack-share-data>${JSON.stringify(data)}</script><button data-stack-copy>Copy</button><output data-stack-share-status></output></section>`,
    );
    await page.evaluate(() => {
      window.writes = [];
      window.decodes = [];
      const decode = window.createImageBitmap.bind(window);
      window.createImageBitmap = (file) =>
        new Promise((ok, fail) =>
          window.decodes.push(() => decode(file).then(ok, fail)),
        );
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: () => new Promise((ok) => (window.copied = ok)) },
      });
    });
    for (const file of bundle.outputFiles)
      await (file.path.endsWith(".css")
        ? page.addStyleTag({ content: file.text })
        : page.addScriptTag({ content: file.text }));
    await page.getByText("Add a photo for review").click();
    await page.locator("[name=image]").setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        await page.evaluate(
          () => document.createElement("canvas").toDataURL().split(",")[1],
        ),
        "base64",
      ),
    });
    const caption = page.locator("[name=caption]"),
      submit = page.locator("button[type=submit]"),
      msg = page.locator("p[role=status]");
    await caption.fill("First caption");
    await page.locator("[name=consent]").check();
    await submit.press("Enter");
    await page.evaluate(() =>
      document.querySelector("[name=caption]").form.requestSubmit(),
    );
    console.log(
      width,
      await msg.textContent(),
      await page.evaluate(() => window.decodes.length),
      await submit.isDisabled(),
    );
    assert.equal(await page.evaluate(() => window.decodes.length), 1);
    assert.ok(await submit.isDisabled());
    assert.match(await msg.textContent(), /Preparing/);
    await page.evaluate(() => window.decodes.shift()());
    await page.waitForFunction(() => window.writes.length === 1);
    assert.match(await msg.textContent(), /Uploading/);
    await caption.fill("New caption");
    await page.evaluate(() => {
      window.failure = true;
      window.done();
    });
    await page.getByText("Refresh failed").waitFor();
    assert.equal(await caption.inputValue(), "New caption");
    assert.ok(await submit.isDisabled());
    await page.evaluate(() =>
      document.querySelector("[name=caption]").form.requestSubmit(),
    );
    assert.equal(await page.evaluate(() => window.decodes.length), 0);
    await page.evaluate(() => (window.failure = false));
    await page.getByText("Check connection again").click();
    await page.waitForFunction(
      () => !document.querySelector("button[type=submit]").disabled,
    );
    assert.equal(await caption.inputValue(), "New caption");
    assert.equal(
      await page.evaluate(() => window.writes[0].caption),
      "First caption",
    );
    assert.match(await msg.textContent(), /newer/i);
    await page
      .getByRole("button", { name: "Linkarooie Curated collection" })
      .click();
    assert.match(await msg.textContent(), /before switching apps/);
    assert.equal(await caption.inputValue(), "New caption");
    assert.equal(
      await page.locator("[name=image]").evaluate((e) => e.files[0].name),
      "test.png",
    );
    assert.ok(await page.locator("[name=consent]").isChecked());
    await submit.click();
    await page.evaluate(() => window.decodes.shift()());
    await page.waitForFunction(() => window.writes.length === 2);
    await page.evaluate(() => window.lost());
    await page.waitForFunction(
      () => !document.querySelector("button[type=submit]").disabled,
    );
    assert.match(await msg.textContent(), /check.*review/i);
    assert.equal(await caption.inputValue(), "New caption");
    await submit.click();
    await page.locator("[name=consent]").uncheck();
    await page.evaluate(() => window.decodes.shift()());
    await page.getByText(/Nothing sent/).waitFor();
    assert.equal(await page.evaluate(() => window.writes.length), 2);
    await page.locator("[name=consent]").check();
    await submit.click();
    await page.evaluate(() => window.decodes.shift()());
    await page.waitForFunction(() => window.writes.length === 3);
    await page.evaluate(() => window.done());
    await page.waitForFunction(
      () => !document.querySelector("button[type=submit]").disabled,
    );
    assert.equal(await caption.inputValue(), "");
    await page.locator("[name=image]").setInputFiles({
      name: "bad.png",
      mimeType: "image/png",
      buffer: Buffer.from("broken"),
    });
    await caption.fill("Retain this");
    await page.locator("[name=consent]").check();
    await submit.click();
    await page.evaluate(() => window.decodes.shift()());
    await page.getByText(/could not be prepared/).waitFor();
    assert.equal(await caption.inputValue(), "Retain this");
    assert.equal(await page.evaluate(() => window.writes.length), 3);
    await page.getByRole("button", { name: "Clear photo draft" }).click();
    assert.equal(await caption.inputValue(), "");
    assert.equal(await page.locator("[name=image]").inputValue(), "");
    await page.locator("[data-stack-copy]").click();
    assert.match(await page.locator("output").textContent(), /Copying/);
    await page.evaluate(() => window.copied());
    await page.getByText("Copied the published stack link.").waitFor();
    console.log(
      width,
      "preserved edits across refresh failure and app switch, lost acknowledgement, copy passed",
    );
  } finally {
    await browser.close();
  }
}
