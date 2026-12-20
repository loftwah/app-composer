import { Workspace } from "@cloudflare/computer";
import { CodemodeBackend } from "@cloudflare/computer/backends/codemode";
import { DurableObject } from "cloudflare:workers";
import task from "./task.mjs";

export class Lab extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ws = new Workspace({
      storage: ctx.storage,
      backends: [
        new CodemodeBackend({
          loader: env.LOADER,
          globalOutbound: null,
          defaultTimeoutMs: 4000,
          maxTimeoutMs: 5000,
          maxRetainedExecutions: 8,
        }),
      ],
    });
  }
  async fetch(request) {
    const input = await request.json();
    await this.ws.ready();
    const source =
      input.operation === "egress"
        ? 'export default async function(){try{await fetch("https://denied.invalid/");return "allowed"}catch{return "denied"}}'
        : "export default " + task.toString();
    const handle = await this.ws.runtime.exec(source, {
      backend: "codemode",
      input: { ...input, root: "/workspace" },
      encoding: "utf8",
    });
    try {
      const result = await handle.result();
      if (result.exitCode !== 0)
        throw Error(JSON.stringify(result).slice(0, 400));
      return Response.json(result.value);
    } finally {
      handle[Symbol.dispose]?.();
    }
  }
}
// The local harness addresses the namespace directly. No request route.
export default {
  fetch() {
    return new Response(null, { status: 404 });
  },
};
