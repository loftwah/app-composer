import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectCatalogue,recipe} from '../lib/get-ready/inspect.mjs';
const now=Date.parse('2026-12-20T00:00:00Z');
const checkedAt=new Date(now).toISOString();
const base={version:'composer.models-dev-summary/1',source:{id:'models.dev',url:'https://models.dev/api.json',adapter:'models-dev-adapter/1'},recipe:{id:recipe.id,version:recipe.version},operator:{mode:'live',selectedProviders:[{id:'openai',retainedModels:3}]},freshness:{state:'fresh',checkedAt,retained:true},lastAttempt:{outcome:'unchanged',at:checkedAt}};
const read=(value,at=now)=>inspectCatalogue(JSON.stringify(value),at);
test('catalogue age advances offline without approving any model',()=>{
 assert.match(read(base),/3 models/);
 assert.match(read(base,now+49*3600000),/older than 48 hours/);
 assert.match(read({...base,operator:{...base.operator,mode:'fixture'}}),/Practice/);
 assert.match(read({...base,recipe:{id:'other',version:2}}),/different recipe/);
 assert.match(read({...base,lastAttempt:{...base.lastAttempt,outcome:'deferred'}}),/failed/);
});
test('reject future dates, arbitrary provider text and unexpected sources',()=>{
 assert.throws(()=>read(base,now-1));
 assert.throws(()=>read({...base,source:{...base.source,url:'https://example.com'}}));
 assert.throws(()=>read({...base,operator:{...base.operator,selectedProviders:[{id:'<img>',retainedModels:1}]}}));
 assert.throws(()=>read({...base,operator:{...base.operator,selectedProviders:[{id:'openai',retainedModels:-1}]}}));
});

test('portable command accepts a bounded summary larger than a platform observation',async t=>{
 const {mkdtempSync,writeFileSync,rmSync}=await import('node:fs');
 const {execFileSync}=await import('node:child_process');
 const {tmpdir}=await import('node:os');
 const dir=mkdtempSync(tmpdir()+'/catalogue-');
 t.after(()=>rmSync(dir,{force:true,recursive:true}));
 const data=JSON.stringify({...base,note:'x'.repeat(70000)});
 writeFileSync(dir+'/summary.json',data);
 const actual=execFileSync(process.execPath,['lib/get-ready/cli.mjs','--inspect-catalogue',dir+'/summary.json'],{encoding:'utf8'});
 assert.equal(actual.trim(),inspectCatalogue(data));
});
