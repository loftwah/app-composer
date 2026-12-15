import assert from "node:assert/strict";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const origin = new URL(process.argv[2]).origin;
for (const [engine, width] of [
  [chromium, 1440],
  [chromium, 320],
  [webkit, 390],
]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      hasTouch: width < 500,
      isMobile: width < 500,
    });
    page.setDefaultTimeout(6500);
    const check = async (tab, id) => {
      await tab.waitForFunction(
        (id) =>
          document.querySelector(id)?.closest("details")?.open &&
          location.hash === id,
        id,
      );
      assert.ok(
        await tab.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      const top = await tab
        .locator(id)
        .evaluate((e) => e.getBoundingClientRect().top);
      assert.ok(top >= 0 && top < 500, id + " " + top);
    };
    const shot = async (tab, name) => {
      if (process.env.REVIEW)
        await tab.screenshot({
          path: process.env.REVIEW + name + width + ".png",
        });
    };
    await page.goto(origin + "/ready/guide#new-domain");
    await check(page, "#new-domain");
    const registration = page.locator("#new-domain");
    assert.match(await registration.innerText(), /workers.dev/);
    assert.match(await registration.innerText(), /renewal price/);
    assert.match(await registration.innerText(), /Complete purchase/);
    assert.equal(
      await registration.locator('a[href^="https"]').getAttribute("href"),
      "https://developers.cloudflare.com/registrar/get-started/register-domain/",
    );
    await shot(page, "buy");
    await registration.locator('a[href="#domain-check"]').click();
    await check(page, "#domain-check");
    await page.getByRole("link", { name: "Open the domain viewer" }).click();
    await check(page, "#domain-check");
    const viewer = page.locator("[data-domain-viewer]");
    await viewer.locator("[data-domain-example]").click();
    for (const id of ["#nameserver-help", "#dnssec-help"]) {
      const [help] = await Promise.all([
        page.waitForEvent("popup"),
        viewer.locator('[data-domain-next] a[href$="' + id + '"]').click(),
      ]);
      await help.waitForLoadState();
      await check(help, id);
      assert.match(
        await help.locator("#nameserver-help").innerText(),
        /CustomDNS/,
      );
      await shot(help, id.slice(1));
      await help.close();
      assert.ok(
        await viewer.locator("[data-domain-example-label]").isVisible(),
      );
    }
    await viewer.locator("summary").first().click();
    await page.evaluate(() => {
      location.hash = "";
    });
    await page.evaluate(() => {
      location.hash = "domain-check";
    });
    await check(page, "#domain-check");
    assert.ok(await viewer.locator("[data-domain-example-label]").isVisible());
    console.log(
      width,
      "registration, existing domain, pending nameservers and DNSSEC help retained the report",
    );
  } finally {
    await browser.close();
  }
}
