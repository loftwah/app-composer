// Optional read-only capability. No SDK retries, session writes or inference.
import {ReadinessFailure,runReadinessCheck} from './check.mjs';

const recipes={
 huggingface:{
  env:'HF_TOKEN',
  ids:/^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/,
  headers:key=>({Authorization:'Bearer '+key}),
  docs:'https://huggingface.co/docs/huggingface_hub/quick-start#authentication',
 },
 fal:{
  env:'FAL_AI_API_KEY',prefix:'https://api.fal.ai/v1/models/pricing?endpoint_id=',
  ids:/^fal-ai\/[a-z0-9._-]+(?:\/[a-z0-9._-]+)*$/,
  headers:key=>({Authorization:'Key '+key}),
  docs:'https://fal.ai/docs/platform-apis/v1/models/pricing',
 },
 openai:{
  env:'OPENAI_API_KEY', prefix:'https://api.openai.com/v1/models/',
  ids:/^(?:gpt-|o[1-9]|text-embedding-)[a-z0-9._-]*$/,
  headers:key=>({Authorization:'Bearer '+key}), kind:'object',
  docs:'https://developers.openai.com/api/reference/resources/models/methods/retrieve/',
 },
 anthropic:{
  env:'ANTHROPIC_API_KEY', prefix:'https://api.anthropic.com/v1/models/',
  ids:/^claude-[a-z0-9._-]+$/,
  headers:key=>({'x-api-key':key,'anthropic-version':'2026-10-21'}),kind:'type',
  docs:'https://platform.claude.com/docs/en/api/models/retrieve',
 },
};

async function readRecord(response){
 const reader=response.body?.getReader();
 if(!reader)throw new ReadinessFailure('response');
 const bytes=new Uint8Array(65536);
 let used=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   if(used+value.length>bytes.length)throw new ReadinessFailure('response');
   bytes.set(value,used);
   used+=value.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0,used)));
 }finally{await reader.cancel().catch(()=>{});}
}

export async function checkModelAccess(provider,model,env=process.env,request=fetch){
 if(typeof provider!=='string'||!Object.hasOwn(recipes,provider))throw Error('Unsupported provider');
 const spec=recipes[provider],key=env[spec.env];
 if(typeof model!=='string'||model.length>128||!spec.ids.test(model)||model.includes('..')||
    (key&&model.includes(key)))throw Error('Choose a public model ID');
 let guidance;
 const check=await runReadinessCheck({checks:{}},{
  id:'model',label:provider==='huggingface'?'Model file read access':provider==='fal'?'Active endpoint and account pricing':'Model metadata access',
  action:'Bind '+spec.env+' from your secret store in this session. Keep it out of commands and chat.',
  authenticationAction:'Replace the rejected key in your secret store and repeat this check.',
  permissionAction:'Check model read permission in the selected project.',
  async verify(){
   if(!key||!/^[!-~]{1,8192}$/.test(key))throw new ReadinessFailure('configuration');
   if(provider==='huggingface'){
    // A public file can resolve anonymously. Establish the session separately
    // and never follow a signed download URL or include it in the receipt.
    const call=async(path,method='GET')=>{
     let res;
     try{
      res=await request('https://huggingface.co'+path,{method,headers:spec.headers(key),
       redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
     }catch{throw new ReadinessFailure('unavailable');}
     if(res.status===200||(method==='HEAD'&&res.status===302))return res;
     await res.body?.cancel().catch(()=>{});
     if(res.status===401)throw new ReadinessFailure('authentication');
     if(res.status===429||res.status>=500)throw new ReadinessFailure('unavailable');
     guidance='Check repository access and choose a public model with a single model.safetensors file.';
     throw new ReadinessFailure('permission');
    };
    const account=await readRecord(await call('/api/whoami-v2'));
    if(account?.type!=='user'||!account.id)throw new ReadinessFailure('response');
    const repo='/api/models/'+model;
    const metadata=await readRecord(await call(repo+'?expand[]=sha&expand[]=private'));
    if(metadata?.id!==model||metadata.private!==false||typeof metadata.sha!=='string'||
       !/^[a-f0-9]{40}$/.test(metadata.sha))throw new ReadinessFailure('response');
    const auth=await call(repo+'/auth-check');
    await auth.body?.cancel();
    const file=await call('/'+model+'/resolve/'+metadata.sha+'/model.safetensors','HEAD');
    const bytes=Number(file.headers.get(file.status===302?'x-linked-size':'content-length'));
    if(file.headers.get('x-repo-commit')!==metadata.sha||!Number.isSafeInteger(bytes)||bytes<=0||
       (file.status===302&&!file.headers.get('location')?.startsWith('https://')))
     throw new ReadinessFailure('response');
    return {model,revision:metadata.sha,file:'model.safetensors',bytes};
   }
   let response;
   try{
    response=await request(spec.prefix+encodeURIComponent(model),{method:'GET',redirect:'error',headers:spec.headers(key),
     signal:AbortSignal.timeout(10000),cache:'no-store'});
   }catch{throw new ReadinessFailure('unavailable');}
   if(response.status!==200){
    await response.body?.cancel().catch(()=>{});
    const status=response.status;
    if(status===401)throw new ReadinessFailure('authentication');
    if(status===403)throw new ReadinessFailure('permission');
    if(status===404)guidance='Check the exact model ID and whether this project can access it.';
    if(status===402)guidance='Review billing for this project before trying again.';
    if(status===429)guidance='Check your quota and rate limits. Wait before retrying.';
    throw new ReadinessFailure(status===429||status>=500?'unavailable':'permission');
   }
   const record=await readRecord(response);
   if(provider==='fal'){
    const price=record?.prices?.length===1&&record.prices[0];
    if(!price||price.endpoint_id!==model||!Number.isFinite(price.unit_price)||price.unit_price<0||
       !/^[A-Z]{3}$/.test(price.currency)||typeof price.unit!=='string'||!/^[a-zA-Z0-9 ./_-]{1,64}$/.test(price.unit)||
       price.unit.includes(key))throw new ReadinessFailure('response');
    const catalogue=await request('https://api.fal.ai/v1/models?endpoint_id='+encodeURIComponent(model),
     {method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});
    if(catalogue.status!==200)throw new ReadinessFailure('unavailable');
    const {models}=await readRecord(catalogue);
    if(models?.length!==1||models[0]?.endpoint_id!==model||models[0]?.metadata?.status!=='active'){
     guidance='Choose an active endpoint from the fal catalogue.';
     throw new ReadinessFailure('response');
    }
    return {model,unit:price.unit,currency:price.currency,unitPrice:price.unit_price};
   }
   if(!record||record.id!==model||record[spec.kind]!=='model'||
      (record.shutdown_date!=null&&!(Date.parse(record.shutdown_date)>Date.now())))throw new ReadinessFailure('response');
   return {model};
  }
 },async()=>{});
 if(guidance)check.action=guidance;
 return {...check,provider,recipeVersion:1,source:spec.docs,inferenceTested:false,billingChecked:false};
}
