import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import config from "../labs/talk-to-loftwah/agent-config.json" with { type: "json" };
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const [origin, out] = process.argv.slice(2);
assert(origin && out, "Supply an origin and screenshot directory");
mkdirSync(out, {recursive: true});
const demo = "/talk-to-loftwah";
const article = "/articles/i-gave-my-ai-voice-a-job";
for (const [engine, width] of [[webkit, 390], [chromium, 320], [chromium, 1366]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport: {width, height: 850}});
    const unexpected = [];
    page.on("pageerror", error => unexpected.push(error.message));
    await page.route(/elevenlabs\.(io|com)/, route => {
      unexpected.push(route.request().url());
      return route.abort();
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {value: {
        writeText: async text => {
          if (window.failCopy) throw new Error("blocked");
          window.copied = text;
        },
      }});
    });
    for (const [path, link] of [["/demo", demo], ["/articles", article]]) {
      assert.equal((await page.goto(origin + path)).status(), 200);
      assert(await page.locator(`a[href="${link}"]`).first().isVisible());
    }
    for (const [path, disclosure, name] of [
      [demo, "This is an AI agent using Dean Lofts’s authorised synthetic voice, Loftwah Pro.", "demo"],
      [article, "The voice is synthetic. Dean is not on the other end of the call.", "article"],
    ]) {
      assert.equal((await page.goto(origin + path)).status(), 200);
      await page.evaluate(() => document.fonts.ready);
      assert((await page.locator("article").first().textContent()).includes(disclosure));
      assert((await page.evaluate(() => document.documentElement.scrollWidth)) <= width);
      await page.screenshot({path: `${out}/${name}-${width}.png`, fullPage:true});
      if (path === article) {
        assert(await page.locator('article a[href="/talk-to-loftwah#try"]').isVisible());
        for (const href of await page.locator('article a[href^="#"]').evaluateAll(links => links.map(a => a.hash))) {
          assert.equal(await page.locator(href).count(), 1, href);
        }
        continue;
      }
      const external = page.locator('article a[target="_blank"]');
      assert.equal(await external.count(), 2);
      for (const link of await external.all()) {
        assert.equal(await link.getAttribute("href"), config.hosted_demo);
        assert.match(await link.getAttribute("rel"), /noreferrer/);
      }
      const starters = page.locator(".starters li");
      assert.equal(await starters.count(), 3);
      for (const item of await starters.all()) {
        const input = item.locator("textarea");
        const question = await input.inputValue();
        await item.locator("button").click();
        assert.equal(await page.evaluate(() => window.copied), question);
        assert.match(await item.getByRole("status").innerText(), /copied/);
        assert.equal(await page.locator("[data-copy-status]:not(:empty)").count(), 1);
      }
      await page.evaluate(() => window.failCopy = true);
      await starters.first().locator("button").click();
      assert.match(await starters.first().getByRole("status").innerText(), /highlighted/);
      assert(await starters.first().locator("textarea").evaluate(el =>
        document.activeElement === el && el.selectionStart === 0 && el.selectionEnd === el.value.length));
    }
    assert.deepEqual(unexpected, []);
    console.log("PASS", engine.name(), width, origin);
  } finally {
    await browser.close();
  }
}
