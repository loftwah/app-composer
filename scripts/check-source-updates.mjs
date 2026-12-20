// One on-demand review of the mounted pair. Only the private review is
// writable. There is no checkout, fetch into Git, executable app code or deploy.
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { replayStyle } from "./replay-source-style.mjs";
import { validateSourcePlan } from "./compose-sources.mjs";
import { compositionManifestDigest } from "./composition-release.mjs";
import { guardPromotion } from "./contracts.mjs";
import { readManifestFromCommit, validateComposedSources } from "./source-locator.mjs";
import { revisionManifest } from "./stage-mounted-composition.mjs";

const hash = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const sha = /^[0-9a-f]{40}$/;
const etag = /^(?:W\/)?"[a-fA-F0-9]{1,128}"$/;
const git = (dir, ...args) => {
  try {
    return execFileSync("git", ["--no-optional-locks", "--no-replace-objects", "-c", "core.fsmonitor=false",
      "-C", dir, ...args], {encoding:"utf8", timeout:5000, maxBuffer:2097152,
      env:{...process.env, GIT_NO_LAZY_FETCH:"1"}, stdio:["ignore","pipe","ignore"]});
  } catch {
    throw Error("Local Git check failed. Check the checkout and ensure both commits are present.");
  }
};

function reviewDirectory(root) {
  for (const part of [".private", "candidates", "source-updates"]) {
    root = join(root, part);
    try { mkdirSync(root, {mode:0o700}); } catch (error) { if (error.code !== "EEXIST") throw error; }
    if (!lstatSync(root).isDirectory()) throw Error("Review directory must not be a link.");
  }
  return root;
}

function readReview(file) {
  try {
    const info = lstatSync(file);
    if (!info.isFile() || info.nlink !== 1 || info.size > 131072) throw Error();
    const prior = JSON.parse(readFileSync(file, "utf8"));
    if (prior.version !== 1 || !Array.isArray(prior.history) || !Array.isArray(prior.sources)) throw Error();
    return prior;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw Error("Cannot read the previous review. Preserve it before retrying.");
  }
}

