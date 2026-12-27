import assert from "node:assert/strict";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const origin=new URL(process.argv[2]).origin;
const path="/leave-a-message";
const response=await fetch(origin+path,{headers:{accept:"application/json"},redirect:"manual"});
assert.equal(response.status,200);
assert.match(response.headers.get("cache-control"),/no-store/);
const checked=await response.json();
assert(checked.ok);
assert.equal(checked.operation,"guestbook.read-invitation/1");
console.log(origin,checked.mode,checked.state);
for(const [engine,width,source] of [[chromium,1440,"/apps"],[webkit,390,"/demo/connected-apps"],[chromium,320,"/games"]]){
 const browser=await engine.launch();
 try{
   const page=await browser.newPage({viewport:{width,height:855},isMobile:width<500,hasTouch:width<500});
   page.setDefaultTimeout(16000);
   let writes=0;
   page.on("request",req=>{if(req.method()==="POST"&&req.url().includes("guest-postcard"))writes++});
   await page.goto(origin+source,{waitUntil:"domcontentloaded"});
   let link=page.locator('main a[href="'+path+'"]').first();
   if(source==="/games"){
     await page.locator("[data-site-search] [data-open-apps]").click();
     const dialog=page.locator("dialog[open]").first();
     await dialog.locator("input[type=search]").fill("Leave Loftwah a message");
     link=dialog.locator('a[href$="'+path+'"]').first();
   }
   if(width<500)await link.tap(); else await link.press("Enter");
   await page.waitForURL(u=>u.pathname===(checked.form||checked.collection));
   if(checked.mode==="submit-message"){
     const note=page.locator("#postcard-message");
     assert.equal(await note.getAttribute("maxlength"),String(checked.messageLimit));
     await note.fill("Fictional local check");
     assert(!await page.locator('input[name="consent"]').isChecked());
     await note.fill("");
   }
   assert.equal(writes,0);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   console.log(width,source,"reached the reported destination, zero submissions");
 }finally{await browser.close()}
}
