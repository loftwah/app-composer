// Loopback lab only. This synthetic operator is not an Access or EmDash identity.
import { GET } from "../../src/pages/opportunities/data.json.ts";
import probe, { Job } from "./worker.mjs";
export { Job };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/opportunities/data.json" && request.method === "GET") {
      return GET({ url });
    }
    if (request.headers.get("Authorization") !== "Bearer " + LAB_TOKEN) {
      return new Response(null, { status: 403 });
    }
    if (!url.pathname.startsWith("/review/")) return probe.fetch(request, env, ctx);

    const source = ctx.exports.Job.getByName("review");
    const restored = ctx.exports.Job.getByName("recovered");
    if (request.method === "GET") {
      if (url.pathname === "/review/export") {
        return Response.json({ schema: 1, ids: await source.read() });
      }
      if (url.pathname === "/review/recovered") return Response.json(await restored.read());
    }
    if (request.method === "POST") {
      const page = await GET({ url: new URL("/opportunities/data.json?limit=3", url) });
      const ids = (await page.json()).items.map(item => item.id).sort();
      if (url.pathname === "/review/collect") {
        for (const id of ids) await source.record(id);
        return Response.json(await source.read());
      }
      if (url.pathname === "/review/import") {
        const backup = await request.json().catch(() => null);
        if (backup?.schema !== 1 || JSON.stringify(backup.ids) !== JSON.stringify(ids)) {
          return new Response(null, { status: 422 });
        }
        for (const id of ids) await restored.record(id);
        return Response.json(await restored.read());
      }
    }
    return new Response(null, { status: 404 });
  },
};
