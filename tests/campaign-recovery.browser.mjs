import assert from "node:assert/strict";
const {chromium, webkit}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const url=process.argv[2]+"/share/campaigns/top-nine?placement=x";
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
  const browser=await engine.launch();
  try{
    const page=await browser.newPage({viewport:{width,height:844},hasTouch:width<500,isMobile:width<500});
    page.setDefaultTimeout(12000);
    const remote=[];
    await page.route(/^https?:\/\/([^/]+\.)?(x|twitter)\.com\//,r=>{remote.push(r.request().url());return r.abort()});
    await page.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:()=>new Promise((resolve,reject)=>{window.failCopy=()=>reject(Error("Denied"))})}}));
    await page.goto(url,{waitUntil:"domcontentloaded",timeout:45000});
    const status=page.locator("[data-x-state]");
    const edit=page.locator("#campaign-caption");
    const intent=page.locator("[data-x-draft]");
    const keep=page.locator("[data-x-keep]");
    const record=page.locator("[data-x-record]");
    await page.locator("[data-caption-editor] summary").click();
    await page.locator("[data-copy-draft]").click();
    await edit.fill("Fictional campaign 🦔");
    await page.evaluate(()=>window.failCopy());
    assert.equal(await page.locator("[data-copy-status]").textContent(),"");
    assert.equal(await page.evaluate(()=>document.activeElement.id),"campaign-caption");
    const snapshot=()=>page.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith("campaign-x:")).length);
    assert.equal(await snapshot(),0);
    await keep.check();
    await page.context().setOffline(true);
    await edit.fill("Fictional offline update");
    assert.equal(await snapshot(),1);
    await page.context().setOffline(false);
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("[data-x-keep]:checked").waitFor();
    assert.equal(await edit.inputValue(),"Fictional offline update");
    // Stop here, without opening a provider tab or submitting anything.
    await intent.evaluate(el=>el.addEventListener("click",e=>e.preventDefault(),{once:true}));
    await intent.press("Enter");
    assert.match(await status.innerText(),/Check X/);
    await record.click();
    assert.match(await status.innerText(),/unverified/i);
    assert(await intent.isHidden());
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("[data-x-keep]:checked").waitFor();
    assert(await intent.isHidden());
    assert.match(await status.innerText(),/unverified/i);
    await record.click();
    await intent.waitFor();
    await keep.uncheck();
    assert.equal(await snapshot(),0);
    assert.equal(await edit.inputValue(),"Fictional offline update");
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(process.env.REVIEW)await page.locator(".x-handoff").screenshot({path:process.env.REVIEW+width+".png"});
    await page.goto(url,{waitUntil:"domcontentloaded"});
    await keep.waitFor();
    assert.notEqual(await edit.inputValue(),"Fictional offline update");
    assert.deepEqual(remote,[]);
    console.log(width,"offline opt-in, refresh, unchecked handoff, user note, undo, clear, stale copy and no X requests passed");
  }finally{await browser.close()}
}
