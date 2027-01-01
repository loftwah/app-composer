// Public read-only replay. Build the sibling Launch Kit first to use its ZIP verifier.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import { checkRelease } from "../scripts/check-project-release.mjs";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function download(control) {
  const [file] = await Promise.all([
    control.page().waitForEvent("download"),
    control.click(),
  ]);
  return readFile(await file.path());
}
const zip = (buffer) => ({
  name: "demo.zip",
  mimeType: "application/zip",
  buffer,
});
async function kit(open) {
  const root = resolve(
    process.env.LAUNCH_KIT_ROOT || "../app-composer-launch-kit",
    "dist/modules",
  );
  const { reviewPackage } = await import(root + "/package.js");
  const { unzip } = await import(root + "/archive.js");
  const page = await open("/profile");
  const title = "Harbour lights";
  await page.getByLabel("Name", { exact: true }).fill(title);
  const png = await download(button(page, "Download this card"));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  const card = await download(button(page, "Save card ZIP"));
  assert([...unzip(card).values()].some((bytes) => png.equals(bytes)));
  const fresh = await open("/profile");
  await fresh.setInputFiles("#recipe", zip(card));
  await fresh.waitForFunction(
    (name) => document.querySelector("input[name=name]").value === name,
    title,
  );
  const hashes = { card: digest(png) };
  for (const mode of ["icons", "full"]) {
    const path = mode === "icons" ? "/?operation=icons" : "/";
    const editor = await open(path);
    await editor.waitForSelector("#export:enabled");
    await button(editor, "Use the Field Notes landscape").click();
    await editor
      .locator("#source-info")
      .filter({ hasText: "1600 × 700" })
      .waitFor();
    await editor.selectOption("[name=fit]", "contain");
    const bytes = await download(editor.locator("#export"));
    const pack = await reviewPackage(bytes);
    assert.equal(pack.settings.fit, "contain");
    assert.equal(pack.settings.title, "Field Notes");
    assert.equal(
      pack.sourceSha256,
      digest(
        await readFile(
          resolve(root, "../../public/examples/field-landscape.png"),
        ),
      ),
    );
    assert.equal(pack.imageHashes.size, mode === "icons" ? 8 : 9);
    hashes[mode] = digest(bytes);
    const viewer = await open(path);
    await viewer.waitForSelector("#export:enabled");
    await viewer.click(".reopen summary");
    await viewer.setInputFiles("#config", zip(bytes.subarray(0, 512)));
    await viewer.waitForSelector("#config-status.error");
    assert(await viewer.isEnabled("#export"));
    await viewer.setInputFiles("#config", zip(bytes));
    await viewer.waitForSelector("#saved-kit[open]");
    assert.equal(
      await viewer.locator("#saved-output option").count(),
      pack.imageHashes.size,
    );
    const remaining = new Map(pack.imageHashes);
    for (let index = 0; index < pack.imageHashes.size; index++) {
      await viewer.selectOption("#saved-output", { index });
      const img = viewer.locator("#saved-image img");
      await img.evaluate((node) => node.decode());
      const name = (await img.getAttribute("alt")).replace(/^Saved /, "");
      assert.equal(
        digest(await download(viewer.locator("#saved-download"))),
        remaining.get(name),
        name,
      );
      remaining.delete(name);
    }
    assert.equal(remaining.size, 0);
  }
  return hashes;
}

