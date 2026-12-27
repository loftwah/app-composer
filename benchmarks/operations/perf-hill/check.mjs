import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL(name,import.meta.url),'utf8');
const db=new DatabaseSync(':memory:');
db.exec(read('schema.sql'));
const sql=read('worker.mjs').match(/prepare\(`([^`]+)`\)/)[1];
const plan=db.prepare('EXPLAIN QUERY PLAN '+sql).all(1).map(r=>r.detail);
db.close();
const rows=execFileSync(process.execPath,['run.mjs'],{cwd:new URL('.',import.meta.url),encoding:'utf8'}).trim().split('\n').map(s=>JSON.parse(s));
const meta=rows.shift();
console.log(JSON.stringify({...meta,plan,rows}));
assert.equal(rows.length,3);
for (const field of ['listMs','healthMs','saveMs']) {
  const sorted=rows.map(r=>r[field]).sort((a,b)=>a-b);
  assert(sorted[1]<=50,field+' exceeded the 50 ms median target');
}
