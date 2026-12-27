import assert from "node:assert/strict";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||"playwright");
const route=process.argv[2]+"/share/experiences/twenty-one-questions";
const prompts=Array.from({length:21},(_,i)=>"Fictional question "+(i+1)+" 🐧?");
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
 const browser=await engine.launch();
 try {
  const p=await browser.newPage({viewport:{width,height:844},hasTouch:width<500,isMobile:width<500});
  p.setDefaultTimeout(12000);
  await p.addInitScript(deny=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async value=>{
    if(deny)throw Error("denied");
    window.copied=value;
  }}}),width===320);
  await p.goto(route+"?discard=true#private",{waitUntil:"domcontentloaded",timeout:35000});
  const editor=p.locator("[data-tq-custom-prompts]");
  const edit=p.locator("[data-tq-custom] summary");
  const apply=p.locator("[data-tq-custom-form] [type=submit]");
  const answer=p.locator("[data-tq-answer]");
  await edit.click();
  await editor.fill(prompts.join("\n"));
  await apply.click();
  await answer.fill("My hidden answer");
  await p.locator("[data-tq-stage] [data-tq-finish]").click();
  await edit.click();
  await editor.fill("Unplayed changes");
  await p.locator("[data-tq-friend-copy]").press("Enter");
  await p.locator("[data-tq-blank-status]").filter({hasText:/Invitation copied|selected message/}).waitFor();
  const message=width===320?await p.inputValue("[data-tq-friend-manual]"):await p.evaluate(()=>window.copied);
  assert(message.split("\n")[0].endsWith(route));
  assert.deepEqual(message.split("\n").slice(2),prompts);
  assert(!/hidden answer|discard|private|Unplayed/.test(message));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.REVIEW)await p.locator("[data-tq-blank]").screenshot({path:process.env.REVIEW+width+".png"});
  await p.goto(route,{waitUntil:"domcontentloaded"});
  await answer.fill("Keep until applied");
  await edit.click();
  await editor.fill(message.replace(prompts[2],prompts[1]));
  await apply.click();
  assert.equal(await answer.inputValue(),"Keep until applied");
  await editor.fill(message);
  assert.equal(await editor.inputValue(),prompts.join("\n"));
  assert.equal(await answer.inputValue(),"Keep until applied");
  await apply.click();
  assert.equal(await answer.inputValue(),"");
  assert.equal(await p.locator("[data-tq-prompt]").textContent(),prompts[0]);
  assert.equal(p.url(),route);
  console.log(width,"custom invitation, active questions only, invalid duplicate, fresh play passed");
 }finally{await browser.close()}
}
