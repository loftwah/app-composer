import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
 const browser=await engine.launch();
 try{
  const page=await browser.newPage({viewport:{width,height:850},colorScheme:width<500?'dark':'light',isMobile:width<500,hasTouch:width<500});
  page.setDefaultTimeout(15000);
  await page.goto(process.argv[2],{waitUntil:'domcontentloaded'});
  const shot=async part=>{
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
   if(process.env.REVIEW)await page.screenshot({path:process.env.REVIEW+width+part+'.jpg'});
  };
  await shot('home');
  await page.locator('[data-home-agent-start] a[href*="/ready"]').click();
  const agent=page.locator('[data-ready-agent]'), task=page.locator('[data-ready-task]');
  await page.locator('[data-ready-concept] summary').click();
  await page.fill('[data-ready-concept-input]','fictional-private-proposal');
  await agent.selectOption('codex');
  await task.selectOption('check');
  assert(!page.url().includes('fictional'));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!document.querySelector('[data-ready-task]')?.disabled);
  assert.equal(await agent.inputValue(),'codex');
  assert.equal(await task.inputValue(),'check');
  assert.match(await page.locator('[data-ready-prompt]').textContent(),/Codex/);
  await task.scrollIntoViewIfNeeded();
  await shot('task');
  await agent.selectOption('any');
  assert(!new URL(page.url()).searchParams.has('agent'));
  console.log(width,'task and agent survived reload, generic reset passed');
 }finally{await browser.close()}
}
