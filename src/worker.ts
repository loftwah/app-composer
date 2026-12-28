import { runScheduledMaintenance } from "./lib/maintenance-task.ts";
import {runScheduledCI} from "./lib/watch-ci-workflow.ts";
import type {D1Database,RateLimit,ExecutionContext,ScheduledController} from '@cloudflare/workers-types';
import handler, { createScheduledHandler, PluginBridge } from '@emdash-cms/cloudflare/worker';
import {protectAdministration,type AccessRuntime} from './lib/access-boundary.mjs';
import {collect,record,purge,composedApps,events} from '../lib/usage/index.mjs';
import {health,pageEvent,postcardReceiptEvent} from '../lib/usage/publisher.mjs';
import {usageSummary} from './lib/usage';
import {collectResourceAction,resourceActionSummary,purgeResourceActions} from './lib/resource-actions';
import {portfolioWindow,portfolioSummary} from '../lib/usage/portfolio.mjs';
import build from './lib/build.json';
import {archivePath,archiveResponse} from "./lib/spin-archive.mjs";
import spinRecords from "./lib/spin-share-20261127.json" with {type:"json"};
import {publicFilmAsset} from './lib/public-film-assets';
import {purgeExpiredSpins} from './lib/spin-session.ts';
import {purgePrivateOutcomes} from './lib/private-outcome-events';
import {mountedBuilderNavigation} from './lib/mounted-builder-navigation';
import {builderNavigationRedirect} from './lib/builder-context.mjs';
import {publicAgentSearch} from './lib/public-agent-search.mjs';
import {printsDomainRequest} from './lib/prints-site.mjs';
import {spinDomainRequest} from './lib/spin-site.mjs';
import {printsFieldKitAsset} from './lib/prints-downloads.mjs';
import {academyRedirect,publicPageRedirect} from './lib/public-pages.mjs';
import {maestroHostnameRequest} from './lib/maestro-hostname.mjs';
import {runScheduledBlueskyObservations} from './lib/bluesky-observations.ts';
import {collectProjectChecks,purgeProjectChecks} from './lib/project-monitors.ts';
import {purgeQuestions} from './lib/questions-store.ts';
import {runScheduledOpportunityChecks} from './lib/opportunity-checks.ts';
import {runScheduledInboxReviews} from './lib/inbox-review-schedule.ts';
import {runScheduledPluginTrustWatch} from './lib/plugin-trust-watch-run.ts';
import {pluginTrustSnapshot} from './lib/plugin-trust-contract.ts';
import {currentObservation} from './lib/plugin-trust-baseline.ts';
type Runtime=AccessRuntime & {DB:D1Database;PUBLIC_ORIGIN:string;USAGE_TOKENS?:string;USAGE_LIMIT?:RateLimit;ASSETS?:{fetch(request:Request):Promise<Response>}};
// The same composed route list scopes the public comparison, so a recorded
// composed count cannot outlive the route that produced it.
const mountedAppRoute=new RegExp(`^/(${composedApps.join('|')})(?:/|$)`);
// The publisher event map is the one list of apps that may post counts.
const usageRoute=new RegExp(`^/api/usage/(${Object.keys(events).join('|')})$`);
export { PluginBridge };
const guardedFetch=async(request:Request,runtime:Runtime,context:ExecutionContext):Promise<Response>=>{
 const retiredAcademy=academyRedirect(request);if(retiredAcademy)return retiredAcademy;
 const maestroRequest=await maestroHostnameRequest(request,runtime.PUBLIC_ORIGIN);
 if(maestroRequest instanceof Response)return maestroRequest;
 if(maestroRequest instanceof Request)return handler.fetch!(maestroRequest as unknown as typeof request,runtime,context);
 const spinRequest=spinDomainRequest(request);
 if(spinRequest instanceof Response)return spinRequest;
 if(spinRequest instanceof Request)return handler.fetch!(spinRequest as unknown as typeof request,runtime,context);
 const fieldKit=await printsFieldKitAsset(request,runtime,context);if(fieldKit)return fieldKit;
 const search=await publicAgentSearch(request);if(search)return search;
 const printsRequest=printsDomainRequest(request);
 if(printsRequest instanceof Response)return printsRequest;
 if(printsRequest instanceof Request)return handler.fetch!(printsRequest as unknown as typeof request,runtime,context);
 const rejection=await protectAdministration(request as unknown as Request,runtime as AccessRuntime);
 if(rejection)return rejection;
 const canonicalRedirect=publicPageRedirect(request);if(canonicalRedirect)return canonicalRedirect;
 if(new URL(request.url).pathname===archivePath)return archiveResponse(request,runtime.ASSETS,spinRecords);
 const film=await publicFilmAsset(request,runtime.ASSETS,undefined,context);if(film)return film;
 const navigation=builderNavigationRedirect(request);if(navigation)return navigation;
 const path=new URL(request.url).pathname;
 const probe=health(request,'/healthz','app-composer',build.commit);if(probe)return probe;
 if(path==='/api/resource-actions')return collectResourceAction(request,runtime);
 if(path==='/api/resource-summary')return resourceActionSummary(request,runtime);
 if(path==='/api/portfolio-analytics'){
  if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
  const now=new Date();const params=new URL(request.url).searchParams;let period;try{period=portfolioWindow(params,now);}catch{return Response.json({error:'invalid_parameters'},{status:400,headers:{'Cache-Control':'no-store'}});}
  const surface=['standalone','composed'].includes(params.get('surface')??'')?params.get('surface') as 'standalone'|'composed':'all';
  try{return Response.json(await portfolioSummary(runtime.DB,period,now,build.commit,surface),{headers:{'Cache-Control':'public,max-age=60,s-maxage=300','X-Content-Type-Options':'nosniff'}});}catch{return Response.json({error:'reporting_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
 }
 const ingest=path.match(usageRoute);if(ingest)return collect(request,runtime,ingest[1]);
 if(path==='/api/usage'){if(request.method!=='GET')return new Response(null,{status:405});try{return Response.json(await usageSummary(runtime.DB,new URL(request.url).searchParams,runtime.PUBLIC_ORIGIN),{headers:{'Cache-Control':'public,max-age=60','X-Content-Type-Options':'nosniff'}});}catch{return Response.json({error:'Counts temporarily unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}});}}
 const response=await handler.fetch!(request,runtime,context);
 const app=path.match(mountedAppRoute)?.[1];
 if(app&&request.headers.get('X-Composer-Verification')!=='1'){const event=(app==='guestbook'?postcardReceiptEvent(request,response,'/'+app):null)??pageEvent(request,response,'/'+app);if(event)context.waitUntil((async()=>{if(runtime.USAGE_LIMIT&&(await runtime.USAGE_LIMIT.limit({key:app+':'+event})).success)await record(runtime.DB,app,event,'composed');})().catch(()=>{}));}
 return mountedBuilderNavigation(request,response);
};
const cmsScheduled=createScheduledHandler();
export default {...handler,fetch:guardedFetch,scheduled:async(controller:ScheduledController,runtime:Runtime,context:ExecutionContext)=>{
 const date=new Date(controller.scheduledTime);
 if(runtime.PUBLIC_ORIGIN==='https://composer.loftwah.com')context.waitUntil(runScheduledMaintenance(runtime.DB,controller.scheduledTime).catch(()=>{
  console.error("App health check interrupted");
 }));
 if(runtime.PUBLIC_ORIGIN==='https://composer.loftwah.com')context.waitUntil(runScheduledCI(runtime.DB,controller.scheduledTime).catch(()=>{
  console.error('CI watch interrupted');
 }));
 if(runtime.PUBLIC_ORIGIN==='https://composer.loftwah.com'&&date.getUTCMinutes()%15===0) {
  if(date.getUTCHours()===0&&date.getUTCMinutes()===0)context.waitUntil(purgeQuestions(runtime.DB).catch(()=>{console.error("Question retention unavailable");}));
  context.waitUntil(collectProjectChecks(runtime.DB,controller.scheduledTime).catch(()=>{
   console.error('Project endpoint checks could not be recorded');
  }));
  if(date.getUTCHours()===0&&date.getUTCMinutes()===0)context.waitUntil(purgeProjectChecks(runtime.DB,controller.scheduledTime).catch(()=>{
   console.error('Project endpoint check retention unavailable');
  }));
  if(date.getUTCMinutes()===0)context.waitUntil(runScheduledOpportunityChecks(runtime.DB,new Date()).catch(()=>{
   console.error('Opportunity source checks unavailable');
  }));
  context.waitUntil(runScheduledInboxReviews(runtime.DB,date,build.commit).catch(()=>{
   console.error('Inbox weekly review preparation unavailable');
  }));
  context.waitUntil(runScheduledBlueskyObservations(runtime.DB,new Date()).catch(()=>{
   console.error('Bluesky public observations unavailable');
  }));
 }
 if(date.getUTCHours()===0&&date.getUTCMinutes()===0)context.waitUntil(purgeResourceActions(runtime.DB,date).catch(()=>{console.error('Resource count retention unavailable');}));
 if(date.getUTCHours()===0&&date.getUTCMinutes()===0)context.waitUntil(purge(runtime.DB,date).catch(()=>{console.error('Daily count retention unavailable');}));
 if(date.getUTCHours()===0&&date.getUTCMinutes()===0)context.waitUntil(purgePrivateOutcomes(runtime.DB,date).catch(()=>{console.error('Private outcome retention unavailable');}));
 if(date.getUTCHours()===0&&date.getUTCMinutes()===0)context.waitUntil(runScheduledPluginTrustWatch(runtime.DB,pluginTrustSnapshot.parse(currentObservation),date).catch(()=>{console.error('Plugin trust watch unavailable');}));
 if(date.getUTCHours()===0&&date.getUTCMinutes()===0)context.waitUntil(purgeExpiredSpins(runtime.DB,date.getTime()).catch(()=>{console.error('Spin retention unavailable');}));
 return cmsScheduled(controller,runtime,context);
}};
