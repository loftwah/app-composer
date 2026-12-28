import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const origin = new URL(process.argv[2] || "http://127.0.0.1:4321").origin;
const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [[chromium,320],[webkit,390],[chromium,1440]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: {width, height: 844}, hasTouch:true, reducedMotion:"reduce" });
    page.setDefaultTimeout(20000);
    for (const path of ["ready","init"]) {
      await page.goto(origin+"/"+path,{waitUntil:"domcontentloaded"});
      const bank = page.locator(".task-keys");
      await bank.waitFor();
      if (path==="init") await page.locator("#init-form:not([inert])").waitFor();
      if (process.env.REVIEW) await page.screenshot({path:process.env.REVIEW+path+width+".jpg"});
      for (const key of await bank.locator("button").all()) {
        const target = await key.getAttribute("data-target");
        await key.tap();
        if (path==="ready") {
          assert.equal(await page.inputValue("[data-ready-task]"),target);
          assert.equal(new URL(page.url()).searchParams.get("task"),target);
          assert.equal(await key.getAttribute("aria-pressed"),"true");
        } else {
          assert(await page.locator(target).evaluate(el => el===document.activeElement),target);
        }
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      console.log(width,path,"all keys passed");
    }
    if (origin.startsWith("https://") || process.env.CHECK_ACTIVITY) {
      await page.goto(origin+"/activity?days=7",{waitUntil:"domcontentloaded"});
      const hold=page.locator("[data-hold-day]:visible").first();
      await hold.click();
      const reference=page.locator("[data-reference-day]:visible").first();
      const day=await reference.innerText();
      assert(await hold.evaluate(el=>el.offsetWidth>=90 && el.scrollWidth<=el.clientWidth+1));
      assert(await page.locator(".trend-scale:visible span").evaluateAll(ticks=>ticks.every(t=>t.offsetHeight<24)));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const value = page.locator(".trend-readout-value:visible strong").first();
      assert(await value.evaluate(el => {
        const original = el.textContent;
        const fits = () => el.offsetHeight <= parseFloat(getComputedStyle(el).lineHeight)+1
          && el.parentElement.scrollWidth <= el.parentElement.clientWidth+1;
        const live = fits();
        el.textContent = "123,456";
        const large = fits();
        el.textContent = original;
        return live && large;
      }));
      await value.scrollIntoViewIfNeeded();
      if (process.env.REVIEW) await page.screenshot({path:process.env.REVIEW+"chart"+width+".jpg"});
      await page.locator("[data-day-range]:visible").first().press("Home");
      assert.equal(await reference.innerText(),day);
      await hold.click();
      assert.equal(await reference.count(),0);
      console.log(width,"held day and release passed");
    }
  } finally { await browser.close(); }
}
