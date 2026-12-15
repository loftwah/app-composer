import lock from "../../composition.lock.json" with {type:"json"};

// This public receiver grants exactly one read, regardless of the caller's
// account. Never pass client headers, a URL or an arbitrary resource through.
export const publicBook = "2056b6dd-bd53-4fe0-afeb-d2985cd417c4";
export const bookPath = "/guestbook/r/"+publicBook+"/";
const operation = "guestbook.read-invitation/1";
const origin = "https://composer.loftwah.com";
const declaration = lock.apps.find(app=>app.id==="guestbook")?.manifest.agentCapabilities;
type Service = {fetch(request:Request):Promise<Response>};
export type InvitationRuntime = {PUBLIC_ORIGIN?:string;GUESTBOOK?:Service};
type Failure = "invalid_input"|"missing_binding"|"wrong_environment"|"contract_changed"|"unavailable"|"invalid_output";

export async function readPublicInvitation(runtime:InvitationRuntime, resource:string, contract=declaration) {
  const fail=(error:Failure)=>({ok:false as const, operation, error});
  if (resource!==publicBook) return fail("invalid_input");
  if(runtime.PUBLIC_ORIGIN!==origin)return fail("wrong_environment");
  if(!runtime.GUESTBOOK)return fail("missing_binding");
  if(!Array.isArray(contract?.operations))return fail("contract_changed");
  const action=contract.operations.find(entry=>entry?.name==="read-invitation");
  if(contract?.version!==1 || !action || action.kind!=="read" || action.method!=="GET" ||
     action.availability!=="public" || action.confirmation!==false || action.path!=="/r/:resource/api/invitation" ||
     !Array.isArray(action.requires) || action.requires.length!==1 || action.requires[0]!=="none") return fail("contract_changed");
  let response:Response;
  try{
    response=await runtime.GUESTBOOK.fetch(new Request(origin+"/guestbook"+action.path.replace(":resource",resource),
      {redirect:"manual",headers:{accept:"application/json"},signal:AbortSignal.timeout(6000)}));
  }catch{return fail("unavailable");}
  if(response.status!==200)return fail("unavailable");
  try{
    const data=await response.json();
    const invite=data.invitation;
    const mode=response.headers.get("Guestbook-Submission");
    if(data.contract!==1 || data.provider!=="guestbook" || data.resource!==resource ||
       invite.version!==1 || invite.kind!=="postcard" || !Number.isSafeInteger(invite.configuration) ||
       invite.configuration<1 || !["open","paused","full","closed"].includes(invite.state) ||
       invite.accepts!==(invite.state==="open") ||
       (invite.accepts ? mode!=="submit-message" && mode!=="submit-postcard" : mode!=="closed") ||
       !Number.isSafeInteger(invite.limits.message) || invite.limits.message<1 || invite.limits.message>10000)
      return fail("invalid_output");
    const collection=bookPath+"c/"+invite.configuration+"/";
    if(invite.collection!==origin+collection || invite.contribute!==origin+collection+"contribute")
      return fail("invalid_output");
    return {ok:true as const,operation,resource,mode,state:invite.state as "open"|"paused"|"full"|"closed",
      collection,form:invite.accepts?collection+"contribute":null,messageLimit:invite.limits.message as number};
  }catch{return fail("invalid_output");}
}

export async function invitationResponse(request:Request,runtime:InvitationRuntime){
  const headers={"Cache-Control":"private, no-store","Vary":"Accept","X-Content-Type-Options":"nosniff"};
  const url=new URL(request.url);
  if(request.method!=="GET" || url.search)
    return Response.json({ok:false,operation,error:"invalid_input"},{status:request.method==="GET"?400:405,headers});
  const result=await readPublicInvitation(runtime,publicBook);
  if(request.headers.get("accept")?.split(",").some(s=>s.trim().split(";")[0]==="application/json"))
    return Response.json(result,{status:result.ok?200:503,headers});
  // The book is the recovery path for a closed invitation or a failed read.
  return new Response(null,{status:302,headers:{...headers,location:result.ok?(result.form??result.collection):bookPath}});
}