async function scene(open) {
  const page = await open();
  await page.waitForFunction(() =>
    window.ldraw
      ?.readScene()
      .scene.elements.some((e) => e.text === "Creator journey"),
  );
  const hit = await page.evaluate(() => {
    const shape = window.ldraw
      .readScene()
      .scene.elements.find((e) => e.type === "rectangle" && !e.isDeleted);
    const { scrollX, scrollY, zoom } = window.ldraw.readViewport();
    const box = document.querySelector(".canvas").getBoundingClientRect();
    return {
      id: shape.id,
      start: shape.x,
      x: box.x + (shape.x + shape.width / 2 + scrollX) * zoom,
      y: box.y + (shape.y + shape.height / 2 + scrollY) * zoom,
    };
  });
  const position = (tab, x) =>
    tab.waitForFunction(
      ({ id, x }) =>
        window.ldraw
          .readScene()
          .scene.elements.some((e) => e.id === id && e.x === x && !e.isDeleted),
      { id: hit.id, x },
    );
  await page.mouse.click(hit.x, hit.y);
  await page.mouse.down();
  await page.mouse.move(hit.x + 24, hit.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(
    ({ id, start }) =>
      window.ldraw
        .readScene()
        .scene.elements.some((e) => e.id === id && e.x > start),
    hit,
  );
  const moved = await page.evaluate(
    (id) => window.ldraw.readScene().scene.elements.find((e) => e.id === id)?.x,
    hit.id,
  );

  const mod = (await page.evaluate(() => navigator.platform.includes("Mac")))
    ? "Meta"
    : "Control";
  await page.keyboard.press(mod + "+z");
  await position(page, hit.start);
  await page.keyboard.press(mod + "+Shift+z");
  await position(page, moved);
  const file = await download(button(page, "Save editable"));
  // Excalidraw can rebase an arrow on import. Compare every world-space vertex.
  const geometry = (elements) =>
    elements
      .filter((e) => !e.isDeleted)
      .map(({ id, type, x, y, width, height, angle, text, points }) =>
        points && angle === 0
          ? {
              id,
              type,
              angle,
              points: points.map(([dx, dy]) => [x + dx, y + dy]),
            }
          : { id, type, x, y, width, height, angle, text, points },
      );
  const saved = geometry(JSON.parse(file).elements);
  assert(saved.some((e) => e.id === hit.id && e.x === moved));
  const render = async (tab) => {
    await button(tab, "Export SVG").click();
    const svg = await download(button(tab, "Download SVG"));
    assert.match(svg.toString(), /Creator journey/);
    await button(tab, "Close export preview").click();
    return svg;
  };
  const image = await render(page);
  const fresh = await open();
  await fresh.waitForFunction(() => window.ldraw);
  fresh.on("dialog", (d) => d.accept());
  const upload = (buffer) =>
    fresh.locator("input[type=file]").setInputFiles({
      name: "draft.excalidraw",
      mimeType: "application/json",
      buffer,
    });
  await upload(file);
  await position(fresh, moved);
  await upload(Buffer.from("{"));
  await fresh.getByRole("alert").waitFor();
  assert.deepEqual(
    geometry(
      JSON.parse(await download(button(fresh, "Save editable"))).elements,
    ),
    saved,
  );
  await render(fresh);
  return {
    elements: saved.length,
    hit: [hit.x, hit.y],
    scene: digest(file),
    svg: digest(image),
  };
}

async function hello(open, id, revision) {
  const page = await open();
  const launcher = page.getByRole("button", { name: /^Apps/ });
  await launcher.press("Enter");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert(await launcher.evaluate((node) => document.activeElement === node));
  const expected = page.getByLabel("Expected commit", { exact: false });
  await expected.fill("bad");
  await button(page, "Check this build").click();
  assert.equal(await expected.getAttribute("aria-invalid"), "true");
  await expected.fill(revision);
  await button(page, "Check this build").click();
  await page.getByText(/full commit matches the one you supplied/).waitFor();
  const greeting = await page.locator("h1").innerText();
  const [proof] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === new URL("/build.json", page.url()).href &&
        response.request().isNavigationRequest(),
    ),
    page
      .getByRole("link", { name: "Read this deployment’s build" })
      .press("Enter"),
  ]);
  const record = await proof.json();
  assert.equal(record.app, id);
  assert.equal(record.title, greeting);
  assert.equal(record.commit, revision);
  const editor = await open();
  await editor.getByRole("link", { name: "Edit First signal in Init" }).click();
  await editor.waitForURL(
    "https://composer.loftwah.com/init?start=first-signal#starting-point",
  );
  await editor.locator("#starting-point").waitFor();
  return { proof: proof.url(), handoff: editor.url() };
}

async function search(open, id) {
  const page = await open();
  const guest = id === "guestbook";
  const query = page.getByRole("searchbox", {
    name: guest ? "Find in this collection" : "Search links",
    exact: true,
  });
  const target = guest
    ? page.getByRole("link", { name: /lighthouse.*fictional/i })
    : button(page, "Copy link to LoftwahFM").first();
  await target.waitFor();
  await query.fill("nonexistent-test-fixture-867534");
  await target.waitFor({ state: "hidden" });
  await query.fill(guest ? "lighthouse" : "LoftwahFM");
  await target.waitFor();
  await query.fill("");
  await target.waitFor();
  return { recovered: true };
}

const journeys = {
  "carry-forward": async (...args) =>
    (await import("./carry-review.mjs")).carry(...args),
  "launch-kit": kit,
  ldraw: scene,
  hello,
  guestbook: search,
  showcase: search,
};
const selected = process.argv.slice(2);
for (const id of selected)
  assert(Object.hasOwn(journeys, id), "Unknown journey: " + id);
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const [id, run] of Object.entries(journeys)) {
    if (selected.length ? !selected.includes(id) : id === "carry-forward")
      continue;
    const report = await checkRelease(id);
    assert(
      ["same-revision", "separate-revisions", "observed"].includes(
        report.status,
      ),
    );
    for (const target of [report.release, report.mounted].filter(Boolean)) {
      const base = new URL(".", target.url);
      const contexts = [];
      async function open(path = "") {
        const context = await browser.newContext({
          serviceWorkers: id === "carry-forward" ? "block" : "allow",
          viewport: { width: 1440, height: 900 },
          reducedMotion: "reduce",
        });
        contexts.push(context);
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        const response = await page.goto(new URL(path, base).href, {
          waitUntil: "domcontentloaded",
          timeout: 45000,
        });
        assert(response.ok());
        assert(page.url().startsWith(base.href));
        return page;
      }
      try {
        const result = await run(open, id, target.revision);
        const after = await checkRelease(id);
        assert.equal(after.status, report.status);
        if (target === report.mounted)
          assert.equal(after.composer.revision, report.composer.revision);
        assert.equal(
          (target === report.release ? after.release : after.mounted).revision,
          target.revision,
        );
        console.log(
          JSON.stringify({
            id,
            base,
            revision: target.revision,
            composer:
              target === report.mounted ? report.composer.revision : undefined,
            browser: browser.version(),
            result,
          }),
        );
      } finally {
        await Promise.all(contexts.map((context) => context.close()));
      }
    }
  }
} finally {
  await browser.close();
}
