import assert from "node:assert/strict";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const home = new URL("/ready?agent=codex", process.argv[2]).href;
function report(offset = 0, signIn = false) {
  const time = Date.now() - offset;
  const now = new Date(time).toISOString();
  return {
    schema: "app-composer.readiness-report",
    version: 2,
    workingTree: "clean",
    recipe: "codex-github-cloudflare-hello-v2",
    exportedAt: now,
    state: signIn ? "action_required" : "verified",
    expiresAt: signIn ? null : new Date(time + 3600000).toISOString(),
    operations: [],
    checks: ["agent", "github", "cloudflare", "https"].map((id) =>
      signIn && id === "github"
        ? {
            id,
            state: "action_required",
            verifiedAt: null,
            recovery: "human-authentication",
            tools: [],
          }
        : { id, state: "verified", verifiedAt: now, recovery: null, tools: [] },
    ),
  };
}
for (const [engine, width] of [
  [chromium, 1440],
  [webkit, 390],
  [chromium, 320],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch: width < 500,
      isMobile: width < 500,
    });
    page.setDefaultTimeout(7500);
    await page.goto(home);
    const summary = page.locator("[data-ready-return]");
    const guide = page.locator(".agent-entry [data-ready-setup-guide]").first();
    const loaded = async () =>
      page.waitForFunction(
        () => !document.querySelector("[data-progress-file]").disabled,
      );
    const shot = async (suffix) => {
      await page.evaluate(() => scrollTo(0, 0));
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      if (process.env.REVIEW)
        await page.screenshot({
          path: process.env.REVIEW + width + suffix + ".png",
        });
    };
    await loaded();
    assert.ok(!(await summary.isVisible()));
    await shot("start");
    await page.locator("[name=destination][value=existing-domain]").check();
    await page.locator("[name=setup-hostname]").fill("hello.example.test");
    await page.locator("[data-save-setup]").click();
    await page.reload();
    await loaded();
    assert.match(
      await page.locator("[data-setup-choice-message]").innerText(),
      /Saved address choice/,
    );
    await page.locator("[name=setup-hostname]").fill("another.example.test");
    assert.match(
      await page.locator("[data-setup-choice-message]").innerText(),
      /Unsaved/,
    );
    const open = async (data) =>
      page
        .locator("[data-progress-file]")
        .setInputFiles({
          name: "report.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(data)),
        });
    await open(report(0, true));
    await summary.filter({ hasText: "GitHub sign-in" }).waitFor();
    assert.equal(await guide.getAttribute("target"), "_blank");
    const [help] = await Promise.all([
      page.waitForEvent("popup"),
      guide.click(),
    ]);
    await help.waitForLoadState();
    assert.equal(new URL(help.url()).searchParams.get("view"), "reference");
    assert.ok(!help.url().includes("example.test"));
    await help.close();
    await page.locator("details:has([data-ready-browser-task-link]) > summary").click();
    await page.locator("[data-ready-browser-task-link]").click();
    assert.equal(
      await page.locator("[data-browser-check-link] a").getAttribute("target"),
      "_blank",
    );
    await page.locator("[data-ready-return-action]").click();
    await page.locator("[data-ready-recheck-task]").click();
    assert.equal(
      await page.locator("[data-ready-task]").inputValue(),
      "resume",
    );
    await page.locator("[data-assistance-select]").selectOption("advanced");
    assert.equal(
      await page.locator("[data-ready-task]").inputValue(),
      "resume",
    );
    assert.equal(
      await page.locator("[name=setup-hostname]").inputValue(),
      "another.example.test",
    );
    assert.equal(
      await page.locator("[data-ready-agent]").inputValue(),
      "codex",
    );
    await page.locator("[data-remember-progress]").check();
    await page.goto(home);
    await loaded();
    await summary.filter({ hasText: "3 of 4" }).waitFor();
    await shot("resume");
    await open(report(7200000));
    await summary.filter({ hasText: "0 of 4" }).waitFor();
    assert.match(await summary.innerText(), /Recheck/);
    await open({ bad: "private detail" });
    await page
      .locator("[data-progress-message]")
      .filter({ hasText: "previous report" })
      .waitFor();
    assert.match(await summary.innerText(), /0 of 4/);
    await open(report());
    await summary.filter({ hasText: "4 of 4" }).waitFor();
    assert.match(await summary.innerText(), /Ready in this report/);
    await page.locator("[data-clear-progress]").click();
    assert.ok(!(await summary.isVisible()));
    assert.equal(await guide.getAttribute("target"), "_self");
    assert.equal(
      await page.locator("[data-ready-heading]").innerText(),
      "Set up your first app",
    );
    console.log(
      width,
      "saved address, report only, sign-in help, resume, depth, stale and current reports, clear passed",
    );
  } finally {
    await browser.close();
  }
}