function checkout(app, dir) {
  if (!dir || git(dir,"rev-parse","--show-prefix").trim()) throw Error("Supply a checkout root for " + app.id);
  const origin = git(dir,"config","--local","--get-all","remote.origin.url").trim()
    .replace(/^git@github\.com:/,"https://github.com/").replace(/^ssh:\/\/git@github\.com\//,"https://github.com/").replace(/\.git$/,"");
  if (origin !== app.repository) throw Error(app.id + " checkout does not match the reviewed repository.");
}

async function branch(app, previous, fetcher) {
  const root = "https://api.github.com/repos/" + app.repository.slice("https://github.com/".length);
  const url = root + "/branches/main";
  const headers = {"User-Agent":"App-Composer-source-review"};
  const cached = previous?.repository === app.repository && sha.test(previous.head) && etag.test(previous.etag);
  if (cached) headers["If-None-Match"] = previous.etag;
  try {
    const response = await fetcher(url, {redirect:"manual", credentials:"omit", signal:AbortSignal.timeout(10000), headers});
    if (response.status === 304 && cached) return {head:previous.head, etag:previous.etag};
    if (response.status !== 200) throw Error();
    const data = await response.json();
    const head = data?.commit?.sha;
    if (data?.name !== "main" || data?._links?.self !== url || !sha.test(head) ||
        data.commit.url !== root + "/commits/" + head) throw Error();
    const tag = response.headers.get("etag");
    return {head, etag:etag.test(tag) ? tag : null};
  } catch {
    throw Error("Could not verify public main for " + app.id + ". Retry later.");
  }
}

function checkTree(app, source, dir, lastSelected, replay) {
  checkout(app, dir);
  const {head} = source;
  if (git(dir,"rev-parse","refs/remotes/origin/main").trim() !== head)
    throw Error("Local origin/main is out of date. Refresh the trusted checkout separately.");
  if (git(dir,"merge-base",app.commit,head).trim() !== app.commit)
    throw Error("Main no longer descends from the reviewed pin. Review history.");
  if (lastSelected && (!sha.test(lastSelected) || git(dir,"merge-base",lastSelected,head).trim() !== lastSelected))
    throw Error("Main moved behind or away from the previous candidate. Review the changed history.");
  let manifest;
  try { manifest = readManifestFromCommit({workspace:dir,commit:head}); }
  catch { throw Error("Manifest rejected. Check its identity, permissions, runtime and data version."); }
  if (manifest.id !== app.id || manifest.repository !== app.repository) throw Error("Manifest identity changed.");
  if (!isDeepStrictEqual(manifest, app.manifest))
    throw Error("Manifest changed. Review permissions, data and configuration before selecting a revision.");

  // Include diverging local commits, staged changes, unstaged changes and new
  // files. Never take a working-tree version in place of the reviewed blob.
  const changed = (from,to) => git(dir,"diff","--no-renames","--no-ext-diff","--no-textconv",
    "--name-only","-z",from,to,"--").split("\0").filter(Boolean);
  const fork = git(dir,"merge-base","HEAD",head).trim();
  const edits = new Set(changed(fork,"HEAD"));
  for (const line of git(dir,"status","--porcelain=v1","--no-renames","-z","--untracked-files=all").split("\0"))
    if (line) edits.add(line.slice(3));
  if (edits.size) {
    if (replay) {
      replay.result = replayStyle({directory:replay.directory,git:(...args)=>git(dir,...args),id:app.id,base:app.commit,head});
      throw Error(replay.result.status === "merged"
        ? "Style merged privately. Review the result on a separate branch before publishing."
        : "Style changes conflict. Compare Local, Installed and Upstream in the private result.");
    }
    const incoming = new Set(changed(app.commit,head));
    const overlaps = (paths, other) => {
      for (const path of paths) {
        let prefix = path;
        while (prefix) {
          if (other.has(prefix)) return true;
          const slash = prefix.lastIndexOf("/");
          if (slash < 0) break;
          prefix = prefix.slice(0,slash);
        }
      }
      return false;
    };
    const conflict = overlaps(incoming,edits) || overlaps(edits,incoming);
    throw Error(conflict ? "Upstream overlaps local edits. Keep both versions and resolve the conflict."
      : "Local source edits need separate review. No patches were applied.");
  }
}

export async function checkSourceUpdates({workspace = process.cwd(), locals, fetcher = fetch, expect, style} = {}) {
  if (style !== undefined && (expect || !["guestbook","showcase"].includes(style)))
    throw Error("Use --replay-style guestbook or showcase without --expect.");
  const lockFile = join(workspace,"composition.lock.json");
  const raw = readFileSync(lockFile,"utf8");
  const lock = JSON.parse(raw);
  revisionManifest(lock);
  if (lock.apps.length !== 2 || !["guestbook","showcase"].every(id => lock.apps.some(app => app.id === id)))
    throw Error("Expected the reviewed Guestbook and Showcase pair.");
  for (const app of lock.apps) {
    if (app.path || app.repository !== "https://github.com/loftwah/app-composer-"+app.id ||
        app.url !== "https://"+app.id+".loftwah.com" || app.manifestDigest !== "sha256:"+hash(app.manifest))
      throw Error("Unexpected installation identity.");
    checkout(app,locals?.[app.id]);
  }
  const directory = reviewDirectory(workspace);
  const initial = lstatSync(directory);
  const file = join(directory,"review.json");
  const busy = join(directory,"checking");
  try { mkdirSync(busy,{mode:0o700}); } catch { throw Error("A source review is already in progress. Check the local review directory."); }
  try {
    const prior = readReview(file);
    const sources = [];
    for (const app of lock.apps) {
      const previous = !expect && prior?.sources.find(source => source.id === app.id);
      const result = await branch(app,previous,fetcher);
      sources.push({id:app.id,repository:app.repository,installed:app.commit,...result});
    }
    const apps = lock.apps.map((app,i) => ({...app,commit:sources[i].head}));
    const target = compositionManifestDigest(JSON.stringify({contract:1,apps,spec:null}));
    const reviewId = hash({base:lock.id,target});
    const changed = target !== lock.id;
    const issues = [];
    const replay = {directory};
    for (const [i,app] of lock.apps.entries()) {
      const lastSelected = prior?.base === lock.id && prior.sources.find(entry => entry.id === app.id)?.selected;
      try {
        checkTree(app,sources[i],locals[app.id],lastSelected,style===app.id ? replay : null);
        sources[i].selected = sources[i].head;
      }
      catch (error) {
        sources[i].selected = lastSelected || app.commit;
        issues.push({app:app.id,reason:error.message});
      }
    }
    const status = issues.length ? "blocked" : changed ? "review" : "unchanged";
    let plan = null;
    if (status === "review") {
      validateComposedSources(apps);
      guardPromotion(lock,{apps},lock.id);
      plan = validateSourcePlan({contract:1,reviewed:lock.reviewed,
        sources:apps.map(({id,repository,commit,url})=>({id,repository,commit,url}))});
    }
    const same = prior?.base === lock.id && prior.target === target;
    const history = prior?.history.slice() ?? [];
    if (prior && (!same || (prior.status === "blocked" && status !== "blocked")) && prior.status !== "unchanged")
      history.unshift({base:prior.base,target:prior.target,status:prior.target === lock.id ? "pinned" : same ? "retried" : "superseded",issues:prior.issues});
    const next = {version:1,reviewId,base:lock.id,target,status,sources,issues,plan,history:history.slice(0,10),...(replay.result ? {style:replay.result} : {})};
    const current = lstatSync(directory);
    if (current.dev !== initial.dev || current.ino !== initial.ino || !current.isDirectory())
      throw Error("The private review directory changed during inspection.");
    if (readFileSync(lockFile,"utf8") !== raw) throw Error("Composition lock changed. Repeat the review.");
    if (expect && (expect !== reviewId || status !== "review" || !same || prior.status !== "review" || prior.reviewId !== reviewId || !isDeepStrictEqual(prior.plan,plan)))
      throw Error("Expected candidate is no longer current. Run a new source review.");
    // GitHub may change validator strength without changing a revision.
    // Transport metadata must never enqueue the same proposal twice.
    const comparable = record => record && {
      ...record, sources:record.sources.map(({etag,...source})=>source),
    };
    const duplicate = isDeepStrictEqual(comparable(next),comparable(prior));
    if (!duplicate && !expect) {
      const temporary = join(directory,randomUUID());
      writeFileSync(temporary,JSON.stringify(next,null,2)+"\n",{mode:0o600, flag:"wx"});
      renameSync(temporary,file);
    }
    return {...next,duplicate,lockWritten:false,deployed:false};
  } finally { rmdirSync(busy); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const {values} = parseArgs({options:{local:{type:"string",multiple:true},expect:{type:"string"},"replay-style":{type:"string"}}});
    const locals = {};
    for (const pair of values.local ?? []) {
      const match = /^(guestbook|showcase)=(.+)$/.exec(pair);
      if (!match || locals[match[1]]) throw Error("Use one --local id=checkout per mounted app.");
      locals[match[1]] = resolve(match[2]);
    }
    if (values.expect !== undefined && !/^[0-9a-f]{64}$/.test(values.expect)) throw Error("Expected the reviewId from a current review.");
    const review = await checkSourceUpdates({locals,expect:values.expect,style:values["replay-style"]});
    console.log(JSON.stringify(review,null,2));
    if (review.status === "blocked") process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
