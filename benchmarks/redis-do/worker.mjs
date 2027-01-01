import { DurableObject } from "cloudflare:workers";
import { Store } from "./radish/src/store.ts";
import { SessionExecutor } from "./radish/src/session.ts";
import vk from "./valkey.wasm";
import { WasmHost } from "./vado/packages/server/src/wasm-shard/host/wasm-host.ts";
import { valkeyArgs } from "./vado/packages/server/src/wasm-shard/valkey-args.ts";
import { frame, bulk, workload } from "./workload.mjs";

export default {
  async fetch(req, env) {
    if (
      req.method !== "POST" ||
      !env.TOKEN ||
      req.headers.get("Authorization") !== env.TOKEN
    )
      return new Response("", { status: 403 });
    const { arm, key, payload, size, phase, index } = await req.json();
    if (
      !["vado", "radish", "sqlite"].includes(arm) ||
      !/^k[0-9]+$/.test(key) ||
      ![64, 4096].includes(size)
    )
      return new Response("", { status: 400 });
    const all = workload({ key, size, phase });
    const commands = (index === null ? all : [all[index]]).map(([cmd]) => cmd);
    if (commands[0][0] === "SET" && phase !== "race") {
      if (payload !== "x".repeat(size))
        return new Response("", { status: 400 });
      commands[0][2] = payload;
    }
    return new Response(await env.BENCH.getByName(arm).execute(arm, commands));
  },
};
export class Bench extends DurableObject {
  async execute(arm, commands) {
    const storage = this.ctx.storage,
      sql = storage.sql;
    if (arm === "sqlite") {
      if (!this.initialised) {
        sql.exec(
          "CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT,until INTEGER); CREATE TABLE IF NOT EXISTS scores(k TEXT,m TEXT,s INTEGER,PRIMARY KEY(k,m))",
        );
        this.initialised = true;
      }
      return storage.transactionSync(() =>
        commands
          .map(([op, k, v, opt, ms, ...tail]) => {
            switch (op) {
              case "SET": {
                const result = sql.exec(
                  "INSERT OR " +
                    (opt === "NX" ? "IGNORE" : "REPLACE") +
                    " INTO kv VALUES(?,?,?)",
                  k,
                  v,
                  opt === "PX" ? Date.now() + Number(ms) : null,
                );
                return result.rowsWritten ? "+OK\r\n" : bulk(null);
              }
              case "GET":
                return bulk(
                  sql
                    .exec(
                      "SELECT v FROM kv WHERE k=? AND (until IS NULL OR until>?)",
                      k,
                      Date.now(),
                    )
                    .toArray()[0]?.v,
                );
              case "INCR":
                return (
                  ":" +
                  sql
                    .exec(
                      "INSERT INTO kv VALUES(?,1,NULL) ON CONFLICT(k) DO UPDATE SET v=v+1 RETURNING v",
                      k,
                    )
                    .one().v +
                  "\r\n"
                );
              case "ZADD": {
                const pairs = [v, opt, ms, ...tail];
                for (let i = 0; i < pairs.length; i += 2)
                  sql.exec(
                    "INSERT INTO scores VALUES(?,?,?)",
                    k,
                    pairs[i + 1],
                    Number(pairs[i]),
                  );
                return ":" + pairs.length / 2 + "\r\n";
              }
              case "ZRANGE":
                return frame(
                  sql
                    .exec("SELECT m FROM scores WHERE k=? ORDER BY s,m", k)
                    .toArray()
                    .map((row) => row.m),
                );
            }
          })
          .join(""),
      );
    }
    const bytes = new TextEncoder().encode(commands.map(frame).join(""));
    const decode = (data) => new TextDecoder().decode(data);
    if (arm === "vado") {
      if (!this.host) {
        this.host = new WasmHost(vk, storage, {
          args: valkeyArgs({}, false),
          sync: () => storage.sync(),
        });
      }
      return decode(await this.host.execBatch(bytes, commands.length));
    }
    this.executor ??= new SessionExecutor({
      sql,
      store: new Store(sql),
      bucket: null,
      peers: () => [],
      atomically: (run) => storage.transactionSync(run),
    });
    let attachment,
      reply = "";
    const peer = {
      send: (data) => (reply += decode(data)),
      close() {},
      serializeAttachment: (a) => (attachment = a),
      deserializeAttachment: () => attachment,
    };
    this.executor.open(peer);
    try {
      await this.executor.message(peer, bytes, Date.now());
      return reply;
    } finally {
      this.executor.close(peer);
    }
  }
}
