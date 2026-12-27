// Optional local agent adapter. The only allowed target is the pinned lesson preview.
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {scoutReview as ref} from '../../../src/lib/scout-review.ts';
import data from './runs.json' with {type:'json'};

const url = 'http://127.0.0.1:4589/preview';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const layers = [ref.layer, 'ui:matrix'];
const bundle = 'ed69b60f64bde96f05e20d7bf45907842902e827b5b9061b00b78b8e470b7551';

export function result(mode, phase, reason, ms) {
  const status = phase === 'fixed' ? 'pass' : phase === 'still-failing' ? 'fail' : 'blocked';
  const detail = [ref.run, mode, phase, reason, ref.layer, ref.finding, ms + ' ms', ref.evidence].join(' · ');
  return {
    source:ref.source, generatedAt:new Date().toISOString(), pack:{id:'SCOUT-01'},
    suites:[{id:'SCOUT-01',name:'Get Ready · isolated preview',checks:[
      {id:'repeat',name:ref.title,status,detail},
    ]}],
    target:{repository:'loftwah/app-composer',url,account:'local',agent:mode,layers,
      budget:{browserRuns:2,timeoutPerCallMs:45000,spendMicro:0},previewOnly:true},
    run:ref.run, evidence:ref.evidence, phase,
  };
}

export function inspect(report, action) {
  if (report?.url !== url) return 'blocked';
  if (action === 'verify') {
    if (report.id !== ref.finding || report.layer !== ref.layer) return 'blocked';
    if (report.status === 'FIXED' && report.after === null) return 'fixed';
    return report.status === 'STILL_FAIL' ? 'still-failing' : 'blocked';
  }
  if (!layers.every(id => report.layers?.some(row => row.id === id && row.status === 'ok'))) return 'blocked';
  return report.findings?.some(row => row.id === ref.finding && row.layer === ref.layer &&
    row.verifySpec?.url === url && row.verifySpec?.checkId === 'button-name:button.button.secondary')
    ? 'detected' : 'not-reproduced';
}

async function pinned(path, hash) {
  const response = await fetch(new URL(path,url), {redirect:'error',signal:AbortSignal.timeout(2000)});
  if (!response.ok || digest(await response.bytes()) !== hash) throw Error('preview');
}

async function probe(mode) {
  const start = performance.now();
  const finish = (phase,reason) => result(mode,phase,reason,Math.round(performance.now()-start));
  if (!['mcp','cli'].includes(mode)) return finish('unsupported','Choose cli or mcp.');
  const file = process.env.SCOUT_CLI;
  const pw = process.env.SCOUT_PLAYWRIGHT_PATH;
  if (!file || !pw || !isAbsolute(pw)) return finish('not-installed','Set SCOUT_CLI and SCOUT_PLAYWRIGHT_PATH.');
  let bytes;
  try { bytes = readFileSync(file); } catch { return finish('not-installed','Scout bundle unavailable.'); }
  if (digest(bytes) !== bundle) return finish('blocked','Expected the reviewed Scout eeaaf83f bundle.');
  const cwd = mkdtempSync(join(tmpdir(),'guide-check-'));
  try {
    writeFileSync(join(cwd,'scout.mjs'),bytes,{flag:'wx'});
    function call(action) {
      const scan = action === 'sweep';
      const args = scan ? [url,'--layers',layers.join(',')] : [ref.finding];
      const rpc = [
        {method:'initialize',params:{protocolVersion:'2024-11-05',capabilities:{},clientInfo:{name:'maestro',version:'1'}}},
        {method:'notifications/initialized'},
        {method:'tools/list'},
        {method:'tools/call',params:{name:'scout_'+action,arguments:scan?{url,layers,inject:true}:{id:ref.finding}}},
      ].map((row,id)=>JSON.stringify({jsonrpc:'2.0',...(id===1?{}:{id}),...row})).join('\n')+'\n';
      const child = spawnSync(process.execPath,['scout.mjs',...(mode==='cli' ? [action,...args,'--inject','--json'] : ['mcp'])],{
        cwd,timeout:45000,maxBuffer:1024*1024,encoding:'utf8',input:mode==='cli'?'':rpc,
        env:{HOME:cwd,PATH:process.env.PATH,SCOUT_PLAYWRIGHT_PATH:pw},
      });
      if (child.error || ![0,1].includes(child.status)) throw Error('tool');
      if (mode==='cli') return JSON.parse(child.stdout);
      const replies = child.stdout.trim().split('\n').map(line=>JSON.parse(line));
      const tools = replies.find(row=>row.id===2)?.result?.tools;
      const answer = replies.find(row=>row.id===3)?.result;
      if (!tools?.some(tool=>tool.name==='scout_'+action) || answer?.isError) throw Error('tool');
      return JSON.parse(answer.content[0].text);
    }
    await pinned('/base.css',data.sha256.css);
    await pinned(url,data.sha256.fault);
    const phase = inspect(call('sweep'),'sweep');
    if (phase !== 'detected') return finish(phase,'No verified matching preview finding.');
    await pinned(url,data.sha256.fault);
    if (mode==='mcp') {
      try {
        if (inspect(call('verify'),'verify') !== 'still-failing') throw Error('verify');
      } catch {
        return finish('blocked','Sweep found the missing name. MCP verify omits --inject on this plain preview. Repeat via cli.');
      }
      return finish('still-failing','Name missing on the seeded button. Restore Copy Markdown and run check.mjs fixed.');
    }
    const verified = inspect(call('verify'),'verify');
    if (verified !== 'still-failing') return finish('blocked','The seeded failure was not independently repeated.');
    return finish(verified,'Name missing on the seeded button. Restore Copy Markdown and run check.mjs fixed.');
  } catch (error) {
    return finish('blocked',error.message==='tool'?'Check the Scout and browser installation.':'Check the isolated preview and receipt format.');
  } finally { rmSync(cwd,{recursive:true,force:true}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await probe(process.argv[2]);
  console.log(JSON.stringify(report,null,2));
  process.exitCode = report.phase === 'still-failing' ? 1 : 2;
}
