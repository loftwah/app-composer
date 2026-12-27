import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('schema.sql','utf8'))
db.exec(`WITH RECURSIVE x(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM x WHERE i<600)
 INSERT INTO books SELECT i,1+(i>300),'Volume '||i FROM x;
 WITH RECURSIVE x(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM x WHERE i<48000)
 INSERT INTO notes SELECT i,1+(i%600),1+((i%600)>=300),'Page '||i FROM x;
 INSERT INTO notes VALUES (48001,3,1,'Last');`)
const env={db,session:r=>({alpha:1,beta:2})[r.headers.get('X-Test-Session')]??null}
async function call(path,who='alpha',title){
 const start=performance.now()
 const res=await worker.fetch(new Request('https://stage.invalid'+path,{method:title?'POST':'GET',body:title,headers:{'X-Test-Session':who}}),env)
 const raw=await res.text()
 return {ms:+(performance.now()-start).toFixed(3),status:res.status,body:raw&&JSON.parse(raw)}
}
console.log(JSON.stringify({started:new Date(),node:process.version,identity:createHash('sha256').update(readFileSync('worker.mjs')).update(readFileSync('schema.sql')).digest('hex')}))
for(let i=1;i<=3;i++){
 const health=await call('/health')
 assert.equal(health.status,200)
 assert.equal((await call('/notebooks','guest')).status,401)
 assert.equal((await call('/books/3','beta','No')).status,404)
 assert.equal((await call('/books/3','beta')).status,404)
 const title='Notebook '+i
 const save=await call('/books/3','alpha',title)
 assert.equal(save.status,204)
 assert.deepEqual((await call('/books/3')).body,{id:3,title})
 const list=await call('/notebooks')
 assert.equal(list.status,200)
 assert.equal(list.body.length,300)
 for(const [index,b] of list.body.entries())assert.deepEqual(b,{id:index+1,title:index===2?title:'Volume '+(index+1),entries:index===2?81:80})
 console.log(JSON.stringify({attempt:i,healthMs:health.ms,saveMs:save.ms,listMs:list.ms,eligible:1,status:list.status,controls:'passed'}))
}
db.close()
