import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
const base = "https://composer.loftwah.com";
const phase = process.argv[2];
const browser = await chromium.launch();
const report = [];
try {
  for (const app of ["guestbook", "showcase"]) {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        colorScheme: "light",
        reducedMotion: "reduce",
      });
      const build = await page.request
        .get(base + "/" + app + "/build.json")
        .then((response) => response.json());
      const response = await page.goto(base + "/" + app + "/", {
        waitUntil: "domcontentloaded",
      });
      assert.equal(response?.status(), 200);
      const trigger = page.locator("[data-open-apps]").first();
      await trigger.waitFor();
      if ((await page.locator("html").getAttribute("data-theme")) !== "light") {
        await page
          .getByRole("button", { name: "Dark theme", exact: true })
          .click();
      }
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        "light",
      );
      await page.screenshot({
        path: new URL(
          phase + "-" + app + "-" + width + "-page.png",
          import.meta.url,
        ).pathname,
        animations: "disabled",
      });
      await trigger.focus();
      const started = Date.now();
      await page.keyboard.press("Enter");
      const dialog = page.locator("#app-navigation[open]");
      await dialog.waitFor();
      const openMs = Date.now() - started;
      const search = dialog.locator('input[type="search"]');
      const visual = await dialog.evaluate((element) => {
        const colors = (node) => {
          const style = getComputedStyle(node);
          return {
            background: style.backgroundColor,
            foreground: style.color,
            height: Math.round(node.getBoundingClientRect().height),
            width: Math.round(node.getBoundingClientRect().width),
          };
        };
        return {
          dialog: colors(element),
          field: colors(element.querySelector("input")),
          trigger: colors(document.querySelector("[data-open-apps]")),
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      await page.screenshot({
        path: new URL(
          phase + "-" + app + "-" + width + "-launcher.png",
          import.meta.url,
        ).pathname,
        animations: "disabled",
      });
      await search.fill("qxqpnmnonexistent");
      assert.match(await dialog.getByRole("status").innerText(), /no matches/i);
      await search.fill("Paperwork");
      const result = dialog.getByRole("link", { name: /Paperwork/ }).first();
      await result.waitFor();
      const resultLink = await result.getAttribute("href");
      assert.match(resultLink, /paperwork/i);
      await page.keyboard.press("Escape");
      assert.equal(await dialog.count(), 0);
      assert(
        await trigger.evaluate((element) => element === document.activeElement),
      );
      const action =
        app === "guestbook"
          ? page
              .locator('a[href*="/item/faf5889d-69f1-47d9-8e78-a51ac7218aa1"]')
              .first()
          : page.getByRole("link", { name: /Loftwah.?FM/i }).first();
      const title = await page.title();
      const actionLabel = (await action.innerText()).trim().slice(0, 120);
      const actionTarget = await action.getAttribute("href");
      await Promise.all([
        page.waitForURL((url) => url.href !== base + "/" + app + "/", {
          waitUntil: "domcontentloaded",
        }),
        action.click(),
      ]);
      assert.notEqual(page.url(), base + "/" + app + "/");
      if (app === "guestbook")
        assert.match(await page.title(), /fictional demo postcard/i);
      else assert.equal(new URL(page.url()).hostname, "fm.loftwah.com");
      report.push({
        app,
        width,
        build,
        title,
        visual,
        openMs,
        resultLink,
        escapeFocus: true,
        actionLabel,
        actionTarget,
        destination: page.url(),
      });
      await page.close();
    }
  }
} finally {
  await writeFile(
    new URL(phase + "-results.json", import.meta.url),
    JSON.stringify(report, null, 2) + "\n",
  );
  await browser.close();
}
