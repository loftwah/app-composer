import assert from "node:assert/strict";
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
const origin=process.argv[2]||'http://127.0.0.1:4521'
for(const [engine,width] of [[chromium,1440],[webkit,390],[chromium,320]]){
 const b=await engine.launch()
 try{
 const p=await b.newPage({viewport:{width,height:860},isMobile:width<500,hasTouch:width<500})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(origin+'/apps')
 await p.locator('main a[href="/play"]').click()
 await p.waitForURL(origin+'/play',{timeout:7500})
 const cards=p.locator('[data-play]')
 assert.equal(await cards.count(),16)
 assert.equal(await cards.nth(0).getAttribute('href'),'/top-nine')
 assert.equal(await cards.nth(1).getAttribute('href'),'https://spin.loftwah.com/')
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await cards.evaluateAll(nodes=>Promise.all(nodes.map(a=>{const i=a.querySelector('img'); i.loading='eager';return i.decode()})))
 if(width===1440){
 const links=await cards.evaluateAll(nodes=>nodes.map(a=>a.href))
 assert.equal(new Set(links).size,16)
 for (const href of links) {const res=await p.request.get(href);assert.equal(res.status(),200,href);await res.dispose()}
 }
 const starters=p.locator('.featured nav a')
 assert.deepEqual(await starters.evaluateAll(links=>links.map(link=>link.getAttribute('href'))),[
   '/top-nine#album','/top-nine#game','/top-nine#book','/top-nine#film',
   ...['fast-food','retro-games','album-pick'].map(id=>'https://spin.loftwah.com/?preset='+id)
 ])
 const index=width===390?1:width===320?2:3
 await starters.nth(index).click()
 await p.locator('[data-nine-preview]').waitFor({timeout:8000})
 assert.equal(await p.inputValue('[data-exhibition-title]'),['','Nine games that made me','Books I wish I could reread for the first time','Films I still think about'][index])
 await p.locator('[data-nine-edit-slot="0"]').click()
 assert.equal(await p.locator('[data-music-kind][aria-pressed="true"]').getAttribute('data-music-kind'),['','game','book','film'][index])
 await p.goBack()
 await cards.first().click()
 await p.locator('[data-nine-preview]').waitFor({timeout:8000})
 assert.equal(await p.locator('.nine-identity a[href="/play"]').count(),1)
 await p.goto(origin.includes('127.0.0.1')?origin+'/spin':'https://spin.loftwah.com/')
 await p.locator('.site-menu summary').click({timeout:8000})
 for(const target of ['/play','/top-nine'])assert(await p.locator('.spin-menu-links a[href$="'+target+'"]').isVisible())
 assert.deepEqual(errors,[])
 console.log(width,'16 activities, themed boards, images and return links passed')
 }finally{await b.close()}
}
