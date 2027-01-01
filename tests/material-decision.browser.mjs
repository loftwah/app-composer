// Only a disposable, already signed-in fixture from prepare-fixture.mjs.
// No public origin, remote credentials or model calls.
import { readFileSync, realpathSync } from "node:fs";
import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
assert.equal(process.argv[3], "--fictional-write");
const root = realpathSync(process.argv[2]);
assert.match(root, /^\/(private\/)?tmp\/opencode\/[^/]+$/);
const { origin, warning } = JSON.parse(
  readFileSync(root + "/fixture.json", "utf8"),
);
assert.match(origin, /^http:\/\/localhost:\d+$/);
assert.match(warning, /^FICTIONAL LOCAL FIXTURE/);
const id = "maestro-brand-logo";
const endpoint = "/_emdash/api/plugins/composer-decisions/";
const { chromium } = await loadPlaywright();
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await b.newPage({
    viewport: { width: 390, height: 950 },
    reducedMotion: "reduce",
    storageState: root + "/state.json",
    serviceWorkers: "block",
  });
  await page.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
  );
  const enter = async () => {
    await page.goto(
      origin + "/_emdash/admin/plugins/composer-decisions/review?id=" + id,
      { waitUntil: "networkidle" },
    );
    const welcome = page.getByRole("button", {
      name: "Get Started",
      exact: true,
    });
    if (await welcome.isVisible()) await welcome.click();
    await choice("Accent").waitFor();
  };
  const choice = (name) => page.getByRole("checkbox", { name, exact: true });
  const read = () =>
    page.evaluate(
      async ({ id, endpoint }) => {
        const response = await fetch(endpoint + "read", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-EmDash-Request": "1",
          },
          body: JSON.stringify({ id }),
        });
        if (!response.ok) throw Error("Could not read fixture");
        return (await response.json()).data;
      },
      { id, endpoint },
    );
  await enter();
  const previous = (await read()).response;
  if (previous)
    assert.match(previous.note, /^Fictional local comparison (Accent|Baton)$/);
  const original = await choice("Accent").isChecked();
  await choice("Accent").click();
  await page.getByRole("button", { name: "Undo changes" }).press("Enter");
  await page.waitForFunction(() =>
    document.activeElement?.matches(".decision-choice input"),
  );
  const restored = page.locator(".decision-choice input:focus");
  if (previous?.selected.length) assert(await restored.isChecked());
  else assert.equal(await restored.getAttribute("aria-label"), "Accent");
  const bounds = await restored.boundingBox();
  assert(bounds && bounds.y > 55 && bounds.y + bounds.height < 880);
  await page.screenshot({ path: root + "/undo.png" });
  assert.equal(await choice("Accent").isChecked(), original);
  let revision = previous?.revision ?? 0;
  for (const [pick, other] of original
    ? [
        ["Baton", "Accent"],
        ["Accent", "Baton"],
      ]
    : [
        ["Accent", "Baton"],
        ["Baton", "Accent"],
      ]) {
    if (await choice(other).isChecked()) await choice(other).click();
    await choice(pick).check();
    if (!(await page.locator("#decision-note").isVisible()))
      await page.locator(".decision-note summary").click();
    const note = "Fictional local comparison " + pick;
    await page.locator("#decision-note").fill(note);
    const sent = page.waitForResponse(
      (r) => r.url() === origin + endpoint + "record",
    );
    await page.getByRole("button", { name: "Save & finish" }).click();
    assert((await sent).ok());
    await enter();
    await page.reload({ waitUntil: "networkidle" });
    await choice(pick).waitFor();
    assert(await choice(pick).isChecked());
    assert(!(await choice(other).isChecked()));
    assert.equal(await page.locator("#decision-note").inputValue(), note);
    const { response, earlier } = await read();
    assert.equal(response.revision, ++revision);
    assert.deepEqual(response.selected, ["logo-" + pick.toLowerCase()]);
    assert.equal(response.note, note);
    if (revision > 1) {
      assert.equal(earlier[0].revision, revision - 1);
      assert.deepEqual(earlier[0].selected, ["logo-" + other.toLowerCase()]);
    }
    console.log({ id, revision, pick, fixture: "local" });
  }
} finally {
  await b.close();
}
