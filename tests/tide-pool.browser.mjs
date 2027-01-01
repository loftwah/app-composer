import {loadPlaywright} from '../scripts/lib/playwright.mjs'
const {chromium,webkit}=await loadPlaywright()
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
const [url,tag]=process.argv.slice(2);
assert(url && tag,'Provide a local index.html or public origin and a screenshot prefix')
for(const [e,w] of [[chromium,320],[webkit,390],[chromium,1366]]){
 const b=await e.launch()
 try{
 const p=await b.newPage({viewport:{width:w,height:880},offline:url.endsWith('.html'),reducedMotion:'reduce'})
 p.setDefaultTimeout(45000)
 const errors=[];p.on('pageerror',e=>errors.push(e.message))
 await p.goto(url.endsWith('.html')?pathToFileURL(url).href:url+'/share/tide-pool',{waitUntil:'domcontentloaded'})
 // A missing scene key must not disable the remaining bundled controls.
 await p.locator('[data-pool=transit]').evaluate(button=>{
   const scene=button.dataset.pool
   button.dataset.pool='unavailable'
   button.click()
   button.dataset.pool=scene
 })
 assert(await p.locator('[data-pool=limpet]').isEnabled())
 await p.click('[data-pool=limpet]')
 await p.locator('#pool-time').fill('2.5')
 await p.locator('#pool-light').fill('75')
 await p.locator('#pool-seed').fill('48')
 const snap=async()=>p.locator('canvas#pool-view').evaluate(c=>c.toDataURL())
 const original=await snap()
 await p.click('[data-pool=satin]')
 assert.notEqual(await snap(),original)
 await p.click('[data-pool=limpet]')
 assert.equal(await snap(),original)
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 await p.screenshot({path:tag+w+'.png'})
 await p.click('#pool-loop')
 await p.locator('#pool-poster').waitFor({state:'visible'})
 await p.getByText('Cancel export',{exact:true}).click()
 await p.waitForFunction(()=>document.querySelector('#pool-status').textContent.includes('cancelled'))
 assert.equal(await snap(),original)
 await p.click('#pool-loop')
 const download=p.waitForEvent('download')
 await p.locator('#pool-status a').click()
 const file=await download
 assert.equal(file.suggestedFilename(),'limpet-48-75-2.5-loop.png')
 await file.saveAs(tag+w+'-loop.png')
 const buf=readFileSync(await file.path())
 let n=0,seq=0;
 for(let i=8;i<buf.length;){
  const type=buf.toString('ascii',i+4,i+8),len=buf.readUInt32BE(i)
  if(type==='fcTL'){assert.equal(buf.readUInt32BE(i+8),seq++);assert.equal(buf.readUInt16BE(i+30),12)}
  if(type==='fdAT')assert.equal(buf.readUInt32BE(i+8),seq++)
  if(type==='fdAT'||type==='IDAT'){assert.equal(inflateSync(buf.subarray(i+(type==='IDAT'?8:12),i+8+len)).length,252*1441);n++}
  i+=12+len
 }
 assert.equal(n,72)
 assert.equal(await snap(),original)
 if(w===320){
  // A refused export canvas must leave the selected frame editable.
  await p.evaluate(()=>{
   const original=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    if (type==='2d' && !this.isConnected) return null
    return original.call(this,type,...args)
   }
  })
  await p.click('#pool-loop')
  await p.getByText('Could not make the loop. Try saving a still.',{exact:true}).waitFor()
  assert.equal(await snap(),original)
  assert(await p.locator('#pool-seed').isEnabled())
  await p.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...args){
    return type==='webgl2'?null:original.call(this,type,...args)
   }
  })
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('#pool-status').filter({hasText:'Showing a still'}).waitFor()
  assert(await p.locator('#pool-still').isVisible())
  assert(await p.locator('#pool-play').isDisabled())
 }
 assert.deepEqual(errors,[])
 console.log(w,file.suggestedFilename(),n,buf.length,'settings, cancel, restore passed')
 }finally{await b.close()}
}
