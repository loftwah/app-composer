import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  writeNineDraftFile,
  readNineDraftFile,
} from "../src/lib/share-experience-draft.ts";
const [root, origin, shots] = process.argv.slice(2);
assert.match(origin, /^http:\/\/localhost:\d{4,5}$/);
assert.match(
  readFileSync(root + "/OWNED.md", "utf8"),
  /^Owned by docs\/evidence\/admin-journey-/,
);
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const b = await chromium.launch();
try {
  const view = { width: 390, height: 844 };
  const p = await b.newPage({
    storageState: root + "/state.json",
    viewport: view,
  });
  const reader = await b.newPage({ viewport: view });
  for (const page of [p, reader]) {
    page.setDefaultTimeout(8000);
    await page.route("**/*", (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    page.on("pageerror", (error) =>
      console.log(error.message.substring(0, 100)),
    );
  }
  const posts = [];
  p.on("request", (r) => {
    if (r.url().endsWith("/topNineWrite")) posts.push(r.postDataJSON());
  });
  p.on("response", async (r) => {
    if (r.url().includes("topNine") && !r.ok())
      console.log("Owner request", r.status());
  });
  await p.goto(origin + "/_emdash/admin/plugins/composer-stacks/top-nine");
  const panel = p.locator(".nine-publishing");
  const button = (name) => panel.getByRole("button", { name, exact: true });
  await panel
    .locator("select option[value=top-nine-fixture]")
    .waitFor({ state: "attached" });
  if (await p.getByRole("button", { name: "Get Started", exact: true }).count())
    await p.getByRole("button", { name: "Get Started", exact: true }).click();
  assert.match(await panel.innerText(), /Fictional board studio/);
  await panel.locator("select").selectOption("top-nine-fixture");
  const file = panel.locator("input[type=file]");
  await file.waitFor();
  if (
    process.env.RESET_FICTIONAL_SLOT === "yes" &&
    ["Midnight & Noon", "Edition two"].includes(
      await panel.locator("h2").innerText(),
    )
  ) {
    await button("Delete…").click();
    await perform("Delete editions");
    posts.length = 0;
  }
  assert.match(
    await panel.innerText(),
    / · (empty|deleted)\b/,
    "Use a new fictional slot",
  );
  async function upload(title) {
    const text = writeNineDraftFile({
      title,
      items: Array.from({ length: 9 }, (_, i) => "Fictional track " + (i + 1)),
      skin: 1,
      ranked: true,
      byline: "@never_upload",
      profile: "https://example.org/never_upload",
      pages: ["https://example.org/alpha"],
    });
    assert.ok(text);
    await file.setInputFiles({
      name: "board.json",
      mimeType: "application/json",
      buffer: Buffer.from(text),
    });
    await panel.locator("fieldset").waitFor();
    assert.ok(await button("Publish board").isDisabled());
  }
  async function perform(name) {
    await panel.locator("fieldset input[type=checkbox]").last().check();
    await button(name).click();
    await panel
      .locator("fieldset:not(:disabled),[role=alert]")
      .first()
      .waitFor({ state: "hidden", timeout: 1000 })
      .catch(() => {});
    await p.waitForFunction(
      () =>
        !document.querySelector(".nine-publishing fieldset") ||
        document.querySelector(".nine-publishing [role=alert]"),
    );
    assert.equal(
      await panel.locator("[role=alert]").count(),
      0,
      await panel.innerText(),
    );
  }
  const current = async () =>
    origin +
    (await panel
      .getByText("Open reader", { exact: true })
      .getAttribute("href"));
  const shot = async (page, name) => {
    if (shots)
      await page.screenshot({ path: shots + "/nine-public-" + name + ".png" });
  };
  const revoked = async (url) => {
    for (const suffix of ["", ".png", "?utm_source=fiction"])
      for (const method of ["GET", "HEAD"]) {
        const r = await reader.request.fetch(url + suffix, { method });
        assert.equal(r.status(), 404);
        assert.match(r.headers()["cache-control"], /no-store/);
      }
  };
  await upload("Midnight & Noon");
  await panel.locator("fieldset input").first().check();
  assert.equal(posts.length, 0);
  await panel.locator("fieldset").scrollIntoViewIfNeeded();
  await shot(p, "review");
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await perform("Publish board");
  assert.equal(posts.length, 1);
  assert.doesNotMatch(JSON.stringify(posts), /never_upload|profile|byline/);
  const a = await current();
  const writeURL = origin + "/_emdash/api/plugins/composer-stacks/topNineWrite";
  const submit = (page, data) =>
    page.request.post(writeURL, {
      data,
      maxRedirects: 0,
      headers: { Origin: origin, "X-EmDash-Request": "1" },
    });
  assert.equal((await submit(p, posts[0])).status(), 200);
  assert.equal(
    (await submit(p, { ...posts[0], confirm: false })).status(),
    400,
  );
  assert.ok(
    [302, 401, 403, 404].includes((await submit(reader, posts[0])).status()),
  );
  await reader.goto(origin + "/top-nine");
  await reader.locator("[data-exhibition-title]").fill("Keep on this device");
  await reader.locator("[data-object='0']").fill("A private draft");
  await reader.locator("[data-draft-save]").click();
  await reader.waitForFunction(
    () =>
      document.querySelector("[data-draft-open]").hidden &&
      document
        .querySelector("[data-draft-revision-status]")
        .textContent.includes("Keep on this device"),
  );
  const r = await reader.goto(a + "?fbclid=fiction");
  assert.equal(r.status(), 200);
  assert.equal(r.headers()["referrer-policy"], "no-referrer");
  assert.match(r.headers()["content-security-policy"], /script-src 'none'/);
  assert.equal(await reader.locator("script").count(), 0);
  assert.equal(await reader.locator("li").count(), 9);
  assert.equal(await reader.locator("h1").innerText(), "Midnight & Noon");
  assert.equal(
    await reader.locator("a[href='https://example.org/alpha']").count(),
    1,
  );
  assert.equal(
    await reader.locator('meta[property="og:image"]').getAttribute("content"),
    a + ".png",
  );
  assert.ok(
    await reader.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await shot(reader, "reader");
  const image = await reader.request.get(a + ".png");
  assert.equal(image.status(), 200);
  const bytes = await image.body();
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 630);
  const download = p.waitForEvent("download");
  await button("Download current edition").click();
  const edition = readFileSync(await (await download).path(), "utf8");
  assert.doesNotMatch(edition, /never_upload/);
  assert.equal(readNineDraftFile(edition).draft.title, "Midnight & Noon");
  await reader.getByText("Make mine", { exact: true }).click();
  await reader.locator("[data-nine-preview]").waitFor();
  assert.equal(new URL(reader.url()).search, "?fresh=1&style=1&rank=1");
  await reader.waitForFunction(
    () => !document.querySelector("[data-draft-open]").hidden,
  );
  assert.deepEqual(
    await reader
      .locator("[data-object]")
      .evaluateAll((els) => els.map((e) => e.value)),
    Array(9).fill(""),
  );
  assert.equal(await reader.locator("[data-nine-ranked]").isChecked(), true);
  assert.equal(await reader.locator("[data-skin-select]").inputValue(), "1");
  await reader.locator("[data-object='0']").fill("Try a new candidate");
  reader.once("dialog", (dialog) => dialog.dismiss());
  await reader.locator("[data-draft-save]").click();
  await reader.waitForFunction(() =>
    document
      .querySelector("[data-draft-status]")
      .textContent.toLowerCase()
      .includes("unchanged"),
  );
  reader.once("dialog", (dialog) => dialog.accept());
  await reader.locator("[data-draft-open]").evaluate((el) => el.click());
  await reader.waitForFunction(
    () =>
      document.querySelector("[data-exhibition-title]").value ===
      "Keep on this device",
  );
  await upload("Edition two");
  await perform("Publish board");
  const second = await current();
  assert.equal((await submit(p, posts[0])).status(), 409);
  assert.notEqual(second, a);
  await revoked(a);
  await button("Review previous edition").click();
  await perform("Publish board");
  const third = await current();
  assert.notEqual(third, a);
  await revoked(second);
  assert.equal(await panel.locator("h2").innerText(), "Midnight & Noon");
  await button("Unlist…").click();
  await perform("Unlist board");
  await revoked(third);
  await button("Review current edition").click();
  await perform("Publish board");
  const fourth = await current();
  assert.notEqual(fourth, third);
  assert.equal((await reader.request.get(fourth)).status(), 200);
  await button("Delete…").click();
  await perform("Delete editions");
  await revoked(fourth);
  assert.equal(
    await panel.getByText(/Download (current|previous) edition/).count(),
    0,
  );
  console.log(
    "Fictional owner published, exported, replaced, restored, unlisted, republished and deleted. HTML and PNG revoked on GET and HEAD.",
  );
} finally {
  await b.close();
}
