import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";
const origin = new URL(process.argv[2] || "http://127.0.0.1:4321").origin;
const { chromium, webkit } = await loadPlaywright();
for (const [engine, width] of [[chromium,320],[webkit,390],[chromium,1440]]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport:{width,height:844}, hasTouch:true,reducedMotion:"reduce"});
    page.setDefaultTimeout(20000);
    async function shot(name) {
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.evaluate(()=>Promise.all([...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight && i.getBoundingClientRect().bottom>0).map(i=>i.decode().catch(()=>{}))));
      if (process.env.REVIEW) await page.screenshot({path:process.env.REVIEW+name+width+".jpg"});
    }
    await page.goto(origin+"/share",{waitUntil:"domcontentloaded"});
    const toggle = page.locator("[data-density]");
    await toggle.waitFor();
    const grid = page.locator("[data-artwork-grid]");
    const first = grid.locator(".gallery-tile").first();
    const initial = await first.evaluate(el=>el.clientWidth);
    await toggle.tap();
    await page.waitForFunction(()=> document.querySelector("[data-sheet-view] [data-artwork-open]")?.clientWidth>0);
    await grid.scrollIntoViewIfNeeded();
    await page.evaluate(()=>document.querySelector("[data-artwork-grid]").scrollIntoView({block:"start",behavior:"instant"}));
    await shot("sheet");
    assert(await first.evaluate(el=>el.clientWidth)<=initial);
    await first.locator("[data-artwork-open]").click();
    await page.locator("[data-gallery-dialog][open]").waitFor();
    await page.keyboard.press("Escape");
    await page.locator("[data-gallery-dialog]").waitFor({state:"hidden"});
    await toggle.focus();
    await page.keyboard.press("Enter");
    assert.equal(await toggle.getAttribute("aria-pressed"),"false");
    await page.goto(origin+"/discover",{waitUntil:"domcontentloaded"});
    const keys = page.locator(".pick-strip a");
    await keys.first().waitFor();
    await shot("discovery");
    const href = await keys.last().getAttribute("href");
    await keys.last().tap();
    assert.equal(new URL(page.url()).hash,href);
    assert(await page.locator(href).isVisible());
    console.log(width,"sheet, preview, gallery restore and last discovery pick passed");
  } finally { await browser.close(); }
}
