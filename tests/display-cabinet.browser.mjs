import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
import config from "../config/display-cabinet.json" with { type: "json" };
const origin = new URL(process.argv[2] ?? "http://localhost:4976").origin;
const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [
  [chromium, 1363],
  [webkit, 390],
]) {
  const b = await engine.launch();
  try {
    for (const theme of ["light", "dark"]) {
      const p = await b.newPage({
        viewport: { width, height: 936 },
        reducedMotion: "reduce",
        colorScheme: theme,
        serviceWorkers: "block",
      });
      p.setDefaultTimeout(12000);
      await p.route("**/*", (r) =>
        r.request().method() === "GET" &&
        r
          .request()
          .url()
          .startsWith(origin + "/")
          ? r.continue()
          : r.abort(),
      );
      await p.goto(origin + "/media-studio/tutorial", {
        waitUntil: "domcontentloaded",
      });
      const measured = await p.evaluate(() => ({
        width: document.querySelector(".tut-head .deck").clientWidth,
        overflow: document.documentElement.scrollWidth - innerWidth,
        display: getComputedStyle(document.querySelector(".tut-head")).display,
      }));
      console.log(width, theme, measured);
      assert.equal(measured.display, "block");
      assert(measured.width >= Math.min(width - 135, 300));
      assert(measured.overflow <= 1);
      const chapter = p.locator(".jump a").first();
      const target = await chapter.getAttribute("href");
      await chapter.press("Enter");
      await p.waitForURL("**" + target);
      await p.waitForTimeout(400);
      assert(
        await p
          .locator(target)
          .evaluate((el) => el.getBoundingClientRect().top < innerHeight / 2),
      );
      if (!process.env.TUTORIAL_ONLY) {
        await p.locator("[data-open-apps]").click();
        const search = p.locator("#app-navigation input[type=search]");
        for (const word of ["media", "studio", "pool room", "cabinet"]) {
          await search.fill(word);
          await p
            .locator("#app-navigation a:visible")
            .filter({
              hasText: /media|studio/i.test(word)
                ? /media studio/i
                : config.name,
            })
            .first()
            .waitFor();
        }
        await search.press("Escape");
        await p.locator(".site-menu summary").click();
        await p
          .locator(".site-menu")
          .getByRole("link", { name: config.name, exact: true })
          .click();
        await p.locator("#gallery").waitFor();
        assert.equal((await p.locator("a[data-work]").count()) >= 4, true);
        assert.equal(await p.getByText("Manage exhibits").count(), 0);
        const lightbox = p.locator("[data-open-viewer]");
        await lightbox.press("Enter");
        await p.keyboard.press("End");
        const last = await p.locator("a[data-work]").last().getAttribute("href");
        assert.equal(await p.locator(".lightbox-label a").evaluate(a => a.pathname + a.search + a.hash), last);
        await p.locator("[data-light-zoom]").click();
        assert(await p.locator(".lightbox-frame").evaluate(el => el.scrollWidth > el.clientWidth && el.scrollLeft > 0));
        await p.locator("[data-light-next]").click();
        assert.equal(await p.locator(".lightbox input").inputValue(), "1");
        await p.keyboard.press("Escape");
        await p.waitForFunction(() => document.activeElement?.hasAttribute("data-open-viewer"));
        const link = p.locator("a[data-work]").first();
        const id = await link.getAttribute("data-work");
        await link.press("Enter");
        await p.waitForURL("**exhibit=" + id + "*");
        await p.locator("#exhibit").waitFor();
        await p.locator("[rel=next]").click();
        await p.waitForURL((url) => url.searchParams.get("exhibit") !== id);
        await p.goBack();
        assert.equal(new URL(p.url()).searchParams.get("exhibit"), id);
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        await p.getByRole("link", { name: "Overview", exact: true }).click();
        await p.getByLabel("Find an exhibit").fill("Essendon");
        await p
          .getByRole("button", { name: "Search", exact: true })
          .last()
          .click();
        await p.waitForURL("**?q=Essendon*");
        assert.equal(await p.locator("a[data-work]").count(), 1);
        await lightbox.click();
        assert(await p.locator("[data-light-next]").isHidden());
        assert.match(await p.locator(".lightbox output").innerText(), /1 \/ 1.*Essendon/);
      }
      await p.close();
    }
  } finally {
    await b.close();
  }
}
