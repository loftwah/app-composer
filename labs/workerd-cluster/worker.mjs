import { DurableObject } from "cloudflare:workers";

export class Job extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS steps (id TEXT PRIMARY KEY)");
  }

  record(id) {
    this.ctx.storage.sql.exec("INSERT OR IGNORE INTO steps (id) VALUES (?)", id);
    return this.read();
  }

  read() {
    return this.ctx.storage.sql.exec("SELECT id FROM steps ORDER BY id")
      .toArray().map(({ id }) => id);
  }

  async schedule() {
    await this.ctx.storage.setAlarm(Date.now() + 3000);
  }

  alarm() {
    this.record("alarm");
  }
}

export default {
  async fetch(request, _env, ctx) {
    const [, action, id] = new URL(request.url).pathname.split("/");
    const job = ctx.exports.Job.getByName("fictional-job");
    if (action === "state" && request.method === "GET") {
      return Response.json(await job.read());
    }
    if (action === "step" && request.method === "POST" && id) {
      return Response.json(await job.record(id));
    }
    if (action === "alarm" && request.method === "POST") {
      await job.schedule();
      return Response.json({ scheduled: true });
    }
    return new Response(null, { status: 404 });
  },
};
