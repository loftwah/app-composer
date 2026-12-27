import assert from "node:assert/strict";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
for (const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width,height:860},isMobile:width<500,hasTouch:width<500});
    page.setDefaultTimeout(7000);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(process.argv[2]+"/share/experiences/this-or-that");
    await page.selectOption("[data-tot-pack]","food");
    await page.click("[data-choice]:visible");
    const progress=await page.innerText("[data-tot-progress]");
    await page.click("[data-tot-remix]");
    const left=page.locator("[data-tot-custom-left]").first();
    const starter=await left.inputValue();
    assert(starter.length);
    await page.click(".tot-paste summary");
    const paste=async text=>{
      await page.fill("[data-tot-list]",text);
      await page.click("[data-tot-fill]");
    };
    await paste("Tea | Tea");
    assert.match(await page.innerText("[data-tot-fill-note]"),/different/);
    const rows="Tea | Coffee\nWhere?\tHere\tThere\nDay | Night\nCat | Dog\nGo | Stay";
    page.once("dialog",d=>d.dismiss());
    await paste(rows);
    assert.equal(await left.inputValue(),starter);
    if(process.env.REVIEW)await page.screenshot({path:process.env.REVIEW+width+".png"});
    page.once("dialog",d=>d.accept());
    await paste(rows);
    assert.equal(await left.inputValue(),"Tea");
    assert.equal(await page.innerText("[data-tot-progress]"),progress);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.click("[data-tot-custom-form] [type=submit]");
    assert.match(await page.innerText("[data-choice]:visible"),/Tea/);
    assert(await page.locator("[data-tot-remix]").isHidden());
    assert.deepEqual(errors,[]);
    console.log(width,"starter, validation, cancellation, import and replay passed");
  }finally{await browser.close()}
}
