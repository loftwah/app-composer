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
    let version=1,loseReceipt=false;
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
        if(loseReceipt) return route.abort();
        return route.fulfill({status:201,json:{contract:1,intent:body.intent,received:true}});
      }
      if(url.pathname==="/fictional/receipt") {
        const {intent}=request.postDataJSON();
        assert.equal(intent,requests.at(-1).intent);
        return route.fulfill({json:{contract:1,intent,received:false}});
      }
      if(request.method()==="GET" && url.pathname.startsWith("/brand/enquiries/")) return route.continue();
      return route.abort();
    });
    async function openForm() {
      const paths = ["browser/enquiry-form.js", "enquiry-model.js"];
      const assets = paths.map(path => page.waitForResponse(base + "/brand/enquiries/" + path));
      await page.goto(base + "/local-test");
      for (const [i, response] of (await Promise.all(assets)).entries()) {
        const expected = readFileSync(new URL("../public/brand/enquiries/" + paths[i], import.meta.url));
        assert.equal(response.status(), 200);
        assert.ok(expected.equals(await response.body()), "Different deployed enquiry asset: " + paths[i]);
      }
      await page.locator("[data-send]:enabled").waitFor();
    }
    for(const choice of ["v1","no","yes"]){
      version=choice==="v1"?1:2;
      await openForm();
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
    for(version of [1,2]){
      await openForm();
      const consent=page.locator("[name=consent]"),retry=page.locator("[data-retry]");
      await page.fill("[name=title]","Original fictional brief");
      await page.fill("[name=goal]","Review a retry");
      await consent.check();
      if(version===2){
        await page.check("[name=replyConsent]");
        await page.fill("[name=recipient]","fictional@example.test");
      }
      loseReceipt=true;
      await page.click("[data-send]");
      await page.locator("[data-check]:enabled").click();
      await retry.and(page.locator(":enabled")).waitFor();
      const original=requests.at(-1),count=requests.length;
      await page.fill("[name=title]","An unsent edit");
      await consent.uncheck();
      assert(await retry.isDisabled(),"Clearing delivery consent must stop an exact retry");
      await retry.dispatchEvent("click");
      assert.equal(await page.locator("#private-enquiry").getAttribute("aria-busy"),"false");
      assert.equal(requests.length,count);
      await consent.check();
      if(version===2){
        await page.uncheck("[name=replyConsent]");
        assert(await retry.isDisabled());
        await page.check("[name=replyConsent]");
        await page.fill("[name=recipient]","another@example.test");
        assert(await retry.isDisabled());
        await page.fill("[name=recipient]","fictional@example.test");
      }
      loseReceipt=false;
      if(version===2) await retry.click();
      else await retry.press("Enter");
      await page.locator("[data-status]").filter({hasText:/newer text remains/i}).waitFor();
      assert.equal(requests.length,count+1);
      assert.deepEqual(requests.at(-1),original);
      assert.equal(await page.inputValue("[name=title]"),"An unsent edit");
    }
    assert.deepEqual(errors,[]);
    console.log(width,"v1 and v2 delivery consent, reply changes and exact retries passed");
  } finally {await browser.close()}
}
