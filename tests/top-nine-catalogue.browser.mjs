import assert from 'node:assert/strict';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const urls=['https://books.apple.com/us/book/a-wizard-of-earthsea/id1602695834','https://apps.apple.com/au/app/obsidian-connected-notes/id1557175442','https://www.wikidata.org/wiki/Q60834962'];
const bad='Unverified\t\thttps://example.test/item';
const input=['Earthsea','Obsidian','Third pick'].map((item,i)=>item+'\t\t'+urls[i]+'?uo=4').concat(bad).join('\n');
for(const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]) {
 const b=await engine.launch();
 try {
  const p=await b.newPage({viewport:{width,height:870},isMobile:width<500,hasTouch:width<500});
  p.setDefaultTimeout(10000);
  const requests=[];
  p.on('request',r=>{if(/apple\.com|wikidata\.org|example\.test/.test(new URL(r.url()).hostname))requests.push(r.url())});
  await p.goto(process.argv[2]+'/top-nine');
  await p.locator('[data-nine-preview]').waitFor();
  await p.click('[data-nine-paste-shortcut]');
  const box=p.locator('[data-list-text]');
  // Drafting a list or search term must leave the live board alone.
  const preview=p.locator('[data-nine-preview]');
  await preview.evaluate(board=>{
    const changes=new MutationObserver(()=>{ board.dataset.changed='yes'; changes.disconnect(); });
    changes.observe(board,{subtree:true,childList:true,characterData:true});
  });
  await box.fill(input);
  await p.locator('[data-music-query]').evaluate(query=>{
    query.value='Example';
    query.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.equal(await preview.getAttribute('data-changed'),null);
  await p.click('[data-list-fill]');
  assert.equal(await box.inputValue(),bad);
  assert.equal(await preview.getAttribute('data-changed'),'yes');
  assert.deepEqual(await p.locator('[data-music-linked] a').evaluateAll(links=>links.map(a=>a.href)),urls);
  assert.match(await p.innerText('[data-list-status]'),/3 catalogue links/);
  await p.click('[data-nine-edit-slot="1"]');
  await p.locator('[data-object]').nth(1).fill('Edited pick');
  if(!await p.isVisible('[data-list-undo]')) await p.click('[data-nine-paste-shortcut]');
  await p.click('[data-list-undo]');
  assert.equal(await p.locator('[data-object]').nth(1).inputValue(),'Edited pick');
  assert.equal(await box.inputValue(),input.split('\n').filter((_,i)=>i!==1).join('\n'));
  assert.deepEqual(requests,[]);
  console.log(width,'three catalogue links, no provider requests, malformed row retained, later edit survived undo');
 }finally{await b.close()}
}
