import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url=new URL('/init',process.argv[2]).href;
await Promise.all([[chromium,320],[webkit,390],[chromium,1366]].map(async ([engine,width])=>{
 const browser=await engine.launch();
 try{
  const context=await browser.newContext({viewport:{width,height:840},hasTouch:width<500,colorScheme:width===390?'dark':'light'});
  const page=await context.newPage();
  page.on('pageerror',e=>console.error(e));
  const panel=page.locator('#init-versions');
  const rows=panel.locator('li');
  const status=panel.locator('[role=status]');
  const title=page.locator('[name=title]');
  async function open(){
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.waitForSelector('#init-form:not([inert])');
   await panel.locator('summary').press('Enter');
   await rows.first().waitFor();
  }
  async function keep(label){
   await panel.locator('input').fill(label);
   await page.locator('#keep-version').press('Enter');
   await status.filter({hasText:'Kept “'+label+'”'}).waitFor();
   await rows.first().filter({hasText:label}).waitFor();
  }
  await open();
  await title.fill('The Friday show');
  await page.click('#app-settings summary');
  await page.check('[data-separate-settings=guestbook]');
  await page.fill('#guestbook-title','The photo wall');
  await page.click('#save-draft');
  await page.locator('#draft-status').filter({hasText:'Saved on this device'}).waitFor();
  const original=await page.textContent('#prompt');
  await keep('First rehearsal');
  await page.fill('#guestbook-title','After the show');
  await keep('Encore');
  const remix=await page.textContent('#prompt');
  assert.notEqual(remix,original);
  await page.selectOption('[name=preset]','hello');
  await title.fill('A ticket for two');
  await page.click('#page-activity summary');
  await page.fill('#page-trail','Where? | On the pier.');
  const png=await page.locator('#preview-title').screenshot();
  await page.setInputFiles('#page-file',{name:'ticket.png',mimeType:'image/png',buffer:png});
  await page.waitForSelector('#page-alt');
  await page.fill('#page-alt','A ticket for two');
  await keep('Visitor <i>ticket</i>');
  await open();
  assert.equal(await rows.count(),3);
  assert.equal(await rows.locator('i').count(),0);
  assert.equal(await page.textContent('#prompt'),original);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.REVIEW)await panel.screenshot({path:process.env.REVIEW+width+'.png'});
  const review=async i=>{
   await rows.nth(i).getByText('Review',{exact:true}).click();
   await page.waitForSelector('#import-review');
  };
  await review(1);
  await page.click('#cancel-import');
  assert.equal(await page.textContent('#prompt'),original);
  await review(1);
  await page.click('#replace-import');
  assert.equal(await page.textContent('#prompt'),remix);
  await review(0);
  await page.click('#replace-import');
  assert.equal(await page.inputValue('#page-alt'),'A ticket for two');
  assert.equal(await page.inputValue('#page-trail'),'Where? | On the pier.');
  const [download]=await Promise.all([page.waitForEvent('download'),rows.first().getByText('Download',{exact:true}).click()]);
  const saved=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.equal(saved.picture.alt,'A ticket for two');
  page.once('dialog',d=>d.accept());
  await rows.first().getByText('Remove',{exact:true}).click();
  await rows.nth(2).waitFor({state:'detached'});
  await open();
  assert.equal(await rows.count(),2);
  assert.equal(await page.textContent('#prompt'),original);
  await page.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw new Error('denied')}}));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.click('#init-versions summary');
  await page.click('#keep-version');
  await status.filter({hasText:'Version not saved'}).waitFor();
  assert.equal(await page.textContent('#prompt'),original);
  console.log(width,'paired remix, original, picture, clue, review, cancellation, download, selective removal and unavailable storage passed');
 }finally{await browser.close();}
}));
