import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PNG } from "pngjs";
import { unzip } from "../lib/launch-kit/archive.mjs";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = new URL(process.argv[2] ?? "http://localhost:4321").origin;
const bioText = "A fictional guide to footpaths.";
const draftText = "Unsaved edit";
const invalidText = "not a file";
const identityName = "identity.json";
const uploadName = "stripes.png";
const altText = "Blue and green stripes";
const permissionText = "Fictional test";
const privateFields = [
  bioText,
  draftText,
  invalidText,
  identityName,
  uploadName,
  altText,
  permissionText,
];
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
    let blockedCdn = 0;
    const exposed = new Set();
    await p.route("**/*", (r) => {
      const req = r.request();
      const url = new URL(req.url());
      const content = [
        req.url(),
        JSON.stringify(req.headers()),
        req.postDataBuffer()?.toString("utf8") ?? "",
      ].join("\n");
      for (const field of privateFields) {
        const encoded = encodeURIComponent(field);
        if (
          [field, encoded, encoded.replaceAll("%20", "+")].some((value) =>
            content.includes(value),
          )
        )
          exposed.add(field);
      }
      if (req.method() !== "GET") {
        if (
          req.method() === "POST" &&
          url.origin === origin &&
          url.pathname.startsWith("/cdn-cgi/challenge-platform/")
        ) {
          blockedCdn++;
        } else {
          sent.push(req.method());
        }
        return r.abort();
      }
      return url.origin === origin ? r.continue() : r.abort();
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
    await bio.fill(bioText);
    const download = async (name) => {
      const [file] = await Promise.all([
        p.waitForEvent("download"),
        panel.getByRole("button", { name }).click(),
      ]);
      return readFile(await file.path());
    };
    const data = await download("Download identity details");
    await bio.fill(draftText);
    const choose = (buffer) =>
      panel.getByLabel("Review identity file").setInputFiles({
        name: identityName,
        mimeType: "application/json",
        buffer,
      });
    await choose(Buffer.from(invalidText));
    await panel.getByText(/Nothing changed/).waitFor();
    assert.equal(await bio.inputValue(), draftText);
    await choose(data);
    await panel.getByText(/Review the fields below/).waitFor();
    await panel.getByRole("button", { name: /Use these details/ }).click();
    assert.equal(await bio.inputValue(), bioText);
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
    await panel.getByLabel("Original picture").setInputFiles({
      name: uploadName,
      mimeType: "image/png",
      buffer: PNG.sync.write(raster),
    });
    await panel.getByLabel("Describe this picture").fill(altText);
    await panel.getByLabel("Vertical focus").press("End");
    const prepare = panel.getByRole("button", { name: "Prepare variants" });
    assert(await prepare.isDisabled());
    await panel.getByLabel("Creator and permission").fill(permissionText);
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
    assert.deepEqual(
      [...exposed],
      [],
      "Test profile data reached a network request",
    );
    assert.deepEqual(sent, []);
    console.log(
      engine.name(),
      width,
      `blocked CDN posts: ${blockedCdn}`,
      "identity reviewed, invalid replacement retained the draft, banner hashes and dimensions checked",
    );
  } finally {
    await browser.close();
  }
}
