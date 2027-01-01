import assert from "node:assert/strict";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin=new URL(process.argv[2]).origin;
const current={schema:"app-composer.domain-report",version:1,domain:"example.test",checkedAt:new Date().toISOString(),
  zone:{state:"active",issue:null},nameservers:{lookup:"answered",issue:null,assigned:["one.example.test","two.example.test"],observed:["two.example.test","one.example.test"]},
  dnssec:{state:"disabled",issue:null,expected:null,lookup:"answered",lookupIssue:null,published:[]}};
const earlier={...current,checkedAt:new Date(Date.now()-7200000).toISOString(),zone:{state:"pending",issue:null},
  nameservers:{...current.nameservers,observed:["old.example.test"]},
  dnssec:{...current.dnssec,published:["1234 13 2 "+"A".repeat(64)]}};
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
 const browser=await engine.launch();
 try{
  const p=await browser.newPage({viewport:{width,height:900},isMobile:width<500,hasTouch:width<500});
  p.setDefaultTimeout(7000);
  const leaks=[];
  p.on('request',req=>{if((req.postData()||"").includes("old.example.test")||req.url().includes("old.example.test"))leaks.push(req.method());});
  await p.goto(origin+"/ready",{waitUntil:"domcontentloaded"});
  const view=p.locator("[data-domain-viewer]");
  await view.locator("summary").first().click();
  await p.waitForFunction(()=>!document.querySelector("[data-domain-file]").disabled);
  const upload=(attr,data)=>p.locator("[data-domain-"+attr+"]").setInputFiles({name:"zone.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  const diff=p.locator("[data-domain-difference]");
  await upload("file",current);
  await p.locator("[data-domain-compare]").waitFor();
  await upload("compare",earlier);
  await diff.getByText("Observed nameservers").waitFor();
  assert.equal(await diff.locator("li").count(),3);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.REVIEW)await diff.screenshot({path:process.env.REVIEW+width+".png"});
  await upload("file",{...current,domain:"invalid.example.test",checkedAt:"2025-02-29T00:00:00.000Z"});
  await p.locator("[data-domain-message]").filter({hasText:"previous report is still open"}).waitFor();
  assert.equal(await p.locator("[data-domain-name]").innerText(),current.domain);
  assert.equal(await diff.locator("li").count(),3);
  await upload("compare",{...earlier,domain:"wrong.test"});
  await p.locator("[data-domain-message]").filter({hasText:"same domain"}).waitFor();
  assert.equal(await diff.locator("li").count(),3);
  await upload("compare",current);
  await p.locator("[data-domain-message]").filter({hasText:"newer report"}).waitFor();
  await upload("compare",{...current,checkedAt:earlier.checkedAt,nameservers:{...current.nameservers,observed:[...current.nameservers.observed].reverse()}});
  await diff.getByText(/values are the same/).waitFor();
  await diff.getByRole("button").click();
  assert.equal(await diff.innerText(),"");
  await view.locator("[data-domain-example]").click();
  assert(!await p.locator("[data-domain-compare]").isVisible());
  await view.locator("[data-domain-clear]").click();
  assert.deepEqual(leaks,[]);
  console.log(width,"domain changes, invalid date preservation, order, wrong zone, removal and example isolation passed");
 }finally{await browser.close();}
}
