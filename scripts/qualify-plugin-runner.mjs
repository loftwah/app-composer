// Local only. Use the same Worker runtime and bundler as the locked Wrangler installation.
import { readFileSync } from "node:fs";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
assert.equal(pkg.dependencies.emdash, "1.7.0");
assert.equal(pkg.dependencies["@emdash-cms/cloudflare"], "1.7.0");
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const req = createRequire(import.meta.resolve("wrangler"));
const { Miniflare, convertV4MiniflareOptions } = req("miniflare");
const { build } = req("esbuild");
const code = `export default {hooks:{'content:beforeSave':(event,ctx)=>{let denied=false;try{ctx.users.list()}catch{denied=true}return {denied,title:event.title.trim(),site:ctx.site.name,users:typeof ctx.users,content:typeof ctx.content,email:typeof ctx.email}}}}`;
const worker = `
import {purgeExpiredSpins} from './src/lib/spin-session.ts';
import {CloudflareSandboxRunner} from '@emdash-cms/cloudflare/sandbox';
export {PluginBridge} from '@emdash-cms/cloudflare/sandbox';
export default {
 async scheduled(event,env,ctx){
  ctx.waitUntil(purgeExpiredSpins(env.DB,event.scheduledTime));
 },
 async fetch(request,env){
 const site=env.SITE;
 const runner=new CloudflareSandboxRunner({isolateKey:site,siteInfo:{name:site,url:'https://'+site+'.invalid',locale:'en'}});
 const manifest={id:'qualification-title',version:'1.0.0',capabilities:[]};
 const available=runner.isAvailable();
 try{
 const plugin=await runner.load(manifest,${JSON.stringify(code)});
 const result=await plugin.invokeHook('content:beforeSave',{title:'  '+site+' title  '});
 return Response.json({available,result});
 }catch(e){return Response.json({available,reason:runner.unavailableReason(),error:e.message})}
}};
`;
const result = await build({
  stdin: { contents: worker, resolveDir: process.cwd() },
  write: false,
  bundle: true,
  format: "esm",
  platform: "node",
  conditions: ["workerd", "worker"],
  external: ["cloudflare:*", "node:*"],
  plugins: [
    {
      name: "unused-astro",
      setup(b) {
        b.onResolve({ filter: /^(virtual:|astro:)/ }, ({ path }) => ({
          path,
          namespace: "astro-unavailable",
        }));
        b.onLoad({ filter: /.*/, namespace: "astro-unavailable" }, () => ({
          contents: "",
          loader: "empty",
        }));
      },
    },
  ],
  logLevel: "silent",
});
const mf = new Miniflare(
  convertV4MiniflareOptions({
    host: "127.0.0.1",
    port: 0,
    workers: ["north", "south", "missing"].map((name) => ({
      name,
      bindings: { SITE: name },
      d1Databases: { DB: "qualification-" + name },
      modules: true,
      script: result.outputFiles[0].text,
      compatibilityDate: "2026-10-01",
      compatibilityFlags: ["nodejs_compat"],
      ...(name === "missing" ? {} : { workerLoaders: { LOADER: {} } }),
    })),
  }),
);
try {
  const now = Date.UTC(2026, 11, 20);
  const schema = readFileSync("migrations/0045_spin_sessions.sql", "utf8");
  const stores = {};
  for (const key of ["north", "south"]) {
    const db = (stores[key] = await mf.getD1Database("DB", key));
    for (const sql of schema.split(";").filter((s) => s.trim()))
      await db.prepare(sql.trim()).run();
    for (const delta of [-1, 0, 1]) {
      await db
        .prepare(
          "INSERT INTO composer_spin_sessions(id,owner_hash,seed,config,config_hash,commitment,created_at,expires_at) VALUES(?,'fixture','fixture','{}','fixture','fixture',?,?)",
        )
        .bind(key + delta, now - 1000, now + delta)
        .run();
    }
  }
  const north = await mf.getWorker("north");
  const outcome = await north.scheduled({
    scheduledTime: now,
    cron: "0 0 * * *",
  });
  assert.equal(outcome.outcome, "ok");
  const rows = async (db) =>
    (
      await db
        .prepare("SELECT id FROM composer_spin_sessions ORDER BY expires_at")
        .all()
    ).results.map((r) => r.id);
  assert.deepEqual(await rows(stores.north), ["north1"]);
  assert.deepEqual(await rows(stores.south), ["south-1", "south0", "south1"]);
  console.log(
    "Scheduled cleanup removed two expired rows in north and left south intact.",
  );
  for (const key of ["north", "south", "north", "missing"]) {
    const worker = await mf.getWorker(key);
    const data = await (await worker.fetch("https://fixture.invalid/")).json();
    if (key === "missing") {
      assert.equal(data.available, false);
      assert.match(data.reason, /LOADER/);
      assert.equal(data.result, undefined);
      assert.ok(data.error);
    } else {
      assert.equal(data.available, true);
      assert.deepEqual(data.result, {
        denied: true,
        title: key + " title",
        site: key,
        users: "undefined",
        content: "undefined",
        email: "undefined",
      });
    }
    console.log(key, data);
  }
} finally {
  await mf.dispose();
}
