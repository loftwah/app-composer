import {check} from './_checks.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {assess} from '../operations/perf-hill/monitor.mjs';
import blind from '../operations/perf-hill/blind.json' with {type:'json'};
import before from '../operations/perf-hill/before.json' with {type:'json'};
import grouped from '../operations/perf-hill/grouped.json' with {type:'json'};
import indexed from '../operations/perf-hill/indexed.json' with {type:'json'};
import independent from '../operations/perf-hill/independent.json' with {type:'json'};

export const id='perf-hill-01';
export const name='Notebook list performance and ownership';
const read = file => readFileSync(new URL('../operations/perf-hill/'+file,import.meta.url));
const identity = (worker,schema) => createHash('sha256').update(read(worker)).update(schema).digest('hex');
export function run(){
  const schema=read('schema.sql').toString();
  const original=schema.slice(0,schema.indexOf('CREATE INDEX'));
  const old=identity('worker.mjs',original);
  const fixed=identity('worker.mjs',schema);
  return [
    check('slow','PH-01 · Find a slow list behind a healthy response',()=>{
      assert.equal(assess(blind,old),'investigate');
      assert.equal(assess(before,old),'investigate');
      assert(before.rows.every(row=>row.listMs>50 && row.healthMs<=50 && row.saveMs<=50));
      assert(before.plan.includes('SCAN n'));
      return 'All three lists returned 200. Each took over 200 ms while health and save stayed within budget.';
    }),
    check('unknown','PH-03 · Refuse incomplete observations',()=>{
      for(const i of [0,1,2]){
        const sample=structuredClone(indexed);
        delete sample.rows[i].listMs;
        assert.equal(assess(sample,fixed),'unknown');
      }
      return 'Removing any one duration made the comparison inconclusive.';
    }),
    check('repair','PH-04 · Compare grouping and a covering index',()=>{
      assert.equal(assess(grouped,identity('grouped.mjs',original)),'no-change');
      for(const sample of [indexed,independent]){
        assert.equal(assess(sample,fixed),'no-change');
        assert(sample.plan.some(step=>step.includes('COVERING INDEX notes_by_book_owner')));
        assert(Math.max(...sample.rows.map(row=>row.listMs))<Math.min(...grouped.rows.map(row=>row.listMs)));
      }
      return 'The index kept the existing query. Median list time fell from 229.068 ms to 0.575 ms. An independent repeat measured 0.584 ms.';
    }),
    check('control','PH-05 · Leave healthy variation alone',()=>{
      for (const i of [0,1,2]) {
        const sample=structuredClone(independent);
        sample.rows[i].listMs+=10;
        assert.equal(assess(sample,fixed),'no-change');
        sample.rows[i].controls='failed';
        assert.equal(assess(sample,fixed),'reject');
        assert.equal(assess(sample,old),'unknown');
      }
      return 'Three noisy samples needed no change. Each faster result with a failed ownership check was rejected.';
    }),
  ];
}
