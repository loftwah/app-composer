import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {campaignReminder} from '../src/lib/campaign-reminder.ts';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const event={title:'Fictional',zone:'America/New_York',page:'https://example.test'};
for(const local of ['2026-03-08T02:30','2026-11-01T01:30','2026-02-30T04:00']){
 assert.throws(()=>campaignReminder({...event,local},new Date('2025-01-01')),/Choose|twice/);
}
for(const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]){
 const b=await engine.launch();
 try{
  const p=await b.newPage({viewport:{width,height:870},timezoneId:'Australia/Melbourne',hasTouch:width<500,isMobile:width<500});
  p.setDefaultTimeout(12500);
  const url=process.argv[2]+'/share/campaigns/top-nine?placement=x';
  await p.goto(url+'&private=discard');
  await p.click('[data-caption-editor] summary');
  await p.fill('#campaign-caption','Fictional test 🦔, text; sample\nBEGIN:VEVENT');
  await p.click('[data-reminder] summary');
  const save=p.locator('[data-save-reminder]');
  const time=p.locator('[data-review-time]');
  await time.fill('2000-01-08T11:15');
  await save.click();
  await p.locator('[data-reminder-status]').filter({hasText:'future'}).waitFor();
  await time.fill('2030-01-08T11:15');
  const read=async()=>{
   const [d]=await Promise.all([p.waitForEvent('download'),save.click()]);
   const text=await readFile(await d.path(),'utf8');
   assert(text.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
   const joined=text.replaceAll('\r\n ','');
   assert(joined.includes('DTSTART:20300108T001500Z'));
   assert(joined.includes(url));
   assert(!joined.includes('private=discard'));
   assert.equal(joined.split('\r\nBEGIN:VEVENT').length,2);
   assert(joined.includes('BEGIN:VALARM')&&!joined.includes('RRULE'));
   return joined;
  };
  assert(!(await read()).includes('Fictional test'));
  await p.check('[data-include-draft]');
  assert((await read()).includes('Fictional test 🦔'));
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.REVIEW)await p.locator('[data-reminder]').screenshot({path:process.env.REVIEW+width+'.png'});
  console.log(width,'local time, private default, optional text, single alarm, no calendar writes passed');
 }finally{await b.close()}
}
