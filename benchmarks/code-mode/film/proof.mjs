import { readFileSync, writeFileSync } from 'node:fs';

const pilot = JSON.parse(readFileSync(new URL('../pilot.json', import.meta.url)));
const sorted = [...pilot.trials].sort((a,b)=>a.elapsedMs-b.elapsedMs);
const fastest = sorted[0];
const log = [];
const print = message => { log.push(message); console.log(message); };
print(`Node ${process.version} · ${fastest.id}`);
print(`elapsed: ${(fastest.elapsedMs/1000).toFixed(3)} s`);
print(`answer line 1: ${fastest.answer.split('\n')[0]}`);
print('JSON.parse(fastest.answer)');
try {
  JSON.parse(fastest.answer);
  throw Error('The fastest receipt unexpectedly parsed.');
} catch (error) {
  if (!(error instanceof SyntaxError)) throw error;
  print(error.name + ': ' + error.message);
}
const roles = JSON.parse(readFileSync(new URL('../../../public/roles/v1/manifest.json',import.meta.url)));
const ids = roles.packs.filter(row=>row.version==='1.0.0').map(row=>row.id).sort((a,b)=>a.length-b.length);
print('Role IDs, shortest to longest: ' + ids.join(' · '));
const summary = { log, fastest:fastest.id, ids, nativeCode:pilot.trials[1].tools[1].input.code };
if(process.argv[2]) writeFileSync(process.argv[2],JSON.stringify(summary,null,2)+'\n');
