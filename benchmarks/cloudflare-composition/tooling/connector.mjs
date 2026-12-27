// Fixed scripts only. The workerd isolate has no outbound fetch or credentials.
import { DurableObject } from "cloudflare:workers";
import { createCodemodeRuntime, DynamicWorkerExecutor, CodemodeConnector } from "@cloudflare/codemode";
export { CodemodeRuntime } from "@cloudflare/codemode";
import plan from "./protocol.json";

class Desk extends CodemodeConnector {
  name() { return "desk"; }
  tools() {
    const methods = {};
    for (const [name, description] of Object.entries(plan.operations)) {
      methods[name] = {
        description,
        inputSchema: { type: "object", properties: { account: {type:"string"}, profile:{type:"string"} } },
        execute: async args => {
          const response = await this.env.FIXTURE.fetch("https://fixture.invalid/" + name,
            { method: "POST", body: JSON.stringify(args) });
          return response.json();
        },
      };
    }
    methods.activation = { description:"Approve a fictional plan review only.", requiresApproval:true, execute:()=>"reviewed" };
    return methods;
  }
}
export class Lab extends DurableObject {
  async fetch(req) {
    const runtime=createCodemodeRuntime({
      ctx:this.ctx,
      executor:new DynamicWorkerExecutor({loader:this.env.LOADER,globalOutbound:null,timeout:3000}),
      connectors:[new Desk(this.ctx,this.env)]
    });
    const {name,args}=await req.json();
    if (name==="catalogue") return Response.json(await runtime.describe("desk"));
    if (name==="policy") {
      const request={code:"async () => desk.activation({})"};
      const a=await runtime.execute(request);
      const denied=await runtime.reject({executionId:a.executionId,seq:a.pending[0].seq});
      const b=await runtime.execute(request);
      const approved=await runtime.approve({executionId:b.executionId});
      return Response.json([a.status, denied, b.status, approved.status, approved.result]);
    }
    if (!Object.hasOwn(plan.operations,name)) return new Response(null,{status:404});
    const result=await runtime.execute({code:"async () => desk."+name+"("+JSON.stringify(args)+")"});
    return Response.json(result.status==="completed" ? result.result : { error:result.status });
  }
}
export default {fetch(req,env){return env.LAB.getByName("trial").fetch(req)}};
