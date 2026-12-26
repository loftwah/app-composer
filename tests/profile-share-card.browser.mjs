import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { launchLayoutBrowser } from "../scripts/lib/playwright.mjs";

const { build } = createRequire(import.meta.resolve("wrangler"))("esbuild");
const origin = "https://composer.test";
const profile = {
  id: origin + "/showcase/p/night/",
  name: "Night Signal",
  revision: "1".repeat(64),
  shareImage: origin + "/manual.png",
};
const bundle = await build({
  stdin: {
    contents: `
import {createRoot} from "react-dom/client";
import {ShareCard} from "./src/plugins/miniapps/share-card";
import "./src/plugins/miniapps-admin.css";
const profile=${JSON.stringify(profile)};
window.operations=[];
async function request(operation,fields){
 window.operations.push(operation);
 return {profile,approved:fields?.receipt.image??null};
}
createRoot(document.getElementById("app")).render(<ShareCard publicPath="/showcase/p/night/" draftOnly publicationPending request={request}/>);
`,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  outfile: "app.js",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
});
const browser = await launchLayoutBrowser();
try {
  for (const width of [390, 1366]) {
    const phone = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch: phone,
      colorScheme: phone ? "dark" : "light",
    });
    page.setDefaultTimeout(6000);
    const png = async (color) =>
      Buffer.from(
        await page.evaluate((value) => {
          const canvas = document.createElement("canvas");
          canvas.width = 1200;
          canvas.height = 630;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = value;
          ctx.fillRect(0, 0, 1200, 630);
          ctx.fillStyle = "#fff";
          ctx.font = "bold 80px sans-serif";
          ctx.fillText("Night Signal", 90, 330);
          return canvas.toDataURL().split(",")[1];
        }, color),
        "base64",
      );
    const manual = await png("#202141");
    const candidate = process.env.PROFILE_PNG
      ? readFileSync(process.env.PROFILE_PNG)
      : await png("#832545");
    const sha256 = createHash("sha256").update(candidate).digest("hex");
    const receipt = {
      format: "linkarooie.share-card",
      version: 1,
      profile: { id: profile.id, revision: profile.revision },
      text: {
        name: profile.name,
        handle: "night",
        description: "Good company after dark.",
      },
      renderer: {},
      preset: { id: "music", version: 1 },
      image: {
        path: "/brand/generated/profile-" + sha256 + ".png",
        sha256,
        type: "image/png",
        width: 1200,
        height: 630,
        alt: "Night Signal, a fictional music project.",
      },
    };
    const unexpected = [];
    await page.route("**/*", (r) => {
      const url = new URL(r.request().url());
      if (url.origin === origin) {
        if (url.pathname === "/")
          return r.fulfill({
            contentType: "text/html",
            body: '<!doctype html><meta name="viewport" content="width=device-width"><style>:root{color-scheme:dark light;font:16px system-ui}</style><link rel="stylesheet" href="app.css"><div class="composer-admin" id="app"></div><script src="app.js"></script>',
          });
        if (url.pathname === "/manual.png")
          return r.fulfill({ contentType: "image/png", body: manual });
        const asset = bundle.outputFiles.find((f) =>
          f.path.endsWith(url.pathname),
        );
        if (asset)
          return r.fulfill({
            contentType: url.pathname.endsWith("css")
              ? "text/css"
              : "text/javascript",
            body: asset.text,
          });
      }
      unexpected.push(url.href);
      return r.abort();
    });
    await page.goto(origin);
    const activate = (locator) =>
      phone ? locator.tap() : locator.press("Enter");
    await activate(page.locator("summary"));
    const load = async () =>
      page
        .getByLabel("Prepared adoption receipt")
        .setInputFiles({
          name: "receipt.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(receipt)),
        });
    const preview = async (buffer) =>
      page
        .getByLabel("Matching PNG")
        .setInputFiles({ name: "card.png", mimeType: "image/png", buffer });
    await load();
    await preview(manual);
    await page.getByText(/does not match/).waitFor();
    assert.equal(await page.locator("canvas").isVisible(), false);
    await preview(candidate);
    await page.locator("canvas").waitFor();
    const submit = page.getByRole("button", {
      name: "Select image for next publication",
    });
    assert.ok(await submit.isDisabled());
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.env.PROFILE_SHOTS)
      await page.screenshot({
        path: process.env.PROFILE_SHOTS + "/review-" + width + ".png",
        fullPage: true,
      });
    await activate(page.getByRole("button", { name: "Keep current image" }));
    await load();
    await preview(candidate);
    await page.getByRole("checkbox").check();
    await activate(submit);
    await page.getByText(/Image selected in your saved draft/).waitFor();
    assert.deepEqual(await page.evaluate(() => window.operations), [
      "snapshot",
      "snapshot",
      "adopt",
    ]);
    assert.deepEqual(unexpected, []);
    console.log({ width, sha256, unexpected });
    await page.close();
  }
} finally {
  await browser.close();
}
