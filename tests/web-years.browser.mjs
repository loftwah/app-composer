import assert from 'node:assert/strict';
import {drawYears,optionsFor,milestones} from '../src/lib/web-years.ts';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
for(const m of milestones){
 const options=optionsFor(m.year);
 assert(options.includes(m.year));
 assert.equal(new Set(options).size,4);
}
const code='web.dns.css.tea.three';
const expected=drawYears(code);
assert.equal(new Set(drawYears('web.web.web.web.web')).size,5);
for (const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]){
 const b=await engine.launch();
 try{
  const p=await b.newPage({viewport:{width,height:850},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
  p.setDefaultTimeout(15000);
  p.on("pageerror",e=>console.log(e.message));
  if(width===1440)await p.context().grantPermissions(['clipboard-write','clipboard-read']);
  else await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await p.goto(process.argv[2]+'/play');
  await p.click('[data-play="guess-year"]');
  await p.locator('#answers button').first().waitFor();
  const url=new URL(p.url()).origin+'/play/guess-year?round='+code;
  await p.goto(url);
  if(process.env.REVIEW)await p.locator('.arcade').screenshot({path:process.env.REVIEW+width+'.png'});
  for(const [i,item] of expected.entries()){
    assert.equal(await p.innerText('#question'),item.question);
    const choice=p.getByRole('button',{name:String(i===2?optionsFor(item.year).find(y=>y!==item.year):item.year),exact:true});
    if(width===1440)await choice.press('Enter');
    else await choice.tap();
    assert.match(await p.innerText('#reveal'),new RegExp(item.year));
    assert.equal(await p.getAttribute('#reveal a','href'),item.url);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.click('#next');
  }
  assert.equal(await p.innerText('#score'),'4 correct');
  assert.equal(await p.locator('#recap li').count(),5);
  await p.click('#copy');
  if(width===1440){
    await p.getByText(/link copied/).waitFor();
    assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),url);
  }else assert.equal(await p.inputValue('#challenge input'),url);
  await p.click('#next');
  assert.equal(await p.innerText('#score'),'0 correct');
  console.log(width,'play entry, five reveals, recap, link and reset passed');
 }finally{await b.close()}
}
