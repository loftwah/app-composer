import test from 'node:test';
import assert from 'node:assert/strict';
import {checkModelAccess} from '../lib/get-ready/provider.mjs';
const env={OPENAI_API_KEY:'test-only-value',ANTHROPIC_API_KEY:'test-only-other'};
const model='gpt-5.4-mini';
test('optional model lookup never chooses a credential or destination from input',async()=>{
 let calls=0;
 const request=async(url,opts)=>{
  calls++;
  assert.equal(url,'https://api.openai.com/v1/models/'+model);
  assert.equal(opts.redirect,'error');
  assert.equal(opts.headers.Authorization,'Bearer '+env.OPENAI_API_KEY);
  return Response.json({id:model,object:'model',extra:'test-only-value'});
 };
 for(const id of ['../secret','../gpt-x','gpt-1?query','sk-secret','gpt-'+env.OPENAI_API_KEY]){
  await assert.rejects(()=>checkModelAccess('openai',id,env,request));
 }
 await assert.rejects(()=>checkModelAccess('constructor',model,env,request));
 const missing=await checkModelAccess('openai',model,{},request);
 assert.equal(missing.issue.code,'configuration');
 const ok=await checkModelAccess('openai',model,env,request);
 assert.equal(ok.state,'verified');
 assert.equal(ok.inferenceTested,false);
 assert.equal(calls,1);
 assert(!JSON.stringify(ok).includes('test-only'));
});
test('second provider uses its own headers and exact identity',async()=>{
 const id='claude-example';
 const result=await checkModelAccess('anthropic',id,env,async(url,opts)=>{
  assert.equal(url,'https://api.anthropic.com/v1/models/'+id);
  assert.equal(opts.headers['x-api-key'],env.ANTHROPIC_API_KEY);
  assert(!opts.headers.Authorization);
  return Response.json({type:'model',id});
 });
 assert.equal(result.state,'verified');
});
test('failures explain the next action and never output provider text',async()=>{
 for(const [code,hint] of [[401,/replace/i],[403,/permission/i],[404,/model/i],[429,/quota/i],[402,/billing/i],[503,/retry/i]]){
  const out=await checkModelAccess('openai',model,env,async()=>new Response('test-only-value',{status:code}));
  assert.notEqual(out.state,'verified');
  assert.match(out.action,hint);
  assert(!JSON.stringify(out).includes('test-only'));
 }
 for(const body of [{id:'other',object:'model'},{id:model,object:'model',shutdown_date:'2020-01-01'},null]){
  const out=await checkModelAccess('openai',model,env,async()=>Response.json(body));
  assert.notEqual(out.state,'verified');
 }
});
test('price needs authenticated matching quote and independently active public endpoint',async()=>{
 const id='fal-ai/flux/dev', credentials={FAL_AI_API_KEY:'test-only-value'};
 for(const [endpoint,status,expected] of [[id,'active',true],[id,'deprecated',false],['other','active',false]]){
  const out=await checkModelAccess('fal',id,credentials,async(url,options)=>{
   assert.equal(options.method,'GET');
   assert.equal(options.redirect,'error');
   if(url==='https://api.fal.ai/v1/models/pricing?endpoint_id=fal-ai%2Fflux%2Fdev'){
    assert.equal(options.headers.Authorization,'Key '+credentials.FAL_AI_API_KEY);
    return Response.json({prices:[{endpoint_id:endpoint,unit_price:0.01,currency:'USD',unit:'megapixels'}]});
   }
   assert.equal(url,'https://api.fal.ai/v1/models?endpoint_id=fal-ai%2Fflux%2Fdev');
   assert(!options.headers);
   return Response.json({models:[{endpoint_id:id,metadata:{status}}]});
  });
  assert.equal(out.state==='verified',expected);
  if(expected)assert.equal(out.evidence.unitPrice,0.01);
  assert(!JSON.stringify(out).includes('test-only'));
 }
});
import {catalogueChoices} from '../lib/get-ready/inspect.mjs';
test('only current stable public IDs can appear in command hints',()=>{
 const at=new Date().toISOString();
 const models=[model,'gpt-$(id)','gpt-x\n','gpt-x;id','gpt-x|cat','gpt-..'].map(id=>({id,status:'stable'}));
 const report={version:'composer.models-dev-summary/1',source:{id:'models.dev',url:'https://models.dev/api.json',adapter:'models-dev-adapter/1'},
 operator:{mode:'live',selectedProviders:[{id:'openai',retainedModels:models.length}]},selected:[{id:'openai',models}],
 freshness:{checkedAt:at,state:'fresh',retained:true},lastAttempt:{at,outcome:'changed'}};
 assert.deepEqual(catalogueChoices(JSON.stringify(report)).map(x=>x.value),['openai '+model]);
 assert.deepEqual(catalogueChoices(JSON.stringify(report),Date.now()+49*3600000),[]);
 report.operator.mode='fixture';
 assert.deepEqual(catalogueChoices(JSON.stringify(report)),[]);
});

test('Hub session, repository and pinned weight must all pass without downloading or retaining identity',async()=>{
 const token='fixture-only-token', id='example/model', sha='a'.repeat(40);
 for(const mode of ['success','missing','rejected','denied','private','mismatch','not-found','wrong-revision','empty','redirect','quota']){
  const calls=[];
  const result=await checkModelAccess('huggingface',id,mode==='missing'?{}:{HF_TOKEN:token},async(url,options)=>{
   calls.push([url,options.method,options.redirect,options.headers.Authorization]);
   if(url.endsWith('whoami-v2'))return mode==='rejected'?new Response('',{status:401}):
      Response.json({type:'user',id:'personal-fixture',email:'private-fixture'});
   if(url.includes('expand'))return Response.json({id:mode==='mismatch'?'other':id,private:mode==='private',sha});
   if(url.endsWith('auth-check'))return new Response('OK',{status:mode==='denied'?403:mode==='quota'?429:200});
   return new Response(null,{status:mode==='not-found'?404:302,headers:{
     'x-linked-size':mode==='empty'?'0':'599','x-repo-commit':mode==='wrong-revision'?'b'.repeat(40):sha,
     location:mode==='redirect'?'':'https://example.test/private-fixture'}});
  });
  assert.equal(result.state==='verified',mode==='success',mode);
  assert.doesNotMatch(JSON.stringify(result),/personal-fixture|private-fixture|fixture-only-token/);
  assert(calls.every(([url,,redirect,auth])=>url.startsWith('https://huggingface.co/')&&redirect==='manual'&&auth==='Bearer '+token));
  if(mode==='success'){
   assert.equal(calls.length,4);
   assert.deepEqual(calls[3].slice(0,2),['https://huggingface.co/'+id+'/resolve/'+sha+'/model.safetensors','HEAD']);
   assert.equal(result.evidence.bytes,599);
  }else assert.ok(result.action);
  if(mode==='missing')assert.equal(calls.length,0);
  if(mode==='denied')assert.equal(calls.length,3);
 }
 for(const name of ['../x','org/model?token','org/path/extra','x/%2f'])await assert.rejects(checkModelAccess('huggingface',name,{}));
});
