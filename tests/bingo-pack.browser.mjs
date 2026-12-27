import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {unzip} from '../lib/launch-kit/archive.mjs';
import {bingoLines, readBingo} from '../src/lib/bingo-board.ts';
import {bingoPack} from '../src/lib/bingo-pack.ts';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const phrases=Array.from({length:24},(_,i)=>('Item '+i+' <img src=x>').padEnd(42,'W'));
assert.throws(()=>bingoPack(phrases,13));
assert.throws(()=>bingoPack(phrases,2,()=>0));
for(const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]){
 const browser=await engine.launch();
 try {
  const p=await browser.newPage({viewport:{width,height:880},isMobile:width<500,hasTouch:width<500});
  p.setDefaultTimeout(15000);
  await p.goto(process.argv[2]+'/share/experiences/tech-bingo');
  await p.click('.experience-custom summary');
  await p.fill('[data-custom]',phrases.join('\n'));
  await p.click('[data-custom-form] button');
  await p.click('[data-tile="0"]');
  await p.click('[data-bingo-files] summary');
  await p.selectOption('[data-bingo-count]','12');
  if(process.env.REVIEW)await p.locator('[data-bingo-files]').screenshot({path:process.env.REVIEW+width+'.png'});
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-bingo-group]')]);
  const files=unzip(new Uint8Array(await readFile(await d.path())));
  assert.equal(files.size,13);
  assert.equal(await p.getAttribute('[data-tile="0"]','aria-pressed'),'true');
  const sheet=await browser.newPage();
  await sheet.setContent(new TextDecoder().decode(files.get('boards.html')));
  assert.equal(await sheet.locator('img,script').count(),0);
  const lines=new Set();
  for(let i=1;i<=12;i++){
    const data=readBingo(new TextDecoder().decode(files.get('board-'+String(i).padStart(2,'0')+'.json')));
    assert.equal(data.marks,undefined);
    assert.deepEqual(new Set(data.phrases),new Set(phrases));
    assert.deepEqual(await sheet.locator('section').nth(i-1).locator('span').allTextContents(),data.phrases);
    data.phrases.splice(12,0,'Free space');
    for(const row of bingoLines)lines.add(JSON.stringify(row.map(index=>data.phrases[index]).sort()));
  }
  assert.equal(lines.size,144);
  if(engine===chromium && process.env.REVIEW && width===1440)for(const format of ['A4','Letter'])await sheet.pdf({format,path:process.env.REVIEW+format+'.pdf'});
  console.log(width,'12 printable and editable boards, 144 distinct lines, marks preserved');
 }finally{await browser.close()}
}
