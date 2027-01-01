// Run the actual clean-main guard with inert local tools/provider responses.
// Build/package checks are fixture stubs; release ordering, private-file input,
// empty-store refusal, upload redaction and snapshot cleanup remain real.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  cpSync,
  existsSync,
  rmSync,
  readdirSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { compositionServices } from "../scripts/deployment-target.mjs";
import { DatabaseSync } from "node:sqlite";
import { compositionManifestDigest, mountedCompositionManifest } from "../scripts/composition-release.mjs";
const source = fileURLToPath(new URL("..", import.meta.url));
const synthetic = "emdash_enc_v1_" + Buffer.alloc(32, 13).toString("base64url");
// Build one immutable source commit per test process. Clone it without hard
// links so the worktree, object store, origin and private inputs stay independent.
let seed;
after(() => {
  if (seed) rmSync(seed, { recursive: true, force: true });
});
function fixture(t, nonempty = false, credential = "token", rollback = false, previous = "matching") {
  const root = mkdtempSync(join(tmpdir(), "composer-key-deploy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  const env = {
    PATH: bin + ":" + process.env.PATH,
    HOME: root,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    CLOUDFLARE_API_KEY: "fictional-unselected-key",
    CLOUDFLARE_EMAIL: "fixture@example.invalid",
    CLOUDFLARE_API_BASE_URL: "https://not-the-provider.example.invalid",
    ...(credential === "token" ? { CLOUDFLARE_API_TOKEN: "fictional-provider-token" } : {}),
  };
  const git = (args) =>
    execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
      cwd: root,
      env,
      encoding: "utf8",
      stdio: "pipe",
    }).trim();
  if (!seed) {
    for (const entry of [
      "scripts",
      "lib",
      "src",
      "wrangler.jsonc",
      "composition.lock.json",
    ])
      cpSync(join(source, entry), join(root, entry), { recursive: true });
    const settings = join(root, "wrangler.jsonc");
    const cfg = JSON.parse(readFileSync(settings, "utf8"));
    cfg.services = compositionServices(JSON.parse(readFileSync(join(root, "composition.lock.json"), "utf8")));
    writeFileSync(settings, JSON.stringify(cfg));
    git(["init", "-b", "main"]);
    git([
      "add",
      "scripts",
      "lib",
      "src",
      "wrangler.jsonc",
      "composition.lock.json",
    ]);
    git([
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "commit",
      "-m",
      "Fictional release",
    ]);
    seed = mkdtempSync(join(tmpdir(), "composer-source-"));
    git(["clone", "--quiet", "--bare", "--no-hardlinks", root, seed]);
    git(["-C", seed, "repack", "-ad"]);
  } else {
    git(["clone", "--quiet", "--no-hardlinks", seed, "."]);
    git(["remote", "remove", "origin"]);
  }
  mkdirSync(bin);
  const lock = JSON.parse(
      readFileSync(join(root, "composition.lock.json"), "utf8"),
    ),
    config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
  const activeManifest = lock.serviceNamespace === undefined
    ? JSON.stringify({ apps: lock.apps })
    : mountedCompositionManifest(lock).manifestJson;
  const legacyLock = { ...lock };
  delete legacyLock.serviceNamespace;
  const remote = join(root, ".git/fixture.git");
  git(["init", "--bare", remote]);
  git(["remote", "add", "origin", remote]);
  git(["push", "--quiet", "origin", "main"]);
  writeFileSync(
    join(root, ".git/info/exclude"),
    "bin/\n.cloudflare/\n.private/\n.release/\npublic/\n.wrangler/\ndist/\nnode_modules/\nupload-keys.json\n",
  );
  if (!rollback) {
    mkdirSync(join(root, ".private"), { mode: 0o700 });
    writeFileSync(
      join(root, ".private/emdash-encryption-secrets.json"),
      JSON.stringify({ EMDASH_ENCRYPTION_KEY: synthetic }),
      { mode: 0o600 },
    );
  }
  const expectedToken = credential === "oauth" ? "fictional-wrangler-oauth" : "fictional-provider-token";
  {
    const packageRoot = join(root, "node_modules/wrangler");
    mkdirSync(join(packageRoot, "bin"), { recursive: true });
    writeFileSync(join(packageRoot, "package.json"), JSON.stringify({
      name: "wrangler", version: "4.158.0", bin: { wrangler: "./bin/wrangler.js" },
    }));
    writeFileSync(join(packageRoot, "bin/wrangler.js"), `
      const ready = ${credential === "oauth"};
      if (process.argv.includes("whoami")) {
        console.log(JSON.stringify({ loggedIn: ready, accounts: ready ? [{ id: ${JSON.stringify(config.account_id)} }] : [] }));
      } else if (ready && process.argv.includes("token")) {
        console.log(JSON.stringify({ type: "oauth", token: "fictional-wrangler-oauth" }));
      } else process.exit(1);
    `);
  }
  if (rollback) {
    const packageRoot = join(root, "node_modules/cf");
    mkdirSync(join(packageRoot, "bin"), { recursive: true });
    writeFileSync(join(packageRoot, "package.json"), JSON.stringify({
      name: "cf", version: "1.1.0", bin: { cf: "./bin/cf" },
    }));
    writeFileSync(join(packageRoot, "bin/cf"), `
      const assert = require('node:assert/strict');
      const { writeFileSync } = require('node:fs');
      const args = process.argv.slice(2);
      assert.deepEqual(args.slice(0,-1), ['workers','deployments','create','--worker','app-composer','--body']);
      const body = JSON.parse(args.at(-1));
      assert.equal(body.strategy, 'percentage');
      assert.deepEqual(body.versions, [{ version_id:'00000000-0000-0000-0000-000000000000', percentage:100 }]);
      assert.ok(body.annotations['workers/message']);
      assert.equal(process.env.CLOUDFLARE_API_TOKEN, ${JSON.stringify(expectedToken)});
      assert.equal(process.env.CLOUDFLARE_ACCOUNT_ID, ${JSON.stringify(config.account_id)});
      assert.ok(!process.env.CLOUDFLARE_API_KEY && !process.env.CLOUDFLARE_EMAIL && !process.env.CLOUDFLARE_API_BASE_URL);
      writeFileSync(${JSON.stringify(join(root, ".private/rollback-upload"))}, body.versions[0].version_id);
    `);
  }
  const changedMount = previous === "changed mount";
  if (changedMount) {
    const database = new DatabaseSync(join(root,".private/test.sqlite"));
    for (const file of ["0001_composer","0059_mount_promotion"])
      database.exec(readFileSync(join(source,"migrations",file+".sql"),"utf8"));
    const insert = database.prepare("INSERT INTO composer_releases(id,state,manifest_json) VALUES (?,?,?)");
    const prior = JSON.stringify({apps:lock.apps});
    insert.run(compositionManifestDigest(prior),"active",prior);
    insert.run(lock.id,"staged",JSON.stringify({contract:1,apps:lock.apps,spec:null}));
    database.close();
  }
  const preloader = `import{registerHooks}from'node:module';
 import{existsSync,readFileSync}from'node:fs';
 import{DatabaseSync}from'node:sqlite';
 registerHooks({resolve(specifier,context,next){
  if(specifier==='zod')return{url:${JSON.stringify(import.meta.resolve("zod"))},shortCircuit:true};
  if(${changedMount}&&specifier==='./promotion-boundary.mjs')return{url:'data:text/javascript,export const promoteComposition=({checkRoot})=>{checkRoot({});console.log("fixture services")}',shortCircuit:true};
  if(${changedMount}&&specifier==='./root-rehearsal.mjs')return{url:'data:text/javascript,export const rehearseRoot=()=>{console.log("fixture rehearsal");return ()=>console.log("fixture retained")}',shortCircuit:true};
  if(${changedMount}&&specifier==='./audit-publication.mjs')return{url:'data:text/javascript,export const auditPublication=async()=>({ok:true})',shortCircuit:true};
  if(specifier==='./package-get-ready.mjs')return{url:'data:text/javascript,export const assertReleasePackage=()=>{}',shortCircuit:true};
  if(specifier==='./package-get-ready-mcp.mjs')return{url:'data:text/javascript,export const assertMcpReleasePackage=()=>{}',shortCircuit:true};
  if(specifier==='../lib/usage/schema.mjs')return{url:'data:text/javascript,export const assertReceiptCounterSchema=()=>{}',shortCircuit:true};
  return next(specifier,context);
 }});
 const lock=${JSON.stringify(lock)};
 const previousId='b'.repeat(64);
 const database=new DatabaseSync(${changedMount}?'.private/test.sqlite':':memory:');
 if(!${changedMount}){
 database.exec('CREATE TABLE composer_releases (id TEXT PRIMARY KEY,state TEXT NOT NULL,manifest_json TEXT NOT NULL)');
 database.prepare("INSERT INTO composer_releases VALUES (?,'active',?)").run(lock.id,${JSON.stringify(previous === "stale deploy" ? '{"apps":[]}' : activeManifest)});
 if(${previous !== "missing"})database.prepare("INSERT INTO composer_releases VALUES (?,'superseded',?)").run(previousId,JSON.stringify(${previous === "mismatch"} ? {apps:[]} : ${JSON.stringify(legacyLock)}));
 }
 let verified=false, historyReads=0;
 globalThis.fetch=async(url,init)=>{
 const candidate='00000000-0000-4000-8000-000000000002';
 const base='00000000-0000-4000-8000-000000000001';
 const fresh=existsSync('.private/activated');
 if(${changedMount}&&new URL(url).pathname.endsWith('/workers/scripts/app-composer/versions')){
   const message=readFileSync('.private/version','utf8');
   return Response.json({success:true,result:{items:[{id:candidate,annotations:{'workers/message':message}}]}});
 }
 if(${changedMount}&&String(url).endsWith('/workers/scripts/app-composer/deployments')){
   const drift=existsSync('.private/drift')&&++historyReads>1;
   const deployments=[{id:base,strategy:'percentage',annotations:{'workers/message':'App Composer '+'a'.repeat(40)},versions:[{version_id:base,percentage:100}]}];
   if(existsSync('.private/stage'))deployments.unshift({id:'00000000-0000-4000-8000-000000000003',...JSON.parse(readFileSync('.private/stage'))});
   if(fresh)deployments.unshift({id:drift?base:'00000000-0000-4000-8000-000000000004',...JSON.parse(readFileSync('.private/activated'))});
   return Response.json({success:true,result:{deployments}});
 }
 if(${changedMount}&&['https://composer.loftwah.com','https://maestro.loftwah.com'].includes(new URL(url).origin)){
  const path=new URL(url).pathname;
  if(path==='/api/composition.json')return Response.json({releases:database.prepare('SELECT * FROM composer_releases').all()});
  const override=new Headers(init.headers).get('Cloudflare-Workers-Version-Overrides')==='app-composer="'+candidate+'"';
  if((fresh || override) && ['/downloads/get-ready-core.json','/downloads/get-ready-mcp.json','/downloads/get-ready-core.tgz','/downloads/get-ready-mcp.tgz'].includes(path))
    return new Response(path.endsWith('.json') ? '{}' : 'fixture');
  if(path==='/build.json')return Response.json({commit:!fresh&&!override?'a'.repeat(40):'${git(["rev-parse","HEAD"])}'});
  const app=lock.apps.find(app=>path==='/'+app.id+'/build.json');
  if(app)return Response.json({app:app.id,revision:app.commit,dataVersion:app.manifest.dataVersion});
  return new Response(null,{status:new URL(url).hostname.startsWith('maestro.')?404:403});
 }
 if(${rollback}&&new URL(url).origin==='https://composer.loftwah.com'){
  const path=new URL(url).pathname;
  if(path==='/api/composition.json')return Response.json({releases:database.prepare('SELECT * FROM composer_releases').all()});
  if(path==='/build.json'){
   if(!existsSync('.private/rollback-upload'))throw Error('Verified before upload');
   verified=true;
   return Response.json({commit:'a'.repeat(40)});
  }
  const app=lock.apps.find(app=>path==='/'+app.id+'/build.json');
  if(app)return Response.json({app:app.id,revision:app.commit,dataVersion:app.manifest.dataVersion});
 }
 if(String(url)!==${JSON.stringify(`https://api.cloudflare.com/client/v4/accounts/${config.account_id}/d1/database/${config.d1_databases[0].database_id}/query`)})throw Error('Unexpected provider');if(new Headers(init.headers).get('Authorization')!=='Bearer '+${JSON.stringify(expectedToken)})throw Error('The D1 call did not receive the selected credential');const {sql,params}=JSON.parse(init.body);
 if((${changedMount}&&/composer_(releases|mount_promotion)/.test(sql))||
    (sql.includes('composer_releases')&&(sql.startsWith('SELECT')||(${rollback}&&verified)))){
  const results=database.prepare(sql).all(...params);
  return Response.json({success:true,result:[{results}]});
 }
 if(!sql.startsWith('SELECT'))throw Error('No mutation allowed');
 let row=sql==='SELECT 1 AS accessible'?{accessible:1}:sql.includes('FROM options')?{plugin_option_rows:${nonempty ? 1 : 0},plugin_settings_rows:${nonempty ? 1 : 0},encrypted_envelopes:0}:sql.includes('FROM _plugin_storage')?{plugin_storage_rows:0}:sql.includes('FROM _plugin_state')?{plugin_state_rows:4,nonempty_state_rows:0}:{sql:'fixture'};
 return new Response(JSON.stringify({success:true,result:[{success:true,results:[row]}]}),{headers:{'Content-Type':'application/json'}});};`;
  writeFileSync(join(bin, "preload.mjs"), preloader);
  const tool = `#!/usr/bin/env node
 import{readFileSync,writeFileSync,mkdirSync,statSync}from'node:fs';import{join}from'node:path';
 const args=process.argv.slice(2);console.log('fixture command '+args.slice(0,3).join(' '));
 if(args[0]==='cf'&&(process.env.CLOUDFLARE_API_TOKEN!==${JSON.stringify(expectedToken)}||
   process.env.CLOUDFLARE_ACCOUNT_ID!==${JSON.stringify(config.account_id)}||
   process.env.CLOUDFLARE_API_KEY||process.env.CLOUDFLARE_EMAIL||process.env.CLOUDFLARE_API_BASE_URL||
   args.some(arg=>arg.startsWith('--env-file'))))process.exit(3);
 if(args[0]==='build'&&${credential === "oauth"}&&process.env.CLOUDFLARE_API_TOKEN)process.exit(4);
 if(args[0]==='build'){
  mkdirSync('public/downloads',{recursive:true});for(const name of ['get-ready-core','get-ready-mcp']){writeFileSync('public/downloads/'+name+'.json','{}');writeFileSync('public/downloads/'+name+'.tgz','fixture');}
  const {expectedOutput}=await import('../scripts/cf-output.mjs');
  const {config,worker}=expectedOutput(JSON.parse(readFileSync('wrangler.jsonc','utf8')));
  const output='.cloudflare/output/v1';
  mkdirSync(join(output,'workers/default'),{recursive:true});
  writeFileSync(join(output,'config.json'),JSON.stringify(config));
  writeFileSync(join(output,'workers/default/worker.config.json'),JSON.stringify(worker));
 }
 if(args[0]==='cf'&&args[1]==='d1'){
  const expected=['cf','d1','migrations','apply',${JSON.stringify(config.d1_databases[0].database_id)},'--dir','migrations'];
  if(JSON.stringify(args)!==JSON.stringify(expected))process.exit(5);
 }
 if(args.slice(0,4).join(' ')==='cf workers versions create'){
  if(args[4]!=='--prebuilt'||args[5]!=='--message'||args.length!==7)process.exit(6);
  writeFileSync('.private/version',args[6]);
  console.log('fixture version only');
 }
 if(args.slice(0,4).join(' ')==='cf workers deployments create'){
  if(args[4]!=='--worker'||args[5]!=='app-composer'||args[6]!=='--body'||args.length!==8)process.exit(6);
  const body=JSON.parse(args[7]);
  if(body.versions.length===2)writeFileSync('.private/stage',args[7]);
  else {writeFileSync('.private/activated',args[7]);process.exit(2);}
 }
 if(args[0]==='cf'&&args[1]==='deploy'){
  if(args[2]!=='--prebuilt'||args[3]!=='--no-provision'||args[4]!=='--message'||!args[5])process.exit(6);
  if(args.length===6){console.log('fixture code-only upload');process.exit(2);}
  if(args[6]!=='--secrets-file'||args.length!==8)process.exit(6);
  const file=args[args.indexOf('--secrets-file')+1];if((statSync(file).mode&511)!==384)throw Error('Snapshot permissions');const secrets=JSON.parse(readFileSync(file,'utf8'));writeFileSync('upload-keys.json',JSON.stringify(Object.keys(secrets).sort()));console.log(secrets.EMDASH_ENCRYPTION_KEY);console.error(secrets.EMDASH_ENCRYPTION_KEY);process.exit(2);
 }`;
  writeFileSync(join(bin, "pnpm"), tool, { mode: 0o700 });
  if (rollback) writeFileSync(join(root, "previous-lock.json"), JSON.stringify({ ...legacyLock, id: "b".repeat(64) }));
  const deploy = (args = ["--emdash-key"]) =>
    execFileSync(
      process.execPath,
      ["--import", join(bin, "preload.mjs"), "scripts/deploy.mjs", ...args],
      { cwd: root, env, encoding: "utf8", stdio: "pipe", timeout: 15000 },
    );
  const executeRollback = () => execFileSync(process.execPath, [
    "--import", join(bin, "preload.mjs"), "scripts/rollback.mjs",
    "00000000-0000-0000-0000-000000000000", "previous-lock.json", "a".repeat(40),
  ], { cwd: root, env, encoding: "utf8", stdio: "pipe", timeout: 15000 });
  return { root, deploy, executeRollback };
}
test("a store populated during local checks refuses the actual key-bearing upload", (t) => {
  const f = fixture(t, true);
  assert.throws(
    () => f.deploy(),
    (error) => {
      const output = String(error.stdout);
      assert.ok(output.indexOf("fixture command build") < output.indexOf("fixture command cf d1 migrations"));
      assert.match(output, /fixture command cf d1 migrations/);
      assert.match(
        String(error.stderr),
        /must be confirmed empty immediately before upload/,
      );
      assert.doesNotMatch(
        String(error.stdout),
        /Worker upload|fixture command cf deploy/,
      );
      assert.equal(String(error.stderr).includes(synthetic), false);
      return true;
    },
  );
  assert.deepEqual(readdirSync(join(f.root, ".private")), [
    "emdash-encryption-secrets.json",
  ]);
});

test("deploy refuses the same ID with stale composition pins before any provider mutation", (t) => {
  const f = fixture(t, false, "token", false, "stale deploy");
  assert.throws(() => f.deploy(), (error) => {
    assert.match(String(error.stderr), /lock does not match its release record/);
    assert.doesNotMatch(String(error.stdout), /fixture command cf/);
    return true;
  });
});
test("accepted empty-store upload adds only the key, suppresses private tool failures and cleans snapshot", (t) => {
  const f = fixture(t);
  assert.throws(
    () => f.deploy(),
    (error) => {
      assert.match(
        String(error.stderr),
        /secret-bearing Worker upload could not be confirmed/,
      );
      assert.equal(String(error.stdout).includes(synthetic), false);
      assert.equal(String(error.stderr).includes(synthetic), false);
      return true;
    },
  );
  assert.deepEqual(
    JSON.parse(readFileSync(join(f.root, "upload-keys.json"), "utf8")),
    ["EMDASH_ENCRYPTION_KEY"],
  );
  assert.deepEqual(readdirSync(join(f.root, ".private")), [
    "emdash-encryption-secrets.json",
  ]);
});
test("explicit combined flags keep existing mini-app keys and add only the native encryption key", (t) => {
  const f = fixture(t);
  writeFileSync(
    join(f.root, ".private/miniapp-admin-secrets.json"),
    JSON.stringify({
      GUESTBOOK_OWNER_TOKEN: "fictional-guest",
      SHOWCASE_OWNER_TOKEN: "fictional-showcase",
    }),
    { mode: 0o600 },
  );
  assert.throws(() => f.deploy(["--miniapp-secrets", "--emdash-key"]));
  assert.deepEqual(
    JSON.parse(readFileSync(join(f.root, "upload-keys.json"), "utf8")),
    ["EMDASH_ENCRYPTION_KEY", "GUESTBOOK_OWNER_TOKEN", "SHOWCASE_OWNER_TOKEN"],
  );
});

test("a signed-out deployment fails before the build or a cf write", (t) => {
  const f = fixture(t, false, "signed-out");
  assert.throws(() => f.deploy([]), (error) => {
    assert.match(String(error.stderr), /Restore the existing Wrangler sign-in/);
    assert.doesNotMatch(String(error.stdout), /dependency audit|fixture command build|fixture command cf/);
    return true;
  });
});
test("the existing Wrangler OAuth credential is reused for D1 and the guarded upload only", (t) => {
  const f = fixture(t, false, "oauth");
  assert.throws(() => f.deploy(), (error) => {
    const output = String(error.stdout);
    assert.ok(output.indexOf("production D1 access") < output.indexOf("fixture command build"));
    assert.match(output, /fixture command cf d1 migrations/);
    assert.match(String(error.stderr), /secret-bearing Worker upload could not be confirmed/);
    assert.doesNotMatch(output + String(error.stderr), /fictional-wrangler-oauth/);
    return true;
  });
  assert.deepEqual(JSON.parse(readFileSync(join(f.root, "upload-keys.json"), "utf8")), ["EMDASH_ENCRYPTION_KEY"]);
});

test("code-only upload uses prebuilt cf output without a secrets file", (t) => {
  const f = fixture(t);
  assert.throws(() => f.deploy([]), (error) => {
    assert.match(String(error.stdout), /fixture code-only upload/);
    return true;
  });
  assert.equal(existsSync(join(f.root, "upload-keys.json")), false);
});

test("rollback reuses either deployment credential for D1 and the exact pinned cf Worker", (t) => {
  for (const credential of ["oauth", "token"]) {
    const f = fixture(t, false, credential, true);
    const output = f.executeRollback();
    assert.match(output, /Verified compatible executable rollback/);
    assert.doesNotMatch(output, /fictional-(?:wrangler-oauth|provider-token)/);
    const receipt = JSON.parse(readFileSync(join(f.root, ".private/rollback.json"), "utf8"));
    assert.equal(receipt.verified, true);
    assert.equal(receipt.composition, "b".repeat(64));
    assert.match(receipt.manifestSha256, /^[a-f0-9]{64}$/);
    assert.equal(receipt.dataRolledBack, false);
    assert.deepEqual(readdirSync(join(f.root, ".private")).sort(), ["rollback-upload", "rollback.json"]);
  }
});

test("a failed cf rollback suppresses CLI output and produces no verified receipt", (t) => {
  const f = fixture(t, false, "token", true);
  writeFileSync(join(f.root, "node_modules/cf/bin/cf"), `
    console.error(process.env.CLOUDFLARE_API_TOKEN);
    process.exit(1);
  `);
  assert.throws(() => f.executeRollback(), (error) => {
    assert.match(String(error.stderr), /cf did not confirm the rollback/);
    assert.doesNotMatch(String(error.stdout) + String(error.stderr), /fictional-provider-token/);
    return true;
  });
  assert.deepEqual(readdirSync(join(f.root, ".private")), []);
});

test("a missing previous release record refuses rollback before contacting the Worker", (t) => {
  const f = fixture(t, false, "oauth", true, "missing");
  assert.throws(() => f.executeRollback(), (error) => {
    assert.match(String(error.stderr), /reviewed composition has no release record/);
    return true;
  });
  assert.equal(existsSync(join(f.root, ".private")), false);
});

test("a previous lock that differs from its D1 record refuses rollback before contacting the Worker", (t) => {
  const f = fixture(t, false, "oauth", true, "mismatch");
  assert.throws(() => f.executeRollback(), (error) => {
    assert.match(String(error.stderr), /reviewed composition lock does not match its release record/);
    return true;
  });
  assert.equal(existsSync(join(f.root, ".private")), false);
});

test("a signed-out rollback fails before a cf write", (t) => {
  const f = fixture(t, false, "signed-out", true);
  assert.throws(() => f.executeRollback(), (error) => {
    assert.match(String(error.stderr), /Restore the existing Wrangler sign-in/);
    return true;
  });
  assert.equal(existsSync(join(f.root, ".private")), false);
});

test("a lost changed-mount upload response blocks duplicate build and resumes live checks without uploading",t=>{
  const f = fixture(t,false,"token",false,"changed mount");
  const db = new DatabaseSync(join(f.root,".private/test.sqlite"));
  t.after(()=>db.close());
  const active = ()=>db.prepare("SELECT id FROM composer_releases WHERE state='active'").get().id;
  const old = active();
  assert.throws(()=>f.deploy(["--promote-mount"]),error=>{
    assert.match(error.stdout,/fixture rehearsal[\s\S]*fixture services[\s\S]*fixture retained[\s\S]*fixture retained[\s\S]*fixture version only/);
    assert.match(error.stdout,/fixture command cf workers versions/);
    assert.doesNotMatch(error.stdout,/fixture command cf deploy/);
    assert.deepEqual(JSON.parse(readFileSync(join(f.root,'.private/stage'))).versions.map(v=>v.percentage),[100,0]);
    assert.ok(existsSync(join(f.root,'.private/activated')));
    return true;
  });
  assert.equal(existsSync(join(f.root, ".release/share")), false);
  const record = db.prepare("SELECT claim,target_id,phase FROM composer_mount_promotion").get();
  assert.equal(record.phase,"uploading");
  assert.equal(active(),old);
  assert.throws(()=>f.deploy(["--promote-mount"]),error=>{
    assert.match(error.stderr,/busy or changed/);
    assert.doesNotMatch(error.stdout,/fixture command|fixture services/);
    return true;
  });
  // A replacement deployment of the same source can have different bindings.
  // The build responses stay unchanged throughout this rehearsal.
  const drift=join(f.root,'.private/drift');
  writeFileSync(drift,'change after first read');
  assert.throws(()=>f.deploy(["--resume-mount",record.claim]),error=>{
    assert.match(error.stderr,/Cannot attribute/);
    assert.doesNotMatch(error.stdout,/fixture command|fixture services/);
    return true;
  });
  assert.equal(active(),old);
  assert.deepEqual(db.prepare("SELECT claim,target_id,phase FROM composer_mount_promotion").get(),record);
  rmSync(drift);
  const output = f.deploy(["--resume-mount",record.claim]);
  assert.match(output,/Verified exact live Composer source/);
  const sha = output.match(/Verified exact live Composer source ([a-f0-9]{40})/)[1];
  const report = JSON.parse(readFileSync(join(f.root, ".release/share", sha + ".json"), "utf8"));
  assert.equal(report.revision, sha);
  assert.ok(report.rows.some(row => row.state === "remote"));
  assert.doesNotMatch(output,/fixture command|fixture services/);
  assert.equal(active(),record.target_id);
  assert.equal(db.prepare("SELECT count(*) AS n FROM composer_mount_promotion").get().n,0);
});
