// MIT. Copied with attribution by independent mini-apps; no customer runtime dependency.
/** @param {Request} request @param {string} path @param {string} app @param {string} revision */
export function health(request,path,app,revision){
 if(new URL(request.url).pathname!==path)return null;
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 return new Response(request.method==='HEAD'?null:JSON.stringify({status:'up',check:'liveness',app,revision}),{headers});
}
/** @type {Map<string, string>} */
const cappedEndpoints=new Map();
// Manual verification uses the same exclusion as automation. Same-origin
// descendants (notably form POSTs and Open beacons) inherit the referring page.
/** @param {Request} request */
export function verificationRequest(request){
 if(request.headers.get('X-Composer-Verification')==='1')return true;
 const current=new URL(request.url);
 /** @param {URL} url */
 const excluded=url=>url.searchParams.getAll('analytics').includes('off')||url.searchParams.getAll('qa').includes('1');
 if(excluded(current))return true;
 try{const referrer=new URL(request.headers.get('Referer')??'');return referrer.origin===current.origin&&excluded(referrer);}catch{return false;}
}
/** @param {import('./publisher.mjs').PublisherEnv} env @param {{waitUntil(promise:Promise<unknown>):void}|undefined} context @param {Request} request @param {string} event */
export function publish(env,context,request,event,send=fetch){
 // The header suppresses synthetic release probes; it grants no access.
 if(verificationRequest(request)||!env.USAGE_ENDPOINT||!env.USAGE_TOKEN||!context)return;
 let target;try{target=new URL(env.USAGE_ENDPOINT);if(target.protocol!=='https:'||target.username||target.password||target.search||target.hash)return;}catch{return;}
 const day=new Date().toISOString().slice(0,10);for(const [key,date]of cappedEndpoints)if(date!==day)cappedEndpoints.delete(key);
 const key=target.href+':'+event;if(cappedEndpoints.has(key))return;
 context.waitUntil((async()=>{try{
  const response=await send(target.href,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.USAGE_TOKEN},body:JSON.stringify({contract:1,event}),redirect:'manual',signal:AbortSignal.timeout(1500)});
  if(response.headers.get('X-Usage-Limit')==='reached')cappedEndpoints.set(key,day);
  await response.body?.cancel();
 }catch{/* Optional counts never interrupt the app. No retries or request-body logging. */}})());
}
/** @param {Request} request @param {Response} response */
export function pageEvent(request,response,base=''){
 if(verificationRequest(request))return null;
 if(request.method!=='GET'||response.status!==200||!response.headers.get('Content-Type')?.startsWith('text/html'))return null;
 const path=new URL(request.url).pathname;
 if(path===base+'/'||path===base)return 'app_open';
 if(base.includes('guestbook')||!base){if(/^\/item\/[a-f0-9-]{36}$/.test(path.slice(base.length)))return 'item_open';}
 return null;
}

// Receipt means a new committed pending record, never publication or a unique visitor.
/** @param {Request} request @param {Response} response */
export function postcardReceiptEvent(request,response,base=''){
 if(verificationRequest(request))return null;
 if(request.method!=='POST'||response.status!==201||response.headers.get('Content-Type')?.split(';')[0]!=='application/json')return null;
 return new URL(request.url).pathname===base+'/api/guest-postcard'?'postcard_received':null;
}
