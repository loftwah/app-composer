import assert from "node:assert/strict";
import { loadPlaywright } from "../scripts/lib/playwright.mjs";

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({args:["--enable-unsafe-swiftshader"]});
try {
  for (const width of [320, 1280]) {
    const page = await browser.newPage({viewport:{width,height:850},hasTouch:true});
    page.setDefaultTimeout(12000);
    await page.goto(process.argv[2] || "http://127.0.0.1:4321/");
    const mark = page.locator("[data-sculpture]");
    const spin = mark.getByRole("button");
    const range = mark.getByRole("slider",{name:"Layers"});
    await spin.tap();
    await range.press("End");
    await page.waitForTimeout(350);
    assert.equal(await range.inputValue(),"100");
    const open = await mark.locator("canvas").screenshot();
    if (process.env.REVIEW) await mark.screenshot({path:process.env.REVIEW+width+".png"});
    await range.press("Home");
    await page.waitForTimeout(350);
    assert.notDeepEqual(await mark.locator("canvas").screenshot(),open);
    await range.press("ArrowRight");
    await spin.tap();
    assert.equal(await range.inputValue(),"0");
    await page.emulateMedia({reducedMotion:"reduce"});
    await mark.locator("label").waitFor({state:"hidden"});
    await page.close();
    console.log(width,"layers, reset and reduced motion passed");
  }
} finally {
  await browser.close();
}
