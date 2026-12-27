import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { publicSource, inspectManifest } from "../src/lib/public-source.ts";
import { inspectPublicSource } from "../scripts/inspect-mounted-sources.mjs";
import lock from "../composition.lock.json" with {type:"json"};

const sha = "c".repeat(40);
const head = "e".repeat(40);
const tree = "1".repeat(40);
const slug = "example-owner/first-app";
const source = publicSource(slug, sha);
const manifest = {
  contract:1, id:"example", repository:source.repository, routes:["/example"],
  runtime:"static-assets", dataVersion:1, capabilities:[],
};
const bytes = value => Buffer.from(JSON.stringify(value));

test("only a GitHub repository and exact SHA reach the command", () => {
  assert.deepEqual(publicSource(" https://github.com/"+slug+".git ", sha.toUpperCase()), source);
  for (const input of ["https://github.com.evil.test/a/b", "https://me:pw@github.com/a/b",
    "https://github.com/a/b#secret", "a/..", "a/b;run", "a/-b;echo", "a/b/c", "a/a?ref=main", "a/a\nhello"])
    assert.throws(()=>publicSource(input, sha));
  assert.throws(()=>publicSource(slug, "main"));
  assert.throws(()=>publicSource(slug, sha.slice(0,39)));
});

test("local checks compare existing IDs, routes, exact pins and newly requested permissions",async()=>{
  const pins = lock.apps.map(app=>({...app, routes:app.manifest.routes, capabilities:app.manifest.capabilities}));
  const original = pins[0];
  const data = original.manifest;
  const installed = publicSource(original.repository,original.commit);
  assert.equal((await inspectManifest(installed,bytes(data),pins)).installed,original.commit);
  await assert.rejects(inspectManifest(installed,bytes({...data,name:"Changed"}),pins),/differs/);
  await assert.rejects(inspectManifest(source,bytes({...manifest,id:data.id}),pins),/owns/);
  await assert.rejects(inspectManifest(source,bytes({...manifest,routes:data.routes}),pins),/already uses/);
  await assert.rejects(inspectManifest(source,bytes({...manifest,routes:["/one","/one"]}),pins),/duplicate/);
  await assert.rejects(inspectManifest(source,bytes({...manifest,configuration:{"untrusted text":{}}}),pins),
    e=>!e.message.includes("untrusted text"));
  const changed = {...manifest,runtime:"cloudflare-worker",capabilities:["items:read"]};
  assert.deepEqual((await inspectManifest(source,bytes(changed),pins)).addedCapabilities,["items:read"]);
});

function fixture({ mode="100644", base=sha, visibility="public", content=bytes(manifest), missing=false, size=content.length, changed=false }={}) {
  const blob = createHash("sha1").update("blob "+content.length+"\0").update(content).digest("hex");
  return async (url, init)=>{
    assert.equal(init.redirect,"manual");
    assert.equal(init.credentials,"omit");
    assert(!new Headers(init.headers).has("authorization"));
    assert(!init.method || init.method==="GET");
    assert(url.startsWith("https://api.github.com/repos/"+slug));
    if(url.endsWith(slug)) return Response.json({full_name:slug,private:false,visibility,default_branch:"stable"});
    if(url.endsWith("/branches/stable")) return Response.json({name:"stable",commit:{sha:head}});
    if(url.includes("/compare/")) return Response.json({merge_base_commit:{sha:base,commit:{tree:{sha:tree}}}});
    if(url.endsWith("/git/trees/"+tree)) return Response.json({sha:tree,truncated:false,
      tree:missing?[]:[{type:"blob",path:"app.manifest.json",mode,sha:blob,size}]});
    assert(url.endsWith("/git/blobs/"+blob));
    return Response.json({sha:blob,encoding:"base64",content:(changed?Buffer.from("bad"):content).toString("base64")});
  };
}

test("inspection accepts historical public commits without modifying pins or executing the manifest",async()=>{
  const initial = JSON.stringify(lock);
  const report = await inspectPublicSource(slug,sha,fixture());
  assert.equal(report.commit,sha);
  assert.equal(report.branch,"stable");
  assert.equal(report.installed,null);
  assert.equal(report.mode,"inspection-only");
  for (const [options,error] of [
    [{visibility:"private"},/public repository/], [{base:head},/history/],
    [{missing:true},/regular/], [{mode:"120000"},/regular/], [{size:65537},/64 KB/],
    [{changed:true},/differs/], [{content:Buffer.from("not JSON")},/valid JSON/],
  ]) await assert.rejects(inspectPublicSource(slug,sha,fixture(options)),error);
  assert.equal(JSON.stringify(lock),initial);
});
