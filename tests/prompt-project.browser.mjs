import assert from "node:assert/strict";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || "playwright");
for (const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]) {
 const browser=await engine.launch();
 try {
  const p=await browser.newPage({viewport:{width,height:840},isMobile:width<500,hasTouch:width<500});
  p.setDefaultTimeout(6000);
  await p.goto(new URL("/prompts#health",process.argv[2]).href);
  const job=async id=>{
   await p.evaluate(id=>{location.hash=id},id);
   await p.locator('[data-prompt-job="'+id+'"]').waitFor();
  };
  await p.fill('#health-project','Fictional studio');
  await p.fill('#health-changes','Adjust studio typography only');
  await job('build');
  assert.equal(await p.inputValue('#build-project'),'Fictional studio');
  await p.fill('#build-project','Example garden');
  await job('health');
  assert.equal(await p.inputValue('#health-project'),'Fictional studio');
  assert.equal(await p.inputValue('#health-changes'),'Adjust studio typography only');
  assert.doesNotMatch(await p.innerText('[data-prompt-preview="health"]'),/Example garden/);
  await job('updates');
  assert.equal(await p.inputValue('#updates-project'),'Example garden');
  assert.equal(await p.inputValue('#updates-changes'),'');
  const search=p.locator('#prompt-search');
  await search.fill('Keep my app healthy, lean and cheap; watch for changes and suggest only worthwhile improvements');
  const links=p.locator('[data-matches] a');
  assert.deepEqual(await links.evaluateAll(rows=>rows.map(r=>r.hash)),['#health','#remove-unused','#updates','#costs']);
  await search.press('Enter');
  await p.waitForURL("**/prompts#health");
  assert.equal(await p.inputValue('#health-project'),'Fictional studio');
  console.log(width,'separate projects, authority, maintenance recommendations passed');
 }finally{await browser.close()}
}
