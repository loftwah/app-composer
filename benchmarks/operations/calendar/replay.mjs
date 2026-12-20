import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {melbournePublication} from '../../../src/lib/calendar-day.ts';

const dates = ['2027-01-01','2027-04-04','2027-04-05','2027-06-01','2027-10-03','2027-10-04','2028-02-29'];
const expected = [13,13,14,14,14,13,13].map((h,i)=>new Date(Date.parse(dates[i])-(24-h)*3600000).toUTCString());
const old = day => new Date(day+'T00:00:00+11:00').toUTCString();
const table = {};
for (const [mode,fn] of Object.entries({fixed:old, intl:d=>melbournePublication(d,null), temporal:melbournePublication})) {
  const got=dates.map(d=>fn(d));
  if(mode!=='fixed')assert.deepEqual(got,expected);
  const times=[];
  for(let sample=0;sample<7;sample++){
    const start=performance.now();
    for(let i=0;i<10;i++)dates.forEach(d=>fn(d));
    times.push((performance.now()-start)/70);
  }
  table[mode]={correct:got.filter((s,i)=>s===expected[i]).length,medianMs:times.sort((a,b)=>a-b)[3]};
}
console.log(JSON.stringify(table));
const source=stripTypeScriptTypes(readFileSync(new URL('../../../src/lib/calendar-day.ts',import.meta.url),'utf8'));
console.log('Standalone helper gzip bytes',gzipSync(source).length);
const binary=resolve(process.env.WORKERD??'node_modules/.pnpm/workerd@1.20261208.1/node_modules/workerd/bin/workerd');
const dir=mkdtempSync(join(tmpdir(),'calendar-replay-'));
try {
  for (const native of [false,true]) {
    writeFileSync(join(dir,'helper.mjs'),source);
    writeFileSync(join(dir,'clock.mjs'),`
      import {calendarEngine,melbournePublication} from './helper.mjs';
      export default { test() {
        if(calendarEngine !== '${native?'temporal':'intl'}') throw Error(calendarEngine);
        const dates=${JSON.stringify(dates)};
        const expected=${JSON.stringify(expected)};
        for(const [i,d] of dates.entries()) if(melbournePublication(d)!==expected[i]) throw Error(d);
        console.log(calendarEngine,dates.length);
      } };
    `);
    writeFileSync(join(dir,'config.capnp'),`using Workerd = import "/workerd/workerd.capnp";
      const config :Workerd.Config = (services = [(name = "clock", worker = (
        compatibilityDate = "2026-10-13", compatibilityFlags = [${native?'"temporal"':''}],
        modules = [(name="clock.mjs", esModule=embed "clock.mjs"), (name="helper.mjs", esModule=embed "helper.mjs")]
      ))]);`);
    execFileSync(binary,['test','config.capnp'],{cwd:dir,env:{...process.env,PWD:dir},stdio:'inherit',timeout:15000});
  }
} finally {
  rmSync(dir,{recursive:true,force:true});
}
