import assert from "node:assert/strict";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
for(const [engine,width,count] of [[chromium,1440,5],[webkit,390,9],[chromium,320,11]]){
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width,height:870},isMobile:width<500,hasTouch:width<500});
    page.setDefaultTimeout(9000);
    await page.goto(process.argv[2]+"/share/experiences/this-or-that");
    await page.waitForSelector("[data-choice]:enabled");
    if(count>5) {
      await page.click("[data-tot-custom] summary");
      await page.selectOption("[data-tot-length]",String(count));
      for(let i=0;i<count;i++){
        for(const field of ["prompt","left","right"])
          await page.locator("[data-tot-custom-"+field+"]").nth(i).fill(field+" "+(i+1));
      }
      await page.click('[data-tot-custom-form] [type="submit"]');
    }
    const pick=side=>page.locator('[data-choice="'+side+'"]:visible').click();
    for(let i=0;i<count;i++)await pick(0);
    await page.click("[data-tot-pass]");
    assert.equal(await page.locator("[data-reveal-picks] li").count(),0);
    assert.match(await page.innerText("[data-tot-progress]"),/Player two/);
    await pick(1);
    await page.click("[data-tot-undo]");
    for(let i=0;i<count;i++)await pick(i%2);
    await page.waitForSelector("[data-tot-compare-result]");
    assert.match(await page.innerText("[data-tot-compare-summary]"),new RegExp("on "+Math.ceil(count/2)+" of "+count+" questions"));
    assert.equal(await page.locator("[data-tot-compare-rows] li").count(),count);
    assert.equal(new URL(page.url()).hash,"");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(process.env.REVIEW)await page.locator("[data-tot-compare-result]").screenshot({path:process.env.REVIEW+width+".jpg"});
    await page.click("[data-restart]");
    assert.equal(await page.innerText("[data-tot-compare-rows]"),"");
    console.log(width,count,"passed");
  } finally {await browser.close()}
}
