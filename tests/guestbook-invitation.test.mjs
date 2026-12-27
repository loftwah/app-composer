import test from "node:test";
import assert from "node:assert/strict";
import {publicBook,bookPath,readPublicInvitation,invitationResponse} from "../src/lib/guestbook-invitation.ts";
import lock from "../composition.lock.json" with {type:"json"};
const origin="https://composer.loftwah.com";
const url=origin+"/leave-a-message";
function service(state="open", change={},mode=state==="open"?"submit-message":"closed"){
  const collection=origin+bookPath+"c/25/";
  return {PUBLIC_ORIGIN:origin,GUESTBOOK:{async fetch(req){
    assert.equal(req.url,origin+bookPath+"api/invitation");
    assert.equal(req.method,"GET");
    assert(!req.headers.has("authorization")&&!req.headers.has("cookie"));
    return Response.json({contract:1,provider:"guestbook",resource:publicBook,invitation:{
      state,accepts:state==="open",version:1,kind:"postcard",configuration:25,collection,
      contribute:collection+"contribute",limits:{message:160},secret:"not public",...change}},
      {headers:{"Guestbook-Submission":mode}});
  }}};
}
test("human and workflow reach the same current form without forwarding credentials",async()=>{
 const request=new Request(url,{headers:{cookie:"fake",authorization:"fake"}});
 const first=await invitationResponse(request,service());
 const second=await invitationResponse(new Request(url,{headers:{accept:"application/json"}}),service());
 const result=await second.json();
 assert.equal(first.status,302);
 assert.equal(first.headers.get("location"),bookPath+"c/25/contribute");
 assert.equal(first.headers.get("location"),result.form);
 assert.equal(result.mode,"submit-message");
 assert.doesNotMatch(JSON.stringify(result),/secret|not public/);
 assert.match(first.headers.get("cache-control"),/no-store/);
 for(const state of ["closed","paused","full"]){
   const output=await readPublicInvitation(service(state),publicBook);
   assert.equal(output.form,null);
   assert.equal((await invitationResponse(request,service(state))).headers.get("location"),bookPath+"c/25/");
 }
});
test("scope, declaration, version and output drift never return an unverified form",async()=>{
 const run=(runtime,book=publicBook,contract)=>readPublicInvitation(runtime,book,contract);
 assert.equal((await run(service(),"other")).error,"invalid_input");
 assert.equal((await run({...service(),PUBLIC_ORIGIN:"https://other.test"})).error,"wrong_environment");
 assert.equal((await run({PUBLIC_ORIGIN:origin})).error,"missing_binding");
 const contract=lock.apps.find(a=>a.id==="guestbook").manifest.agentCapabilities;
 for(const change of [{confirmation:undefined},{requires:undefined},{method:"POST"},{availability:"owner-scope"},{requires:["secret"]},{confirmation:true},{kind:"effect"}]){
   const copy=structuredClone(contract);
   Object.assign(copy.operations.find(x=>x.name==="read-invitation"),change);
   assert.equal((await run(service(),publicBook,copy)).error,"contract_changed");
 }
 assert.equal((await run(service(),publicBook,{...contract,version:2})).error,"contract_changed");
 for(const change of [{contribute:"https://other.test"},{version:2},{configuration:21},{accepts:false},{limits:{}}])
   assert.equal((await run(service("open",change))).error,"invalid_output");
 assert.equal((await run(service("open",{},"closed"))).error,"invalid_output");
 assert.equal((await invitationResponse(new Request(url+"?resource=other"),service())).status,400);
 assert.equal((await invitationResponse(new Request(url,{method:"POST"}),service())).status,405);
});

test('unavailable and foreign providers never become a live form',async()=>{
 const missing={PUBLIC_ORIGIN:origin};
 const request=new Request(url,{headers:{accept:"application/json"}});
 assert.equal((await invitationResponse(request,missing)).status,503);
 assert.equal((await invitationResponse(new Request(url),missing)).headers.get("location"),bookPath);
 assert.equal((await readPublicInvitation(service(),publicBook,{version:1})).error,"contract_changed");
 for(const bad of [{resource:"foreign"},{provider:"other"},{contract:2}]){
   const runtime=service();
   const fetch=runtime.GUESTBOOK.fetch;
   runtime.GUESTBOOK.fetch=async req=>Response.json({...await (await fetch(req)).json(),...bad},{headers:{"Guestbook-Submission":"submit-message"}});
   assert.equal((await readPublicInvitation(runtime,publicBook)).error,"invalid_output");
 }
 assert.equal((await readPublicInvitation({...missing,GUESTBOOK:{fetch(){throw Error("offline")}}},publicBook)).error,"unavailable");
});
