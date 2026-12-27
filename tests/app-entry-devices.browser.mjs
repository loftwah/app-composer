import assert from "node:assert/strict";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const origin=process.argv[2];
for (const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width,height:860},isMobile:width<500,hasTouch:width<500});
    page.setDefaultTimeout(9500);
    await page.goto(origin+"/apps");
    const ids=["paperwork","media-studio","launch-kit","state"];
    const summary=new Map();
    for(const id of ids)summary.set(id,await page.locator("#"+id+" .device-summary").first().textContent());
    for(const id of ids){
      await page.goto(origin+"/"+id);
      const note=page.locator(".device-support").first();
      assert.equal(await note.locator(".device-summary").innerText(),summary.get(id));
      await note.locator("summary").press("Enter");
      assert(await note.locator("li").first().isVisible());
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),id);
      if(process.env.REVIEW)await note.screenshot({path:process.env.REVIEW+id+width+".png"});
    }
    await page.goto(origin+"/paperwork");
    await page.click('a[href="https://media.loftwah.com/tools/images#pdf"]');
    await page.waitForSelector("details#pdf[open]");
    assert.match(await page.innerText("#pdf"),/Add images/);
    console.log(width,"matched library notices, keyboard details and Studio PDF entry passed");
  } finally {await browser.close()}
}
