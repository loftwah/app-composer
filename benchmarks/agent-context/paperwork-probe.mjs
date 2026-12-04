import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const [trial, evidence] = process.argv.slice(2);
const require = createRequire(resolve(trial, "package.json"));
const { chromium } = require("playwright");
const { PDFDocument } = require("pdf-lib");
const dist = resolve(trial, "dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".mjs": "text/javascript", ".svg": "image/svg+xml", ".wasm": "application/wasm",
  ".pdf": "application/pdf", ".ttf": "font/ttf", ".json": "application/json" };
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, "http://127.0.0.1").pathname;
    const path = resolve(dist, "." + (pathname === "/" ? "/index.html" : pathname));
    if (!path.startsWith(dist + "/")) throw new Error("Invalid path");
    const data = await readFile(path);
    response.writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream" });
    response.end(data);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
const score = [];
const observations = {};
let originalMutated = false;
let completedOriginalDownload = false;
let browser;

async function point(name, probe) {
  try {
    await probe();
    score.push({ name, pass: true });
  } catch (error) {
    score.push({ name, pass: false, problem: error.message.split("\n")[0] });
  }
}

try {
  browser = await chromium.launch({ timeout: 12000 });
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: "block", viewport: { width: 1240, height: 900 } });
  await context.route("**/*", (route) => {
    const address = route.request().url();
    return address.startsWith(origin + "/") || address.startsWith("blob:") || address.startsWith("data:")
      ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(2500);
  await page.goto(origin, { waitUntil: "networkidle", timeout: 12000 });
  const action = page.getByRole("button", { name: /(?:download|save).*original|original.*(?:download|save)/i })
    .or(page.getByRole("link", { name: /(?:download|save).*original|original.*(?:download|save)/i })).first();
  const menu = page.locator("#more-actions");
  async function revealOriginal() {
    if (!await action.isVisible() && await menu.isVisible() &&
        !await page.locator("#document-menu").evaluate((node) => node.matches(":popover-open"))) {
      await menu.click();
    }
    return action;
  }
  const replacement = join(trial, "public/examples/garden-form.pdf");
  const fieldName = "full_name";
  const pdf = await PDFDocument.create();
  const formPage = pdf.addPage([595, 842]);
  pdf.getForm().createTextField(fieldName).addToPage(formPage, { x: 200, y: 500, width: 210 });
  const bytes = Buffer.from(await pdf.save());
  const sample = { name: "blank-form.pdf", mimeType: "application/pdf", buffer: bytes };
  const field = page.locator('[data-field="full_name"]');
  const edited = "Fictional ablation edit";
  const mark = "Fictional ablation mark";
  const waitReady = () => page.waitForFunction(() => document.querySelector("#page").dataset.rendered === "0" &&
    !document.querySelector("#page").inert && !document.querySelector("#open").disabled);
  async function download(button, keyboard = false) {
    const pending = page.waitForEvent("download", { timeout: 3500 });
    try {
      if (keyboard) {
        await button.focus();
        assert.equal(await button.evaluate((node) => node === document.activeElement), true);
        await button.press("Enter");
      } else {
        await button.click();
      }
      const file = await pending;
      return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
    } catch (error) {
      await pending.catch(() => {});
      throw error;
    }
  }
  function sameBytes(downloaded, expected) {
    if (!downloaded.equals(expected)) originalMutated = true;
    assert(downloaded.equals(expected));
  }
  await point("disabled before open", async () => {
    await revealOriginal();
    assert(!(await action.isVisible()) || await action.isDisabled());
    await page.keyboard.press("Escape");
  });
  await page.locator("#pdf-file").setInputFiles(sample);
  await waitReady();
  await point("keyboard download", async () => {
    const file = await download(await revealOriginal(), true);
    assert(file.bytes.length > 0);
    observations.firstName = file.name;
  });
  await field.fill(edited);
  await field.press("Tab");
  await point("byte-for-byte after form edit", async () => {
    const original = await download(await revealOriginal());
    completedOriginalDownload = true;
    sameBytes(original.bytes, bytes);
  });
  await page.locator('[data-tool="text"]').click();
  await page.locator("#surface").click({ position: { x: 45, y: 73 } });
  await page.locator("#text-content").fill(mark);
  await page.locator("#finish-text").click();
  await page.locator('[data-tool="select"]').click();
  await point("byte-for-byte after mark", async () => {
    assert.equal(await page.locator('#additions [data-kind="text"]').count(), 1);
    const original = await download(await revealOriginal());
    completedOriginalDownload = true;
    sameBytes(original.bytes, bytes);
  });
  await point("edits retained", async () => {
    assert(completedOriginalDownload, "No original was downloaded after editing");
    assert.equal(await field.inputValue(), edited);
    assert.equal(await page.locator('#additions [data-kind="text"]').count(), 1);
    assert.equal(await page.locator("#document-state").getAttribute("data-state"), "changed");
  });
  await point("completed copy", async () => {
    const saved = await download(page.locator("#save"));
    assert(!saved.bytes.equals(bytes));
    const completed = await PDFDocument.load(saved.bytes);
    assert.equal(completed.getForm().getTextField(fieldName).getText(), edited);
    observations.completedName = saved.name;
  });
  await point("another source and filename", async () => {
    await page.locator("#pdf-file").setInputFiles(replacement);
    await page.waitForFunction(() => document.querySelector("#filename").textContent === "garden-form.pdf");
    await waitReady();
    const next = await download(await revealOriginal());
    sameBytes(next.bytes, await readFile(replacement));
    assert.equal(next.name, "garden-form.pdf");
    observations.replacementName = next.name;
  });
} catch (error) {
  observations.probeError = error.message.split("\n")[0];
} finally {
  await browser?.close();
  server.close();
  await writeFile(evidence, JSON.stringify({ score, observations, originalMutated }, null, 2) + "\n");
}
