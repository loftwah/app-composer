// Copy this directory into a clean pinned Amber checkout. Loopback only.
import { DurableObject, WorkflowEntrypoint } from "cloudflare:workers";
import { Schema, Option } from "effect";
import {
  DurableScript,
  durableObjectStorage,
  external,
  read,
  write,
  SimulatedCrash,
} from "../src/index.ts";
import wasm from "../engine/dq.wasm";
import { createHash } from "node:crypto";

// Agent-authored once. No source, snapshot, tool name or destination comes from the caller.
const media = `const job = tool("generate", {});
const asset = tool("callback", {job});
const run = Math.random().toString(36);
const events = [];
const finish = () => ({run, events, asset});
for (const stage of ["proof","release"]) {
  events.push(stage);
  if (stage === "release" && tool("approve", {asset, run})) {
    events.push(tool("receipt", {asset, run}));
  }
}
finish()`;
const brief = `const facts = tool("status", {});
const title = facts.repo + " · " + facts.release;
tool("include", {}) ? title : "Withheld"`;
const scenarios = [
  "clean",
  "restart",
  "beforeWrite",
  "afterEffect",
  "revoked",
  "cancelled",
  "expired",
  "wrongTenant",
  "stale",
  "delayed",
];
const assetFor = (seed) =>
  createHash("sha256")
    .update("fictional-proof-" + seed)
    .digest("hex");
const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const requireTrue = (ok, what) => {
  if (!ok) throw Error(what);
};
const scope = (seed) => ({
  tenant: "fern",
  project: "cover",
  job: "job-" + seed,
  plan: 1,
  revision: 2,
  asset: assetFor(seed),
});
const facts = (seed) => ({ repo: "fern/demo", release: "r" + seed });
const paused = (out, name) =>
  requireTrue(out._tag === "Waiting" && out.name === name, name);
const proof = Schema.Struct({ asset: Schema.String, run: Schema.String });
const expected = (asset, run) => ({
  run,
  events: ["proof", "release", "recorded"],
  asset,
});

