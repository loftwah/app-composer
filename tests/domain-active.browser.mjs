// Opt-in verification of an active custom domain. Keep the input outside Git.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inspectDomainReport } from "../lib/get-ready/domain-report.mjs";

const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const origin = "https://composer.loftwah.com";
const input = JSON.parse(await readFile(process.argv[2], "utf8"));
const inspection = inspectDomainReport(input);
assert(inspection.dnsReady, "Supply a fresh active Get Ready domain report");
const report = inspection.report;
for (const [engine, width] of [
  [chromium, 1440],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      isMobile: width < 500,
      hasTouch: width < 500,
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(7000);
    await page.goto(origin + "/ready#domain-check");
    assert.equal(new URL(page.url()).origin, origin);
    const file = page.locator("[data-domain-file]");
    await file.waitFor();
    await page.waitForFunction(
      () => !document.querySelector("[data-domain-file]").disabled,
    );
    // The viewer must work without sending the report to a server.
    await page.context().setOffline(true);
    const open = (report) =>
      file.setInputFiles({
        name: "domain.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(report)),
      });
    // Exercise recovery without changing the real domain or any permissions.
    const mismatch = {
      ...report,
      nameservers: { ...report.nameservers, observed: ["wrong.example.test"] },
    };
    const denied = {
      ...report,
      zone: { state: "unavailable", issue: "permission" },
      nameservers: { ...report.nameservers, assigned: [] },
    };
    for (const [fixture, advice] of [
      [denied, /zone-read access/],
      [mismatch, /informed approval/],
    ]) {
      assert(!inspectDomainReport(fixture).dnsReady);
      await open(fixture);
      await page.locator("[data-domain-next]").getByText(advice).waitFor();
      await page.locator("[data-domain-clear]").click();
      await open(report);
      await page.locator("[data-domain-result]").waitFor();
      assert.equal(
        await page.locator("[data-domain-name]").innerText(),
        report.domain,
      );
      assert.equal(
        await page.locator("[data-domain-zone]").innerText(),
        "Active",
      );
      assert.equal(
        await page.locator("[data-domain-ns-state]").innerText(),
        "Assigned and observed match",
      );
      for (const field of ["assigned", "observed"]) {
        const values = await page
          .locator("[data-domain-" + field + "] li")
          .allTextContents();
        assert.deepEqual(values.sort(), [...report.nameservers[field]].sort());
      }
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await page.locator("[data-domain-clear]").click();
      assert(await page.locator("[data-domain-result]").isHidden());
      assert.equal(await file.inputValue(), "");
    }
    console.log(
      engine.name(),
      width,
      "active zone, delegation, clear and reopen offline passed",
    );
  } finally {
    await browser.close();
  }
}
