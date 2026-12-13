// Run the actual clean-main guard with inert local tools/provider responses.
// Build/package checks are fixture stubs; release ordering, private-file input,
// empty-store refusal, upload redaction and snapshot cleanup remain real.
import test from "node:test";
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
import { mountedCompositionManifest } from "../scripts/composition-release.mjs";
const source = fileURLToPath(new URL("..", import.meta.url));
const synthetic = "emdash_enc_v1_" + Buffer.alloc(32, 13).toString("base64url");
function fixture(t, nonempty = false, credential = "token", rollback = false, previous = "matching") {
  const root = mkdtempSync(join(tmpdir(), "composer-key-deploy-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  mkdirSync(bin);
  for (const entry of [
    "scripts",
    "lib",
    "src",
    "wrangler.jsonc",
    "composition.lock.json",
  ])
    cpSync(join(source, entry), join(root, entry), { recursive: true });
  const lock = JSON.parse(
      readFileSync(join(root, "composition.lock.json"), "utf8"),
    ),
    config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8"));
  config.services = compositionServices(lock);
  const activeManifest = lock.serviceNamespace === undefined
    ? JSON.stringify({ apps: lock.apps })
    : mountedCompositionManifest(lock).manifestJson;
  const legacyLock = { ...lock };
  delete legacyLock.serviceNamespace;
  writeFileSync(join(root, "wrangler.jsonc"), JSON.stringify(config));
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
  const remote = join(root, ".git/fixture.git");
  git(["init", "--bare", remote]);
  git(["remote", "add", "origin", remote]);
  git(["push", "--quiet", "origin", "main"]);
  writeFileSync(
    join(root, ".git/info/exclude"),
    "bin/\n.private/\n.release/\npublic/\n.wrangler/\ndist/\nnode_modules/\nupload-keys.json\n",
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
      const { realpathSync, writeFileSync } = require('node:fs');
      const ready = ${credential === "oauth"};
      if (process.argv.includes("whoami")) {
        console.log(JSON.stringify({ loggedIn: ready, accounts: ready ? [{ id: ${JSON.stringify(config.account_id)} }] : [] }));
      } else if (ready && process.argv.includes("token")) {
        console.log(JSON.stringify({ type: "oauth", token: "fictional-wrangler-oauth" }));
      } else if (process.argv[2] === 'rollback' && ${rollback}) {
        const args = process.argv.slice(2);
        if (process.env.CLOUDFLARE_API_TOKEN !== ${JSON.stringify(expectedToken)} ||
            process.env.CLOUDFLARE_ACCOUNT_ID !== ${JSON.stringify(config.account_id)} ||
            process.env.CLOUDFLARE_API_KEY || process.env.CLOUDFLARE_EMAIL ||
            process.env.CLOUDFLARE_API_BASE_URL || !args.includes('--env-file=/dev/null') ||
            realpathSync(args[args.indexOf('--config') + 1]) !== realpathSync('wrangler.jsonc') ||
            args[args.indexOf('--name') + 1] !== 'app-composer') process.exit(3);
        writeFileSync('.private/rollback-upload', args[1]);
      } else process.exit(1);
    `);
  }
  const preloader = `import{registerHooks}from'node:module';
 import{existsSync}from'node:fs';
 import{DatabaseSync}from'node:sqlite';
 registerHooks({resolve(specifier,context,next){
  if(specifier==='./package-get-ready.mjs')return{url:'data:text/javascript,export const assertReleasePackage=()=>{}',shortCircuit:true};
  if(specifier==='./package-get-ready-mcp.mjs')return{url:'data:text/javascript,export const assertMcpReleasePackage=()=>{}',shortCircuit:true};
  if(specifier==='../lib/usage/schema.mjs')return{url:'data:text/javascript,export const assertReceiptCounterSchema=()=>{}',shortCircuit:true};
  return next(specifier,context);
 }});
 const lock=${JSON.stringify(lock)};
 const previousId='b'.repeat(64);
 const database=new DatabaseSync(':memory:');
 database.exec('CREATE TABLE composer_releases (id TEXT PRIMARY KEY,state TEXT NOT NULL,manifest_json TEXT NOT NULL)');
 database.prepare("INSERT INTO composer_releases VALUES (?,'active',?)").run(lock.id,${JSON.stringify(previous === "stale deploy" ? '{"apps":[]}' : activeManifest)});
 if(${previous !== "missing"})database.prepare("INSERT INTO composer_releases VALUES (?,'superseded',?)").run(previousId,JSON.stringify(${previous === "mismatch"} ? {apps:[]} : ${JSON.stringify(legacyLock)}));
 let verified=false;
 globalThis.fetch=async(url,init)=>{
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
 if(sql.includes('composer_releases')&&(sql.startsWith('SELECT')||(${rollback}&&verified))){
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
 if(args[0]==='wrangler'&&(process.env.CLOUDFLARE_API_TOKEN!==${JSON.stringify(expectedToken)}||
   process.env.CLOUDFLARE_ACCOUNT_ID!==${JSON.stringify(config.account_id)}||
   process.env.CLOUDFLARE_API_KEY||process.env.CLOUDFLARE_EMAIL||process.env.CLOUDFLARE_API_BASE_URL||
   !args.includes('--env-file=/dev/null')))process.exit(3);
 if(args[0]==='build'&&${credential === "oauth"}&&process.env.CLOUDFLARE_API_TOKEN)process.exit(4);
 if(args[0]==='build'){
  mkdirSync('public/downloads',{recursive:true});for(const name of ['get-ready-core','get-ready-mcp']){writeFileSync('public/downloads/'+name+'.json','{}');writeFileSync('public/downloads/'+name+'.tgz','fixture');}
  mkdirSync('.wrangler/deploy',{recursive:true});mkdirSync('dist/server',{recursive:true});writeFileSync('.wrangler/deploy/config.json',JSON.stringify({configPath:'../../dist/server/wrangler.json'}));writeFileSync('dist/server/wrangler.json',readFileSync('wrangler.jsonc'));
 }
 if(args[0]==='wrangler'&&args[1]==='deploy'){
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
      assert.ok(output.indexOf("fixture command build") < output.indexOf("fixture command wrangler d1 migrations"));
      assert.match(output, /fixture command wrangler d1 migrations/);
      assert.match(
        String(error.stderr),
        /must be confirmed empty immediately before upload/,
      );
      assert.doesNotMatch(
        String(error.stdout),
        /Worker upload|fixture command wrangler deploy/,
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
    assert.doesNotMatch(String(error.stdout), /fixture command wrangler/);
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

test("a signed-out deployment fails before the build or a Wrangler write", (t) => {
  const f = fixture(t, false, "signed-out");
  assert.throws(() => f.deploy([]), (error) => {
    assert.match(String(error.stderr), /Restore the existing Wrangler sign-in/);
    assert.doesNotMatch(String(error.stdout), /dependency audit|fixture command build|fixture command wrangler/);
    return true;
  });
});
test("the existing Wrangler OAuth credential is reused for D1 and the guarded upload only", (t) => {
  const f = fixture(t, false, "oauth");
  assert.throws(() => f.deploy(), (error) => {
    const output = String(error.stdout);
    assert.ok(output.indexOf("production D1 access") < output.indexOf("fixture command build"));
    assert.match(output, /fixture command wrangler d1 migrations/);
    assert.match(String(error.stderr), /secret-bearing Worker upload could not be confirmed/);
    assert.doesNotMatch(output + String(error.stderr), /fictional-wrangler-oauth/);
    return true;
  });
  assert.deepEqual(JSON.parse(readFileSync(join(f.root, "upload-keys.json"), "utf8")), ["EMDASH_ENCRYPTION_KEY"]);
});

test("rollback reuses either deployment credential for D1 and the exact pinned Wrangler Worker", (t) => {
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

test("a signed-out rollback fails before a Wrangler write", (t) => {
  const f = fixture(t, false, "signed-out", true);
  assert.throws(() => f.executeRollback(), (error) => {
    assert.match(String(error.stderr), /Restore the existing Wrangler sign-in/);
    return true;
  });
  assert.equal(existsSync(join(f.root, ".private")), false);
});