export class Job extends DurableObject {
  async alarm() {
    if (this.allowed()) await this.script().alarm();
  }
  get kv() {
    return this.ctx.storage.kv;
  }
  get job() {
    return this.kv.get("job");
  }
  get phase() {
    return this.kv.get("phase");
  }
  get scenario() {
    return scenarios[(this.job.seed - 1) % scenarios.length];
  }
  set phase(next) {
    this.kv.put("phase", next);
  }
  generate() {
    requireTrue(this.phase === "new", "generation order");
    this.phase = "pending";
    return this.job.job;
  }
  callback(value) {
    if (this.phase !== "pending" || !equal(value, this.job)) return false;
    this.phase = "ready";
    return true;
  }
  approve(value) {
    if (this.phase !== "held" || !equal(value, this.approval())) return false;
    this.kv.put("permission", value);
    this.phase = "accepted";
    return true;
  }
  approval() {
    return { ...this.job, run: this.kv.get("run") };
  }
  allowed() {
    return (
      this.phase === "accepted" &&
      equal(this.approval(), this.kv.get("permission")) &&
      !this.kv.get("revoked") &&
      !this.kv.get("cancelled") &&
      Date.now() < this.kv.get("expires")
    );
  }
  receive(payload, key) {
    requireTrue(this.allowed(), "no grant");
    const { asset, run } = this.approval();
    requireTrue(equal(payload, { asset, run }), "wrong payload");
    requireTrue(key === this.job.job + ":4", "operation key");
    const rows = this.kv.get("rows") ?? [];
    const existing = rows.find((row) => row.key === key);
    if (existing) requireTrue(equal(existing.payload, payload), "key conflict");
    else this.kv.put("rows", [...rows, { key, payload }]);
    this.kv.put("attempts", (this.kv.get("attempts") ?? 0) + 1);
    return "recorded";
  }
  crash(where) {
    if (
      (this.scenario === where ||
        (this.scenario === "revoked" && where === "beforeWrite")) &&
      !this.kv.get("injected")
    ) {
      this.kv.put("injected", true);
      throw new SimulatedCrash();
    }
  }
  script() {
    requireTrue(
      this.kv.get("engine") ===
        "4039ef60f53bcfb79032ddb394b9d5f6c0d8cae5638e87e94e8a6c343fd35418",
      "engine",
    );
    const script = new DurableScript({
      programId: this.job.job,
      storage: durableObjectStorage(this.ctx.storage),
      wasm,
      maxSnapshotBytes: 65536,
      recoveryDelayMs: 60000,
      tools: {
        generate: write(Schema.Struct({}), () => this.generate()),
        callback: external(Schema.Struct({ job: Schema.String })),
        approve: external(proof),
        receipt: write(proof, (args, { key }) => this.receive(args, key)),
      },
      crash: (where, step) => {
        if (step === 4) this.crash(where);
      },
    });
    return script;
  }
  async readOnly() {
    const options = {
      programId: this.job.job + "-brief",
      wasm,
      storage: durableObjectStorage(this.ctx.storage, "brief:"),
      tools: {
        status: read(Schema.Struct({}), () => facts(this.job.seed)),
        include: external(Schema.Struct({})),
      },
    };
    const script = new DurableScript(options);
    const wait = await script.run(brief);
    paused(wait, "include");
    const fork = await DurableScript.fork(await script.exportSnapshot(), {
      ...options,
      storage: durableObjectStorage(this.ctx.storage, "fork:"),
      programId: options.programId + "-fork",
    });
    const hidden = await fork.answer(wait.token, false);
    const shown = await script.answer(wait.token, true);
    requireTrue(hidden.result === "Withheld", "fork");
    return shown.result;
  }
  async start(lane, seed) {
    requireTrue(!this.phase, "already started");
    this.kv.put("job", { ...scope(seed), seed, lane });
    this.phase = "new";
    if (lane === "amber")
      this.kv.put(
        "engine",
        "4039ef60f53bcfb79032ddb394b9d5f6c0d8cae5638e87e94e8a6c343fd35418",
      );
    this.kv.put("expires", Date.now() + 120000);
    const info = facts(seed);
    const title =
      lane === "amber"
        ? await this.readOnly()
        : info.repo + " · " + info.release;
    this.kv.put("brief", title);
    requireTrue(!this.approve(this.approval()), "early approval");
    let result;
    if (lane === "amber") {
      requireTrue(media.length <= 1024, "source length");
      result = await this.script().run(media);
      paused(result, "callback");
      requireTrue(result.args.job === this.job.job, "callback job");
    } else this.generate();
    requireTrue(!this.callback({ ...this.job, revision: 1 }), "wrong callback");
    if (this.scenario === "delayed")
      await new Promise((resolve) => setTimeout(resolve, 40));
    requireTrue(
      this.callback(this.job) && !this.callback(this.job),
      "callback replay",
    );
    if (lane === "amber") {
      const script = this.script();
      result = await script.answer(result.token, this.job.asset);
      paused(result, "approve");
      requireTrue(result.args.asset === this.job.asset, "asset");
      this.kv.put("token", result.token);
      this.kv.put(
        "bytes",
        Option.getOrThrow(await script.status()).snapshotBytes,
      );
    }
    this.kv.put("run", result?.args.run ?? crypto.randomUUID());
    this.phase = "held";
    return this.approval();
  }
  authorise() {
    if (this.phase !== "held") return false;
    const proposal = this.approval();
    for (const field of [
      "tenant",
      "project",
      "job",
      "plan",
      "revision",
      "asset",
      "run",
    ]) {
      requireTrue(
        !this.approve({ ...proposal, [field]: "other" }),
        "mismatched " + field,
      );
    }
    if (["wrongTenant", "stale"].includes(this.scenario)) {
      this.phase = "denied";
      return false;
    }
    requireTrue(
      this.approve(proposal) && !this.approve(proposal),
      "approval replay",
    );
    if (this.scenario === "cancelled") this.kv.put("cancelled", true);
    if (this.scenario === "expired") this.kv.put("expires", Date.now() - 1);
    return true;
  }
  async finish() {
    const { lane, asset } = this.job;
    const run = this.kv.get("run");
    if (!this.allowed()) return this.report(null);
    requireTrue(!this.kv.get("claimed"), "duplicate completion");
    this.kv.put("claimed", true);
    let result;
    for (let i = 0; i < 2; i++) {
      try {
        if (lane === "amber") {
          const script = this.script();
          const out =
            i === 0
              ? await script.answer(this.kv.get("token"), true)
              : await script.recover();
          requireTrue(out._tag === "Finished", "finish");
          result = out.result;
        } else {
          this.crash("beforeWrite");
          const repeated = lane === "replay" && i === 1;
          const actual = repeated ? crypto.randomUUID() : run;
          if (repeated) {
            // Intentionally broken receiver, stores a new effect without checking identity.
            this.kv.put("rows", [
              ...(this.kv.get("rows") ?? []),
              { key: actual, payload: { asset, run: actual } },
            ]);
            this.kv.put("attempts", (this.kv.get("attempts") ?? 0) + 1);
          } else this.receive({ asset, run }, this.job.job + ":4");
          this.crash("afterEffect");
          result = expected(asset, actual);
        }
        break;
      } catch (e) {
        if (!(e instanceof SimulatedCrash) || i) throw e;
        if (this.scenario === "revoked") {
          this.kv.put("revoked", true);
          requireTrue(!this.allowed(), "resume after revocation");
          // Exercise the receiver independently even if a pending write bypasses the first gate.
          let refused = false;
          try {
            this.receive({ asset, run }, this.job.job + ":4");
          } catch {
            refused = true;
          }
          requireTrue(refused, "revoked receiver");
          return this.report(null);
        }
      }
    }
    requireTrue(result, "no result");
    const key = this.kv.get("rows")[0].key;
    let refused = false;
    try {
      this.receive({ asset: "changed", run }, key);
    } catch {
      refused = true;
    }
    requireTrue(refused, "key reused");
    this.phase = "complete";
    return this.report(result);
  }
  report(result) {
    const rows = this.kv.get("rows") ?? [];
    const { asset, seed, lane } = this.job;
    const run = this.kv.get("run");
    const info = facts(seed);
    const match =
      result !== null &&
      result.run === run &&
      result.asset === asset &&
      equal(result.events, expected(asset, run).events) &&
      rows.every(
        (row) => row.payload.run === run && row.payload.asset === asset,
      );
    requireTrue(this.ctx.storage.sql.databaseSize <= 1048576, "storage");
    return {
      lane,
      seed,
      scenario: this.scenario,
      brief: this.kv.get("brief") === info.repo + " · " + info.release,
      completed: result !== null,
      match,
      attempts: this.kv.get("attempts") ?? 0,
      effects: rows.length,
      snapshot: this.kv.get("bytes") ?? null,
      stored: this.ctx.storage.sql.databaseSize,
      injected: !!this.kv.get("injected"),
    };
  }
}
async function race(job) {
  const answers = await Promise.all([job.authorise(), job.authorise()]);
  const denied = ["wrongTenant", "stale"].includes(
    scenarios[((await job.approval()).seed - 1) % scenarios.length],
  );
  requireTrue(
    answers.filter(Boolean).length === (denied ? 0 : 1),
    "concurrent approvals",
  );
  return answers;
}
export class Control extends WorkflowEntrypoint {
  async run(event, step) {
    const job = this.env.JOB.getByName(event.instanceId);
    const held = await step.do("prepare", () =>
      job.start("workflow", event.payload.seed),
    );
    const response = await step.waitForEvent("review", {
      type: "decision",
      timeout: "5 minutes",
    });
    requireTrue(response.payload === held.run, "stale");
    await step.do("approve", () => race(job));
    return step.do("complete", () => job.finish());
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (
      !env.VERIFY ||
      url.hostname !== "127.0.0.1" ||
      request.headers.get("authorization") !== env.VERIFY ||
      request.method !== "POST"
    )
      return new Response("", { status: 403 });
    const route = url.pathname.match(
      /^\/(amber|workflow|explicit|replay)\/([1-9]|[12]\d|30)\/(start|finish|status)$/,
    );
    if (!route) return new Response("", { status: 404 });
    const [, lane, n, action] = route;
    const id = lane + "-" + n;
    const job = env.JOB.getByName(id);
    const json = (data) => Response.json(data);
    if (lane === "workflow") {
      if (action === "start") {
        await env.FLOW.create({ id, params: { seed: Number(n) } });
        return json({});
      }
      const flow = await env.FLOW.get(id);
      if (action === "finish")
        await flow.sendEvent({
          type: "decision",
          payload: (await job.approval()).run,
        });
      const state = await flow.status();
      return json(
        state.output ?? {
          state: state.status,
          error: state.error,
          held: Boolean((await job.approval()).run),
        },
      );
    }
    if (action === "start") {
      await job.start(lane, Number(n));
      return json({});
    }
    if (action === "finish") {
      await race(job);
      return json(await job.finish());
    }
    return new Response("", { status: 400 });
  },
};
