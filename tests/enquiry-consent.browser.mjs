import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {enquiryForm} from "../src/lib/enquiry-form.ts";
const {chromium,webkit} = await import(process.env.PLAYWRIGHT_MODULE||"playwright");
// Load only static app assets. Every form, submission and receipt is local to this test.
const base = process.argv[2] || "http://127.0.0.1:4481";
const css=readFileSync(new URL("../src/pages/s/[slug]/enquiry/[instance].astro",import.meta.url),"utf8")
  .split("<style>")[1].split("</style>")[0].replaceAll(/:global\(([^)]+)\)/g,"$1");
for (const [engine,width] of [[webkit,390],[chromium,1440],[chromium,320]]) {
  const browser=await engine.launch();
  try {
    const page=await browser.newPage({viewport:{width,height:840},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"});
    page.setDefaultTimeout(6000);
    const requests=[],errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    let version=1;
    await page.route("**/*",route=>{
      const request=route.request(),url=new URL(request.url());
      if (url.origin!==base) return route.abort();
      if (url.pathname==="/local-test") return route.fulfill({
        contentType:"text/html",body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;padding:1rem}*{box-sizing:border-box}'+css+'</style><div class="enquiry-page">'+enquiryForm("/fictional","","a".repeat(40),base,"Fictional studio","local-only",version)
      });
      if (url.pathname==="/fictional/submit") {
        const body=request.postDataJSON();
        requests.push(body);
        assert.equal(request.headers()["x-composer-enquiry-key"],"local-only");
        return route.fulfill({status:201,json:{contract:1,intent:body.intent,received:true}});
      }
      if(request.method()==="GET" && url.pathname.startsWith("/brand/enquiries/")) return route.continue();
      return route.abort();
    });
    for(const choice of ["v1","no","yes"]){
      version=choice==="v1"?1:2;
      await page.goto(base+"/local-test");
      await page.locator("[data-send]:enabled").waitFor();
      await page.fill("[name=title]","Fictional brief");
      await page.fill("[name=goal]","Test the reply option");
      await page.check("[name=consent]");
      const optIn=page.locator("[name=replyConsent]"),email=page.locator("[name=recipient]");
      if(version===1) assert.equal(await optIn.count(),0);
      else {
        assert(!await optIn.isChecked());
        assert(await email.isHidden());
        await optIn.check();
        await email.fill("fictional@example.test");
        await optIn.uncheck();
        assert.equal(await email.inputValue(),"");
        if(choice==="yes"){
          await optIn.check();
          await email.fill("fictional@example.test");
          if(process.env.REVIEW)await page.screenshot({path:process.env.REVIEW+width+".png"});
        }
      }
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.click("[data-send]");
      await page.locator("[data-status]").filter({hasText:/received privately/i}).waitFor();
      const submitted=requests.at(-1);
      assert.equal(submitted.contract,version);
      assert.deepEqual(submitted.reply,choice==="yes"?{version:2,recipient:"fictional@example.test",consent:true}:version===2?null:undefined);
      assert(!JSON.stringify(submitted.values).includes("@"));
      assert(!await page.evaluate(()=>JSON.stringify([sessionStorage,localStorage]).includes("fictional@")));
      if(version===2)assert(await email.isHidden());
    }
    assert.equal(requests.length,3);
    assert.deepEqual(errors,[]);
    console.log(width,"v1 and v2 with and without opt-in passed");
  } finally {await browser.close()}
}
