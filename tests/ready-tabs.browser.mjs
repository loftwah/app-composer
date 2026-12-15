import assert from 'node:assert/strict';
const { chromium, webkit } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = new URL(process.argv[2]).origin;
const now = new Date().toISOString();
function report(complete) {
  return {schema:"app-composer.readiness-report",version:2,workingTree:"clean",
    recipe:"codex-github-cloudflare-hello-v2",exportedAt:now,state:complete?"verified":"action_required",
    expiresAt:complete?new Date(Date.parse(now)+3600000).toISOString():null,
    checks:["agent","github","cloudflare","https"].map(id=>!complete && id==="https"
      ?{id,state:"action_required",verifiedAt:null,recovery:"agent-setup",tools:[]}
      :{id,state:"verified",verifiedAt:now,recovery:null,tools:[]}),operations:[]};
}
for (const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]) {
  const browser=await engine.launch();
  try {
    const context=await browser.newContext({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500});
    context.setDefaultTimeout(10000);
    const tab=async()=>{
      const page=await context.newPage();
      await page.goto(base+"/ready?view=report#progress-heading",{waitUntil:"domcontentloaded"});
      await page.waitForFunction(()=>!document.querySelector('[data-remember-progress]').disabled);
      return page;
    };
    const expectSummary=(p,text)=>p.locator("[data-ready-summary]").filter({hasText:text}).waitFor();
    const open=(p,ok)=>p.locator("[data-progress-file]").setInputFiles({
      name:"report.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(report(ok)))});
    const privateTab=await tab();
    await open(privateTab,false);
    await expectSummary(privateTab,"work to finish");
    const first=await tab();
    await open(first,false);
    await expectSummary(first,"work to finish");
    await first.locator("[data-remember-progress]").check();
    const other=await tab();
    await expectSummary(other,"work to finish");
    await open(first,true);
    await expectSummary(other,"Ready in this report");
    await expectSummary(privateTab,"work to finish");
    await privateTab.locator("[data-clear-progress]").click();
    await other.reload();
    await expectSummary(other,"Ready in this report");
    await other.locator("[data-clear-progress]").click();
    await expectSummary(first,"Waiting for");
    assert(!await first.locator("[data-remember-progress]").isChecked());
    await first.goto(base+"/diagrams#setup-checks",{waitUntil:"domcontentloaded"});
    assert.equal(await first.locator("#setup-checks tbody tr").count(),6);
    assert(await first.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(process.env.REVIEW)await first.locator("#setup-checks").screenshot({path:process.env.REVIEW+width+".png"});
    console.log(width,"saved report synced, private tab isolated, cleared, guidance fits");
  } finally {await browser.close();}
}
