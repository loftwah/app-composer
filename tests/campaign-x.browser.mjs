import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {shareCampaigns} from '../src/lib/share-campaigns.ts';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const origin=process.argv[2];
for(const [engine,width] of [[webkit,390],[chromium,320],[chromium,1440]]){
 const browser=await engine.launch();
 try{
  const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<500,isMobile:width<500});
  page.setDefaultTimeout(12500);
  const outbound=[];
  await page.route(/^https?:\/\/([^/]+\.)?(x|twitter)\.com\//,r=>{outbound.push(r.request().url());return r.abort()});
  await page.addInitScript(deny=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
   if(deny) throw Error('Denied');
   window.copied=text;
  }}}),width===320);
  for(const plan of shareCampaigns){
   if(width<500&&plan.id!=='top-nine')continue;
   await page.goto(origin+'/share/campaigns/'+plan.id,{waitUntil:'domcontentloaded',timeout:30000});
   await page.locator('.placement-nav [href$="placement=x"]').click();
   const link=page.locator('[data-x-draft]');
   await link.waitFor();
   const intent=new URL(await link.getAttribute('href'));
   const draft=await page.inputValue('#campaign-draft');
   assert.equal(intent.origin+intent.pathname,'https://x.com/intent/post');
   assert.equal(intent.searchParams.get('text'),draft);
   const url=new URL(draft.trim().split('\n').at(-1));
   assert.equal(url.searchParams.get('utm_source'),'x');
   assert.equal(url.searchParams.get('utm_campaign'),plan.id);
   await page.locator('[data-caption-editor] summary').click();
   const edit=page.locator('#campaign-caption');
   await edit.fill('   ');
   assert(await link.isHidden());
   assert(await page.locator('[data-draft-file]').isHidden());
   assert(await page.locator('[data-copy-draft]').isDisabled());
   const message='Fictional review $& 🦘';
   await edit.fill(message);
   const updated=await page.inputValue('#campaign-draft');
   assert.equal(updated,message+draft.slice(draft.indexOf('\n\nArtwork by ')));
   assert.equal(new URL(await link.getAttribute('href')).searchParams.get('text'),updated);
   const [edited]=await Promise.all([page.waitForEvent('download'),page.locator('[data-draft-file]').click()]);
   const contents=await readFile(await edited.path(),'utf8');
   assert(contents.includes(updated));
   assert(contents.includes(await page.inputValue('#campaign-alt')));
   await page.locator('[data-reset-caption]').click();
   assert.equal(await page.inputValue('#campaign-draft'),draft);
   for(const key of ['alt','draft']){
    const text=await page.inputValue('#campaign-'+key);
    await page.locator('[data-copy-'+key+']').click();
    assert.equal(await page.evaluate(()=>window.copied??document.activeElement.value),text);
   }
   const [file]=await Promise.all([page.waitForEvent('download'),page.locator('.x-handoff').getByRole('link',{name:'Save image',exact:true}).click()]);
   assert((await readFile(await file.path())).length>1000);
   await link.scrollIntoViewIfNeeded();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(plan.id==='top-nine')await page.screenshot({path:'/tmp/x-campaign-'+width+'.jpg'});
   console.log(width,plan.id,'intent, UTM, clipboard and image download passed');
  }
  await page.locator('.placement-nav [href$="placement=bluesky"]').click();
  await page.locator('[data-caption-editor] summary').click();
  await page.locator('#campaign-caption').fill('a'.repeat(310));
  assert(await page.locator('[data-copy-draft]').isDisabled());
  assert(await page.locator('[data-draft-file]').isHidden());
  await page.locator('[data-reset-caption]').click();
  assert(await page.locator('[data-draft-file]').isVisible());
  assert.deepEqual(outbound,[]);
 }finally{await browser.close()}
}
