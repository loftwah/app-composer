// Fixed cases in local workerd only. Never accept a script from a request.
import { DurableObject } from "cloudflare:workers";
import {
  createCodemodeRuntime,
  DynamicWorkerExecutor,
  CodemodeConnector,
} from "@cloudflare/codemode";
export { CodemodeRuntime } from "@cloudflare/codemode";
import plan from "./handoff-plan.json";

class Preview extends CodemodeConnector {
  name() {
    return "preview";
  }
  tools() {
    const dispatch = (name) => async (args) =>
      (
        await this.env.FIXTURE.fetch("https://fixture.invalid/" + name, {
          method: "POST",
          body: JSON.stringify(args),
        })
      ).json();
    const schema = (keys) => ({
      type: "object",
      properties: Object.fromEntries(keys.map((k) => [k, { type: "string" }])),
      required: keys,
      additionalProperties: false,
    });
    return {
      inspect: {
        description: "Read the scoped preview feed.",
        inputSchema: schema(["app", "environment"]),
        execute: dispatch("inspect"),
      },
      propose: {
        description: "Prepare a consumer compatibility proposal only.",
        inputSchema: schema(["app", "environment", "from", "to"]),
        requiresApproval: true,
        execute: dispatch("propose"),
      },
    };
  }
}
const program = `async () => {
 const apps=${JSON.stringify(plan.apps)};
 const environment=${JSON.stringify(plan.environment.id)};
 const [a,b]=await Promise.all(apps.map(app=>preview.inspect({app,environment})));
 if(a.error||b.error||a.feed===b.feed)return {error:"stop"};
 return preview.propose({app:b.app,environment,from:b.feed,to:a.feed});
}`;
const programs = {
  program,
  snippet: 'async () => codemode.run("compare-feeds")',
  egress:
    'async () => {try {await fetch("https://fiction.invalid/");return "reachable"}catch{return "blocked"}}',
  ambient:
    "async () => {let refused=false; try{await preview.unknown({})}catch{refused=true} return [typeof process, typeof env, typeof process?.env?.CODEMODE_CANARY, refused]}",
  oversize: 'async () => "é".repeat(1200)',
  timeout: "async () => await new Promise(()=>{})",
};
export class Lab extends DurableObject {
  async fetch(req) {
    const runtime = createCodemodeRuntime({
      ctx: this.ctx,
      executor: new DynamicWorkerExecutor({
        loader: this.env.LOADER,
        globalOutbound: null,
        timeout: plan.limits.executorMs,
        limits: { cpuMs: 250, subRequests: 16 },
      }),
      connectors: [new Preview(this.ctx, this.env)],
    });
    const { action, executionId, seq } = await req.json();
    if (action === "save") {
      await runtime.saveSnippet("compare-feeds", {
        executionId,
        description: "Compare preview feed versions.",
      });
      return Response.json((await runtime.snippets()).map((s) => s.name));
    }
    if (action === "reject")
      return Response.json(await runtime.reject({ executionId, seq }));
    if (action === "expire")
      return Response.json(
        (await runtime.expirePaused({ maxAgeMs: 0 })).includes(executionId),
      );
    if (!Object.hasOwn(programs, action) && action !== "approve")
      return new Response(null, { status: 404 });
    const outcome =
      action === "approve"
        ? await runtime.approve({ executionId })
        : await runtime.execute({ code: programs[action] });
    if (
      new TextEncoder().encode(JSON.stringify(outcome.result ?? null))
        .byteLength > plan.limits.outputBytes
    )
      return Response.json({ status: "oversize" });
    return Response.json({
      status: outcome.status,
      executionId: outcome.executionId,
      result: outcome.result,
      pending: outcome.pending,
    });
  }
}
export default {
  fetch(req, env) {
    return env.LAB.getByName("trial").fetch(req);
  },
};
