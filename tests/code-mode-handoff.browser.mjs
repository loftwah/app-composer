import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const { chromium, webkit } = await loadPlaywright();
const origin = process.argv[2] ?? "http://localhost:4925";
const route = origin + "/benchmarks/tool-call-race/handoff";
for (const [engine, width] of [
  [webkit, 390],
  [chromium, 320],
  [chromium, 1366],
]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({
      viewport: { width, height: 910 },
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(9000);
    const errors = [],
      writes = [];
    await p.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/")
        ? r.continue()
        : r.abort(),
    );
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(route, { waitUntil: "domcontentloaded" });
    const lab = p.locator("[data-handoff]");
    const button = (name) => lab.getByRole("button", { name });
    await button("Replay approval").waitFor();
    p.on("request", (r) => {
      if (r.method() !== "GET") writes.push(r.method());
    });
    await button("Replay approval").press("Enter");
    await lab.getByText(/Handoffs · Unknown/).waitFor();
    await button("Try a different digest").click();
    await lab.getByText(/The digest changed/).waitFor();
    await button("Retry the same request").press("Enter");
    await lab.getByText(/Handoffs · 1/).waitFor();
    if (process.argv[3])
      await p.screenshot({
        path: process.argv[3] + "/codemode-" + width + ".png",
      });
    await button("Start again").click();
    await lab.getByText(/Handoffs · 0/).waitFor();
    for (const row of await p.locator(".route summary").all())
      await row.press("Enter");
    assert.equal(await p.locator(".route[open] h4").count(), 6);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const res = await p.request.get(route + ".json");
    const { handoff, editing } = await res.json();
    assert.equal(handoff.runs.length, 6);
    assert.equal(editing.trials[0].steps.length, 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    console.log(
      engine.name(),
      width,
      "lost reply, mismatch, retry, reset, 6 runs and JSON passed",
    );
  } finally {
    await browser.close();
  }
}
