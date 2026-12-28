import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { unzip } from "../lib/launch-kit/archive.mjs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2] ?? "http://localhost:4321").origin;
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 1440],
]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width, height: 870 },
      colorScheme: width === 390 ? "dark" : "light",
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(10000);
    const sent = [];
    await p.route("**/*", (r) => {
      const req = r.request();
      if (req.method() !== "GET") {
        sent.push(req.method());
        return r.abort();
      }
      return new URL(req.url()).origin === origin ? r.continue() : r.abort();
    });
    await p.goto(origin + "/init?assistance=easy");
    await p.waitForSelector("#init-form:not([inert])");
    await p.selectOption("[name=preset]", "showcase");
    const panel = p.locator("#init-identity");
    await panel.scrollIntoViewIfNeeded();
    await panel
      .getByText("Linkarooie identity and photos", { exact: true })
      .click();
    await panel.getByText("Bio, colours and sharing", { exact: true }).click();
    const bio = panel.getByLabel("Longer bio");
    await bio.fill("A fictional guide to footpaths.");
    const download = async (name) => {
      const [file] = await Promise.all([
        p.waitForEvent("download"),
        panel.getByRole("button", { name }).click(),
      ]);
      return readFile(await file.path());
    };
    const data = await download("Download identity details");
    await bio.fill("Unsaved edit");
    const choose = (buffer) =>
      panel
        .getByLabel("Review identity file")
        .setInputFiles({
          name: "identity.json",
          mimeType: "application/json",
          buffer,
        });
    await choose(Buffer.from("not a file"));
    await panel.getByText(/Nothing changed/).waitFor();
    assert.equal(await bio.inputValue(), "Unsaved edit");
    await choose(data);
    await panel.getByText(/Review the fields below/).waitFor();
    await panel.getByRole("button", { name: /Use these details/ }).click();
    assert.equal(await bio.inputValue(), "A fictional guide to footpaths.");
    await panel
      .getByText("Crop a portrait or banner on this device", { exact: true })
      .click();
    await panel
      .getByRole("combobox", { name: "Picture placement" })
      .selectOption("banner");
    const raster = new PNG({ width: 512, height: 512 });
    for (let i = 0; i < raster.data.length; i += 4) {
      raster.data[i] = i % 255;
      raster.data[i + 1] = Math.floor(i / 2048) % 256;
      raster.data[i + 2] = 120;
      raster.data[i + 3] = 255;
    }
    await panel
      .getByLabel("Original picture")
      .setInputFiles({
        name: "stripes.png",
        mimeType: "image/png",
        buffer: PNG.sync.write(raster),
      });
    await panel
      .getByLabel("Describe this picture")
      .fill("Blue and green stripes");
    await panel.getByLabel("Vertical focus").press("End");
    const prepare = panel.getByRole("button", { name: "Prepare variants" });
    assert(await prepare.isDisabled());
    await panel.getByLabel("Creator and permission").fill("Fictional test");
    await prepare.click();
    const files = unzip(await download("Download both sizes and receipt"));
    const receipt = JSON.parse(
      new TextDecoder().decode(files.get("picture.json")),
    );
    assert.equal(receipt.kind, "banner");
    assert.equal(receipt.crop.y, 100);
    assert.equal(files.size, 3);
    assert.deepEqual(
      receipt.variants.map((v) => [v.width, v.height]),
      [
        [1500, 500],
        [600, 200],
      ],
    );
    for (const v of receipt.variants) {
      const bytes = files.get(v.name);
      assert.equal(
        Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString(
          "hex",
        ),
        v.sha256,
      );
      const png = PNG.sync.read(Buffer.from(bytes));
      assert.equal(png.height, v.height);
    }
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    assert.deepEqual(sent, []);
    console.log(
      engine.name(),
      width,
      "identity reviewed, invalid replacement retained the draft, banner hashes and dimensions checked",
    );
  } finally {
    await browser.close();
  }
}
