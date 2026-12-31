// One opt-in exercise on a fresh private channel. No deploy adapter operations.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const baseline = {
  source:'fde388c829f7b346f577a65d808d42ebf9b07a9a',
  sha256:'f53c28af8393b50f5b51839e374bb0626bb3e634c6ae25d53a6fff6644bcc5a9',
};
const regression = {
  source:'7cfb50818d7b851014e3d2bcccb9454fa9d80026',
  sha256:'a2b523f98f4635af6c4f1996170602e7a0a48b107b7075d46fb38d7f75c4f424',
};
const repo = 'loftwah/app-composer-ready-example';
const worker = 'composer-owned-reference';
const origin = 'https://composer-owned-reference.loftwah.workers.dev';
const commit = 'c38a3737ba8b6a6b47aef59836e78a906621b272';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const file = pin => pin.sha256 + '.tgz';

export function checkedBytes(bytes, pin) {
  if (digest(bytes) !== pin.sha256) throw Error('Recipe checksum mismatch.');
  return bytes;
}

// Publish a complete pointer after checking the archive in the private channel.
// The consumer also checks the expected pin before it opens the archive.
export function switchRecipe(channel, {source, sha256}) {
  if (typeof source !== 'string' || !/^[a-f0-9]{40}$/.test(source) ||
      typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256))
    throw Error('Select a reviewed source and checksum.');
  const pin = {source, sha256};
  checkedBytes(readFileSync(join(channel,file(pin))), pin);
  const next = join(channel,'next.json');
  writeFileSync(next, JSON.stringify({...pin, archive:file(pin)})+'\n', {flag:'wx'});
  renameSync(next, join(channel,'active.json'));
}

async function probe(channel, pin, workspace) {
  const active = JSON.parse(readFileSync(join(channel,'active.json'),'utf8'));
  if (active.source !== pin.source || active.sha256 !== pin.sha256 || active.archive !== file(pin))
    throw Error('Unexpected canary channel.');
  const bytes = checkedBytes(readFileSync(join(channel,active.archive)), pin);
  const temp = mkdtempSync(join(tmpdir(),'ready-probe-'));
  try {
    execFileSync('tar',['-xzf','-','-C',temp],{input:bytes,timeout:5000,stdio:'pipe'});
    const core = await import(pathToFileURL(join(temp,'package','index.mjs')));
    const local = core.discoverWorkspace(workspace);
    if (local.repo !== repo || local.source !== commit || local.dirty !== false)
      throw Error('Unexpected canary source.');
    const context = {...local, target:core.referenceTarget(origin,repo), worker, account:process.env.HELLO_ACCOUNT_ID};
    const {installedWrangler} = await import(pathToFileURL(join(temp,'package','local-checks.mjs')));
    let recognisesWrangler;
    try {
      recognisesWrangler = ['4.164.0','4.177.0'].includes(installedWrangler(local.workspace));
    } catch (error) {
      if (error.code !== 'configuration') throw error;
      recognisesWrangler = false;
    }
    const session = core.createReadinessSession(context);
    const state = await core.runReadinessSession(session,{checks:core.createLocalAdapter(context).checks},()=>{});
    const {report, inspection} = core.inspectReadinessReport(core.readinessReport(state));
    if (report.workingTree !== 'clean' || report.operations.length) throw Error('Unexpected probe state.');
    if (state.checks.https.state === 'verified' && state.checks.https.evidence.commit !== commit)
      throw Error('Live source has moved.');
    return {recognisesWrangler, ready:inspection.ready, at:report.exportedAt, expiresAt:report.expiresAt,
      checks:report.checks.map(({id,state,recovery})=>({id,state,recovery}))};
  } finally {
    rmSync(temp,{recursive:true,force:true});
  }
}

export async function exercise(select, check) {
  const runs = [];
  async function run(step, pin) {
    const start = performance.now();
    const result = await check(pin);
    runs.push({step,...pin,...result,elapsedMs:Math.round(performance.now()-start)});
    return result;
  }
  const receipt = status => ({
    status, runs, affected:'Ready Example workspaces with Wrangler in cloudflare/',
    checksRun:runs.reduce((total,r)=>total+r.checks.length,0), deployments:0, modelCalls:0,
  });
  // Check the current permission and release again before injecting the regression.
  select(baseline);
  const current = await run('baseline', baseline);
  if (!current.ready || !current.recognisesWrangler) return receipt('baseline-unavailable');
  select(regression);
  let trial;
  try {
    trial = await run('trial', regression);
  } finally {
    select(baseline);
  }
  const failed = trial.checks.filter(c=>c.state!=='verified');
  if (trial.ready || trial.recognisesWrangler || failed.length!==1 || failed[0].id!=='cloudflare' ||
      failed[0].state!=='action_required' || failed[0].recovery!=='agent-setup')
    return receipt('unexpected-trial-restored-unverified');
  const restored = await run('rollback', baseline);
  return receipt(restored.ready && restored.recognisesWrangler ? 'detected-and-recovered' : 'restored-unverified');
}

async function main([action, archiveRoot, channel, workspace, ...extra]) {
  if (action!=='--exercise' || !workspace || extra.length || !/^[a-f0-9]{32}$/.test(process.env.HELLO_ACCOUNT_ID))
    throw Error('Check scope.');
  mkdirSync(channel,{mode:0o700});
  for (const pin of [baseline, regression]) {
    const bytes = readFileSync(join(archiveRoot,pin.source,'get-ready-core.tgz'));
    writeFileSync(join(channel,file(pin)),checkedBytes(bytes,pin),{flag:'wx'});
  }
  const receipt = await exercise(pin=>switchRecipe(channel,pin),pin=>probe(channel,pin,resolve(workspace)));
  console.log(JSON.stringify(receipt,null,2));
  if (receipt.status!=='detected-and-recovered') process.exitCode=1;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(()=>{
    console.error('Canary stopped. Check the private channel, exact pins and authorised workspace before retrying.');
    process.exitCode=1;
  });
}
