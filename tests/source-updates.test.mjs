import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import live from "../composition.lock.json" with {type:"json"};
import { compositionManifestDigest } from "../scripts/composition-release.mjs";
import { checkSourceUpdates } from "../scripts/check-source-updates.mjs";

const git = (dir,...args) => execFileSync("git",["-C",dir,"-c","user.email=local@example.test",
  "-c","user.name=Fixture","-c","core.hooksPath=/dev/null","-c","commit.gpgsign=false",...args],
  {encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
function commit(dir) {
  git(dir,"add","-A");
  git(dir,"commit","-qm","local fixture");
  return git(dir,"rev-parse","HEAD");
}
const digest = apps => compositionManifestDigest(JSON.stringify({contract:1,apps,spec:null}));

function fixture(t) {
  const workspace = mkdtempSync(join(tmpdir(),"composer-source-review-"));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  const locals = {};
  const lock = structuredClone(live);
  const heads = {};
  const update = (id,path,value) => {
    const dir = locals[id];
    writeFileSync(join(dir,path),value);
    heads[id] = commit(dir);
    git(dir,"update-ref","refs/remotes/origin/main",heads[id]);
    return heads[id];
  };
  for (const app of lock.apps) {
    const dir = locals[app.id] = join(workspace,app.id);
    mkdirSync(dir);
    git(dir,"init","-qb","main");
    git(dir,"remote","add","origin",app.repository+".git");
    writeFileSync(join(dir,"app.manifest.json"),JSON.stringify(app.manifest));
    app.commit = update(app.id,"welcome.txt","Initial content");
  }
  lock.id = digest(lock.apps);
  const file = join(workspace,"composition.lock.json");
  const ledger = join(workspace,".private","candidates","source-updates","review.json");
  writeFileSync(file,JSON.stringify(lock));
  const calls = [];
  const fetcher = async (url,init) => {
    assert.equal(init.credentials,"omit");
    assert.equal(init.redirect,"manual");
    assert.equal(init.headers.Authorization,undefined);
    const id = lock.apps.find(app=>url.endsWith("-"+app.id+"/branches/main")).id;
    const head = heads[id];
    const etag = '"'+head+'"';
    calls.push([id,init.headers["If-None-Match"]]);
    if (init.headers["If-None-Match"] === etag) return new Response(null,{status:304});
    return Response.json({name:"main",_links:{self:url},commit:{sha:head,
      url:url.replace("/branches/main","/commits/"+head)}},{headers:{etag}});
  };
  const run = opts=>checkSourceUpdates({workspace,locals,fetcher,...opts});
  return {workspace,lock,file,ledger,locals,update,run,calls,fetcher,heads};
}

test("unchanged polls and duplicate deliveries leave one review, newer heads coalesce against the same lock",async t=>{
  const {workspace,lock,locals,update,run,calls,file,ledger,fetcher} = fixture(t);
  const brand = join(workspace,"owner-settings.json");
  writeFileSync(brand,'{"title":"Brand preserved"}');
  const initial = await run();
  assert.equal(initial.status,"unchanged");
  assert.equal(initial.plan,null);
  const sha = update("guestbook","welcome.txt","Revision one");
  const first = await run();
  assert.equal(first.status,"review");
  assert.equal(first.target,digest(lock.apps.map(app=>app.id==="guestbook"?{...app,commit:sha}:app)));
  const stat = statSync(ledger);
  assert.equal((await run()).duplicate,true);
  assert.equal(statSync(ledger).ino,stat.ino);
  assert.equal(calls.length,6);
  assert(calls.slice(2).every(([,tag])=>tag));
  const revalidated = await run({fetcher:async(url,init)=>{
    delete init.headers["If-None-Match"];
    const response = await fetcher(url,init);
    response.headers.set("etag","W/"+response.headers.get("etag"));
    return response;
  }});
  assert.equal(revalidated.duplicate,true);
  assert.equal(statSync(ledger).ino,stat.ino);
  const next = update("guestbook","welcome.txt","Revision two");
  await assert.rejects(run({expect:first.reviewId}),/no longer current/);
  const replacement = await run();
  assert.equal(replacement.history.length,1);
  assert.equal(replacement.history[0].status,"superseded");
  assert.equal(replacement.history[0].target,first.target);
  assert.equal(replacement.plan.sources.find(app=>app.id==="guestbook").commit,next);
  assert.equal((await run({expect:replacement.reviewId})).duplicate,true);
  assert.equal(readFileSync(brand,"utf8"),'{"title":"Brand preserved"}');
  assert.deepEqual(JSON.parse(readFileSync(file)),lock);
  assert.equal(git(locals.guestbook,"status","--porcelain"),"");
});

test("an overlapping local edit blocks selection, retains both versions and permits a corrected retry",async t=>{
  const {locals,update,run,lock,file} = fixture(t);
  const dir = locals.guestbook;
  const upstream = update("guestbook","welcome.txt","Public change");
  git(dir,"switch","--detach",lock.apps.find(app=>app.id==="guestbook").commit);
  const welcome = join(dir,"welcome.txt");
  writeFileSync(welcome,"Private alternative");
  const conflict = await run();
  assert.equal(conflict.status,"blocked");
  assert.match(conflict.issues[0].reason,/overlaps/);
  assert.equal(conflict.plan,null);
  assert(!JSON.stringify(conflict).includes("Private alternative"));
  assert.equal(readFileSync(welcome,"utf8"),"Private alternative");
  assert.equal(git(dir,"show",upstream+":welcome.txt"),"Public change");
  git(dir,"add","welcome.txt");
  assert.equal((await run()).status,"blocked");
  const patch = commit(dir);
  assert.equal((await run()).status,"blocked");
  git(dir,"switch","main");
  const repaired = await run();
  assert.equal(repaired.status,"review");
  assert.equal(repaired.history[0].status,"retried");
  assert.equal(git(dir,"show",patch+":welcome.txt"),"Private alternative");
  assert.deepEqual(JSON.parse(readFileSync(file)),lock);
});

test("reject identity drift, malformed or expanded contracts and rewritten main",async t=>{
  const {locals,update,run,lock,heads,fetcher} = fixture(t);
  const app = lock.apps.find(entry=>entry.id==="guestbook");
  const dir = locals.guestbook;
  git(dir,"remote","set-url","origin","https://github.com/example/other");
  await assert.rejects(run(),/checkout/);
  git(dir,"remote","set-url","origin",app.repository);
  await assert.rejects(run({fetcher:async (url,init)=>{
    const data = await (await fetcher(url,init)).json();
    data._links.self += "/other";
    return Response.json(data);
  }}),/public main/);
  const latest = update(app.id,"welcome.txt","Forward");
  assert.equal((await run()).status,"review");
  heads[app.id] = app.commit;
  git(dir,"update-ref","refs/remotes/origin/main",app.commit);
  const reverted = await run();
  assert.equal(reverted.status,"blocked");
  assert.match(reverted.issues[0].reason,/previous candidate/);
  assert.equal(git(dir,"rev-parse","HEAD"),latest);
  for (const change of [{repository:"https://github.com/example/other"}, {dataVersion:2},
    {capabilities:[...app.manifest.capabilities,"features:write"]}, {routes:["/other"]}]) {
    update(app.id,"app.manifest.json",JSON.stringify({...app.manifest,...change}));
    const result = await run();
    assert.equal(result.status,"blocked");
    assert.equal(result.plan,null);
  }
});

test("concurrent check, lock movement, redirects and symlinked output are refused",async t=>{
  const {workspace,run,file,lock,fetcher,ledger} = fixture(t);
  await run();
  const before = readFileSync(ledger,"utf8");
  await assert.rejects(run({fetcher:async()=>Response.redirect("https://example.test")}),/public main/);
  const a = run({fetcher:async(url,init)=>{
    await assert.rejects(run(),/already in progress/);
    writeFileSync(file,JSON.stringify(lock,null,2));
    return fetcher(url,init);
  }});
  await assert.rejects(a,/lock changed/);
  assert.equal(readFileSync(ledger,"utf8"),before);
  const other = fixture(t);
  symlinkSync(workspace,join(other.workspace,".private"));
  await assert.rejects(other.run(),/link/);
});
